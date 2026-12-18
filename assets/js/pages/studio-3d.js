// Estudio en 3D. El modelo sale de Blender (AFROPX-3D/Web) con la luz de Cycles guardada en
// cada vértice: aquí solo se calculan los reflejos, así que no hay luces ni sombras en directo.
// three.js va fijado a la 0.180: desde la 0.181 el filtrado de reflejos (PMREM) tarda muchos
// segundos en compilar en Windows. Si se actualiza, hay que volver a medir la carga.
// Se carga bajo demanda desde studio.js y solo repinta cuando algo cambia.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color,
  CustomToneMapping, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter,
  LinearSRGBColorSpace, Mesh, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator,
  RepeatWrapping, RGBAFormat, Scene, ShaderChunk, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader,
  Vector3, WebGLRenderer
} from "three";

const BASE = "/assets/3d/";

// Blender revela con AgX «Medium High Contrast»; three.js solo trae el AgX base.
// Se aplica encima una curva ajustada contra el último fotograma de la película.
const CONTRASTE = 1.12;
const PIVOTE = 0.5;
const SATURACION = 0.9;
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = pow(max(AgXToneMapping(color), 0.0), vec3(1.0 / 2.2));
    c = ${PIVOTE.toFixed(3)} * pow(c / ${PIVOTE.toFixed(3)}, vec3(${CONTRASTE.toFixed(3)}));
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = clamp(mix(vec3(l), c, ${SATURACION.toFixed(3)}), 0.0, 1.0);
    return pow(c, vec3(2.2));
  }`
);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// Blender tiene la Z hacia arriba; three.js, la Y.
const punto = ([x, y, z]) => new Vector3(x, z, -y);

// Posición, mirada, focal en apaisado y en vertical, y giro permitido (radianes) a cada lado.
// «sala» coincide con el último fotograma de la película: el paso de vídeo a 3D no se nota.
export const VISTAS = {
  sala: { pos: [1.06, -2.71, 1.68], mira: [-0.1, -0.27, 0.884], miraV: [0, -0.27, 0.9], focal: 25.7, focalV: 22, giro: [-1.15, 0.35], alza: [-0.22, 0.3] },
  pantallas: { pos: [-0.12, -0.86, 1.06], mira: [-0.01, 0.09, 1], focal: 27, focalV: 21, giro: [-0.55, 0.55], alza: [-0.2, 0.35] },
  monitores: { pos: [-0.22, -0.72, 1.3], mira: [-0.6, 0.05, 1.13], focal: 34, focalV: 30, giro: [-0.5, 0.75], alza: [-0.25, 0.35] },
  micro: { pos: [-0.14, -1.06, 1.42], mira: [0.15, -0.27, 1.45], focal: 38, focalV: 31, giro: [-0.8, 0.7], alza: [-0.35, 0.3] },
  ssl: { pos: [0.5, -0.66, 1.2], mira: [0.63, -0.1, 0.815], focal: 42, focalV: 34, giro: [-0.6, 0.5], alza: [-0.25, 0.3] },
  auriculares: { pos: [0.08, -0.78, 0.98], mira: [0.43, -0.3, 0.815], focal: 46, focalV: 36, giro: [-0.5, 0.7], alza: [-0.1, 0.45] },
  sofa: { pos: [0.7, -0.418, 1.08], mira: [-0.1, -2, 0.537], focal: 25, focalV: 21, giro: [-0.5, 0.45], alza: [-0.15, 0.35] }
};

// Caja interior de la habitación: la cámara nunca la atraviesa.
const CAJA = { min: new Vector3(-1.0, 0.3, -0.7), max: new Vector3(1.5, 2.45, 2.8) };
// Halos de las luces que en Blender dan resplandor: centro, color y tamaño.
const HALOS = [
  { en: [-0.71, 0.2, 1.43], color: "#ffd9a0", lado: 1.15, fuerza: 0.5 },
  { en: [-0.52, -0.1, 0.83], color: "#cfdcff", lado: 0.42, fuerza: 0.2 }
];

function descomprimir(respuesta) {
  return respuesta.arrayBuffer().then((datos) => {
    const cabecera = new Uint8Array(datos, 0, 2);
    if (cabecera[0] !== 0x1f || cabecera[1] !== 0x8b) return datos;
    return new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  });
}

async function leer(ruta, signal) {
  const respuesta = await fetch(ruta, { signal });
  if (!respuesta.ok) throw new Error(`${ruta}: HTTP ${respuesta.status}`);
  return respuesta;
}

async function cargarEntorno(renderer, ruta, maxLuz) {
  const imagen = new Image();
  imagen.src = ruta;
  await imagen.decode();
  const { naturalWidth: w, naturalHeight: h } = imagen;
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imagen, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  const tabla = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat((i / 255) ** 2 * maxLuz));
  const salida = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = (y * w + x) * 4;
      const b = ((h - 1 - y) * w + x) * 4;
      salida[b] = tabla[px[a]];
      salida[b + 1] = tabla[px[a + 1]];
      salida[b + 2] = tabla[px[a + 2]];
      salida[b + 3] = 15360; // 1 en coma flotante de 16 bits
    }
  }
  const textura = new DataTexture(salida, w, h, RGBAFormat, HalfFloatType);
  textura.colorSpace = LinearSRGBColorSpace;
  textura.mapping = EquirectangularReflectionMapping;
  textura.minFilter = LinearFilter;
  textura.magFilter = LinearFilter;
  textura.needsUpdate = true;
  const pmrem = new PMREMGenerator(renderer);
  const entorno = pmrem.fromEquirectangular(textura).texture;
  textura.dispose();
  pmrem.dispose();
  return entorno;
}

// Grano del gotelé: en Blender es relieve de la pared. Aquí la luz ya está horneada, así que se
// imita sombreando un ruido en relieve, y se apaga a distancia para que no haga aguas.
const GOTELE = `
  float azar(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float ruido(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(azar(i), azar(i + vec3(1,0,0)), f.x), mix(azar(i + vec3(0,1,0)), azar(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(azar(i + vec3(0,0,1)), azar(i + vec3(1,0,1)), f.x), mix(azar(i + vec3(0,1,1)), azar(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float relieve(vec3 p) { return ruido(p) * .65 + ruido(p * 2.1 + 7.) * .35; }
`;

function conLuz(material, maxLuz, gotele) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 luz;\nvarying vec3 vLuz;\nvarying vec3 vSitio;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvLuz = luz * luz * ${maxLuz.toFixed(1)};\nvSitio = (modelMatrix * vec4(position, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vLuz;\nvarying vec3 vSitio;\n${gotele ? GOTELE : ""}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse = vLuz * material.diffuseColor;
        ${gotele ? `vec3 g = vSitio * 290.;
        float nitido = 1. - smoothstep(.5, 1.5, length(fwidth(g)));
        if (nitido > 0.) reflectedLight.indirectDiffuse *= 1. + nitido * .62 * (relieve(g) - relieve(g + vec3(.5, .75, .5)));` : ""}
        float tapado = clamp(dot(vLuz, vec3(.3, .5, .2)) * 3.0 + .18, 0.0, 1.0);
        reflectedLight.indirectSpecular *= tapado;`);
  };
  material.customProgramCacheKey = () => (gotele ? "luz-gotele" : "luz-horneada");
  return material;
}

function crearMaterial(dato, texturas, maxLuz) {
  const color = (c) => new Color().setRGB(c[0], c[1], c[2], LinearSRGBColorSpace);
  if (dato.vidrio) {
    return new MeshStandardMaterial({
      color: "#06110f", roughness: 0.04, metalness: 0, transparent: true,
      opacity: dato.nombre.startsWith("Vidrio") ? 0.5 : 0.3, depthWrite: false, envMapIntensity: 3
    });
  }
  // Los LED pequeños, a su potencia real, se queman y pierden el color: se contienen.
  const led = ["4K • activo", "Señal", "RGB • rosa"].includes(dato.nombre);
  const brillo = led ? Math.min(dato.fuerza, 0.8) : dato.fuerza;
  const material = new MeshStandardMaterial({
    color: color(dato.color), roughness: dato.rug, metalness: dato.met,
    envMapIntensity: 1 + dato.met * 1.4,
    emissive: color(dato.mapaEmi ? [1, 1, 1] : dato.emi), emissiveIntensity: brillo
  });
  if (dato.mapa) material.map = texturas.get(dato.mapa);
  if (dato.mapaEmi) material.emissiveMap = texturas.get(dato.mapaEmi);
  return conLuz(material, maxLuz, dato.nombre.startsWith("Gotelé"));
}

function crearHalo({ en, color, lado, fuerza }) {
  const lienzo = document.createElement("canvas");
  lienzo.width = 128;
  lienzo.height = 128;
  const ctx = lienzo.getContext("2d");
  const degradado = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  degradado.addColorStop(0, "rgba(255,255,255,.75)");
  degradado.addColorStop(0.25, "rgba(255,255,255,.28)");
  degradado.addColorStop(0.6, "rgba(255,255,255,.06)");
  degradado.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, 128, 128);
  const halo = new Sprite(new SpriteMaterial({
    map: new CanvasTexture(lienzo), color, opacity: fuerza, blending: AdditiveBlending, depthWrite: false, depthTest: false
  }));
  halo.position.copy(punto(en));
  halo.scale.setScalar(lado);
  return halo;
}

export async function crearEstudio(anfitrion, { modelo, signal, movimientoReducido = false, alMover } = {}) {
  if (typeof DecompressionStream === "undefined") throw new Error("Navegador sin DecompressionStream");
  const tactil = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor("#020309");
  renderer.toneMapping = CustomToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tactil ? 1.5 : 1.75));
  const lienzo = renderer.domElement;
  const escena = new Scene();
  const camara = new PerspectiveCamera(50, 1, 0.02, 40);

  // El índice llega con versión en la URL (la pone el build) y trae la de los demás archivos:
  // así la caché nunca mezcla un modelo nuevo con piezas del anterior.
  const indice = await leer(modelo, signal).then((r) => r.json());
  const archivo = (nombre) => `${BASE}${nombre}?v=${indice.version}`;
  const datos = await leer(archivo("estudio.bin"), signal).then(descomprimir);
  const nombres = [...new Set(indice.materiales.flatMap((m) => [m.mapa, m.mapaEmi].filter(Boolean)))];
  const cargador = new TextureLoader();
  const texturas = new Map(await Promise.all(nombres.map(async (nombre) => {
    const textura = await cargador.loadAsync(archivo(nombre));
    textura.colorSpace = SRGBColorSpace;
    textura.wrapS = RepeatWrapping;
    textura.wrapT = RepeatWrapping;
    textura.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return [nombre, textura];
  })));
  escena.environment = await cargarEntorno(renderer, archivo("entorno.webp"), indice.maxLuz);

  const materiales = indice.materiales.map((m) => crearMaterial(m, texturas, indice.maxLuz));
  for (const g of indice.grupos) {
    const geometria = new BufferGeometry();
    geometria.setAttribute("position", new BufferAttribute(new Uint16Array(datos, g.pos, g.v * 3), 3));
    geometria.setAttribute("normal", new BufferAttribute(new Int8Array(datos, g.nor, g.v * 3), 3, true));
    if (g.luz !== undefined) geometria.setAttribute("luz", new BufferAttribute(new Uint16Array(datos, g.luz, g.v * 3), 3, true));
    if (g.uv !== undefined) geometria.setAttribute("uv", new BufferAttribute(new Float32Array(datos, g.uv, g.v * 2), 2));
    const Indices = g.v < 65536 ? Uint16Array : Uint32Array;
    geometria.setIndex(new BufferAttribute(new Indices(datos, g.idx, g.i), 1));
    const malla = new Mesh(geometria, materiales[g.m]);
    malla.position.fromArray(g.min);
    malla.scale.fromArray(g.esc);
    if (indice.materiales[g.m].vidrio) malla.renderOrder = 2;
    malla.frustumCulled = false;
    escena.add(malla);
  }
  HALOS.forEach((h) => escena.add(crearHalo(h)));

  /* ---------- Cámara: cada vista es un punto de apoyo con un giro limitado ---------- */

  let vista = "sala";
  let vertical = false;
  let vuelo = null;
  // En «recorrido» manda el scroll (fotograma de la trayectoria); en «libre», la persona.
  let modo = "recorrido";
  let fotograma = 0;
  let pendiente = true;
  let activo = false;
  let pedido = 0;
  let ultima = 0;
  const giro = { az: 0, al: 0, zoom: 1 };
  const meta = { az: 0, al: 0, zoom: 1 };
  const ahora = { pos: new Vector3(), mira: new Vector3(), focal: 25.7, sube: 0 };

  const base = (nombre) => {
    const v = VISTAS[nombre];
    return { pos: punto(v.pos), mira: punto(vertical && v.miraV ? v.miraV : v.mira), focal: vertical ? v.focalV : v.focal, sube: nombre === "sala" ? 0 : vertical ? 0.17 : 0.06 };
  };

  // Curva de Catmull-Rom entre muestras: sin ella se notarían los tramos rectos al ir despacio.
  const enTrayectoria = (f) => {
    const filas = indice.camara[vertical ? "v" : "h"];
    const t = clamp(f / indice.camara.cada, 0, filas.length - 1);
    const i = Math.min(Math.floor(t), filas.length - 2);
    const u = t - i;
    const [a, b, c, d] = [filas[Math.max(0, i - 1)], filas[i], filas[i + 1], filas[Math.min(filas.length - 1, i + 2)]];
    const v = b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
    return { pos: punto(v.slice(0, 3)), mira: punto(v.slice(3, 6)), focal: v[6], sube: 0 };
  };

  const orbitar = ({ pos, mira, focal, sube }) => {
    const brazo = pos.clone().sub(mira);
    const radio = brazo.length() * giro.zoom;
    const az = Math.atan2(brazo.x, brazo.z) + giro.az;
    const al = clamp(Math.asin(brazo.y / brazo.length()) + giro.al, -0.5, 1.35);
    return {
      pos: new Vector3(Math.sin(az) * Math.cos(al), Math.sin(al), Math.cos(az) * Math.cos(al)).multiplyScalar(radio).add(mira).clamp(CAJA.min, CAJA.max),
      mira, focal, sube
    };
  };

  // El campo de visión imita el «object-fit: cover» del vídeo, en 16:9 o en 9:16.
  const ajustarFocal = (focal) => {
    const aspecto = camara.aspect;
    const mitad = 18 / focal;
    const tangente = vertical
      ? (aspecto <= 9 / 16 ? mitad : (mitad * 9) / 16 / aspecto)
      : (aspecto >= 16 / 9 ? mitad / aspecto : (mitad * 9) / 16);
    camara.fov = (Math.atan(tangente) * 360) / Math.PI;
    camara.updateProjectionMatrix();
  };

  const colocar = (marca) => {
    let destino = modo === "recorrido" ? enTrayectoria(fotograma) : orbitar(base(vista));
    if (vuelo) {
      const t = clamp((marca - vuelo.inicio) / vuelo.duracion, 0, 1);
      const k = suave(t);
      const pos = vuelo.desde.pos.clone().lerp(destino.pos, k);
      pos.y += Math.sin(k * Math.PI) * vuelo.arco;
      destino = { pos, mira: vuelo.desde.mira.clone().lerp(destino.mira, k), focal: vuelo.desde.focal + (destino.focal - vuelo.desde.focal) * k, sube: vuelo.desde.sube + (destino.sube - vuelo.desde.sube) * k };
      if (t >= 1) vuelo = null;
      else pendiente = true;
    }
    ahora.pos.copy(destino.pos);
    ahora.mira.copy(destino.mira);
    ahora.focal = destino.focal;
    ahora.sube = destino.sube;
    camara.position.copy(destino.pos);
    camara.lookAt(destino.mira);
    // Sube el encuadre para que el panel de abajo no tape lo que se mira.
    const { clientWidth: w, clientHeight: h } = anfitrion;
    if (destino.sube) camara.setViewOffset(w, h, 0, h * destino.sube, w, h);
    else camara.clearViewOffset();
    ajustarFocal(destino.focal);
  };

  const proyectado = new Vector3();
  // Si el equipo no llega, se baja la resolución un paso antes que perder fluidez.
  let lentos = 0;
  const vigilar = (intervalo) => {
    if (intervalo > 200) return; // Venía de estar parado: no dice nada del rendimiento.
    lentos = clamp(lentos + (intervalo > 30 ? 1 : -0.5), 0, 24);
    if (lentos < 24 || renderer.getPixelRatio() <= 0.75) return;
    lentos = 0;
    renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() * 0.8));
  };
  const pintar = (marca) => {
    pedido = 0;
    if (ultima) vigilar(marca - ultima);
    const paso = 1 - Math.exp(-clamp((marca - ultima) / 1000, 0.004, 0.1) * 9);
    ultima = marca;
    for (const eje of ["az", "al", "zoom"]) {
      const resto = meta[eje] - giro[eje];
      if (Math.abs(resto) > 0.0004) {
        giro[eje] += movimientoReducido ? resto : resto * paso;
        pendiente = true;
      } else giro[eje] = meta[eje];
    }
    if (pendiente) {
      pendiente = false;
      colocar(marca);
      renderer.render(escena, camara);
      alMover?.({
        vista,
        volando: Boolean(vuelo) || modo === "recorrido",
        proyectar: (coordenadas) => {
          proyectado.copy(punto(coordenadas)).project(camara);
          return { x: (proyectado.x + 1) / 2, y: (1 - proyectado.y) / 2, delante: proyectado.z < 1 };
        }
      });
    }
    if (activo && (pendiente || vuelo)) pedir();
  };
  const pedir = () => { if (!pedido) pedido = window.requestAnimationFrame(pintar); };
  const invalidar = () => { pendiente = true; if (activo) pedir(); };

  const medir = () => {
    const ancho = anfitrion.clientWidth;
    const alto = anfitrion.clientHeight;
    if (!ancho || !alto) return;
    vertical = ancho / alto <= 4 / 5;
    camara.aspect = ancho / alto;
    renderer.setSize(ancho, alto, false);
    pendiente = true;
    pintar(performance.now());
  };

  const girar = (dAz, dAl) => {
    const { giro: [a0, a1], alza: [b0, b1] } = VISTAS[vista];
    meta.az = clamp(meta.az + dAz, a0, a1);
    meta.al = clamp(meta.al + dAl, b0, b1);
    invalidar();
  };
  const acercar = (paso) => {
    meta.zoom = clamp(meta.zoom * paso, 0.6, 1.2);
    invalidar();
  };
  const foto = () => ({ pos: ahora.pos.clone(), mira: ahora.mira.clone(), focal: ahora.focal, sube: ahora.sube });
  const centrar = () => {
    Object.assign(giro, { az: 0, al: 0, zoom: 1 });
    Object.assign(meta, giro);
  };
  // El scroll lleva la cámara. Si venía de mirar por libre, vuelve a la trayectoria sin saltos.
  const seguir = (f) => {
    if (modo === "libre") {
      const suelto = vista !== "sala" || Math.abs(giro.az) + Math.abs(giro.al) + Math.abs(giro.zoom - 1) > 0.01;
      vuelo = suelto && !movimientoReducido ? { desde: foto(), inicio: performance.now(), duracion: 700, arco: 0 } : null;
      modo = "recorrido";
      vista = "sala";
      centrar();
    }
    if (f === fotograma && !vuelo) return;
    fotograma = f;
    invalidar();
  };
  const liberar = () => {
    if (modo === "libre") return;
    modo = "libre";
    vista = "sala";
    centrar();
    invalidar();
  };
  const ir = (nombre) => {
    if (!VISTAS[nombre]) return;
    modo = "libre";
    const desde = foto();
    vista = nombre;
    centrar();
    const tramo = desde.pos.distanceTo(base(nombre).pos);
    vuelo = movimientoReducido ? null : { desde, inicio: performance.now(), duracion: clamp(650 + tramo * 420, 700, 1700), arco: Math.min(0.16, tramo * 0.06) };
    invalidar();
  };

  /* ---------- Arrastre: en táctil el gesto vertical sigue siendo el scroll de la página ---------- */

  let dedo = null;
  lienzo.addEventListener("pointerdown", (evento) => {
    if (dedo || modo !== "libre" || (evento.pointerType === "mouse" && evento.button !== 0)) return;
    dedo = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
    lienzo.setPointerCapture(evento.pointerId);
    anfitrion.classList.add("is-dragging");
  });
  lienzo.addEventListener("pointermove", (evento) => {
    if (!dedo || evento.pointerId !== dedo.id) return;
    const escala = 2.4 / Math.max(320, Math.min(anfitrion.clientWidth, 1100));
    girar(-(evento.clientX - dedo.x) * escala, (evento.clientY - dedo.y) * escala * 0.7);
    dedo.x = evento.clientX;
    dedo.y = evento.clientY;
  });
  const soltar = (evento) => {
    if (evento.pointerId !== dedo?.id) return;
    dedo = null;
    anfitrion.classList.remove("is-dragging");
  };
  lienzo.addEventListener("pointerup", soltar);
  lienzo.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("webglcontextlost", (evento) => {
    evento.preventDefault();
    anfitrion.dispatchEvent(new CustomEvent("estudio:perdido"));
  });

  lienzo.setAttribute("aria-hidden", "true");
  anfitrion.prepend(lienzo);
  const observador = new ResizeObserver(medir);
  observador.observe(anfitrion);
  await renderer.compileAsync(escena, camara);
  medir();

  return {
    ir, girar, acercar, seguir, liberar,
    vista: () => vista,
    activar(valor) { activo = valor; if (valor) invalidar(); },
    info: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles }),
    destruir() {
      activo = false;
      observador.disconnect();
      window.cancelAnimationFrame(pedido);
      renderer.dispose();
      lienzo.remove();
    }
  };
}
