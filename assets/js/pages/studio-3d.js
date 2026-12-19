// Estudio en 3D. El modelo sale de Blender (AFROPX-3D/Web) con la luz de Cycles guardada en
// cada vértice: aquí solo se calculan los reflejos, así que no hay luces ni sombras en directo.
// three.js va fijado a la 0.180 porque los reflejos usan su atlas CubeUV, que cambió después.
// Se carga bajo demanda desde studio.js y solo repinta cuando algo cambia.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color,
  CustomToneMapping, DataTexture, DataUtils, HalfFloatType, LinearFilter,
  LinearSRGBColorSpace, Mesh, PerspectiveCamera,
  RepeatWrapping, RGBAFormat, Scene, ShaderChunk, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader,
  Vector3, WebGLRenderer
} from "three";
import { gunzip } from "fflate";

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
// Los topes están medidos con AFROPX-3D/Web/giros.py: más allá, la cámara choca con la silla o la pared.
// «sala» coincide con el último fotograma de la película: el paso de vídeo a 3D no se nota.
export const VISTAS = {
  sala: { pos: [1.06, -2.71, 1.68], mira: [-0.1, -0.27, 0.884], miraV: [0, -0.27, 0.9], focal: 25.7, focalV: 22, giro: [-0.2, 0.85], alza: [-0.1, 0.3] },
  pantallas: { pos: [-0.12, -0.86, 1.06], mira: [-0.01, 0.09, 1], focal: 27, focalV: 21, giro: [-0.55, 0.55], alza: [-0.2, 0.35] },
  monitores: { pos: [-0.22, -0.72, 1.3], mira: [-0.6, 0.05, 1.13], focal: 34, focalV: 30, giro: [-0.5, 0.75], alza: [-0.25, 0.04] },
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

/* ---------- Descarga y descompresión ---------- */

const esperar = (ms) => new Promise((listo) => { setTimeout(listo, ms); });

// Descarga con progreso. Si la red se queda muda 9 s, corta y reintenta: en los navegadores
// de dentro de las apps una petición puede quedarse colgada para siempre.
async function descargar(url, primera, alProgreso) {
  let fallo;
  for (let intento = 0; intento < 3; intento += 1) {
    const control = new AbortController();
    let alarma;
    const vigilar = () => {
      clearTimeout(alarma);
      alarma = setTimeout(() => control.abort(), 9000);
    };
    const muda = new Promise((_, rechazar) => {
      control.signal.addEventListener("abort", () => rechazar(new Error("Descarga parada")));
    });
    try {
      vigilar();
      const peticion = intento === 0 && primera ? primera : fetch(url, { signal: control.signal });
      const respuesta = await Promise.race([peticion, muda]);
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      const total = Number(respuesta.headers.get("content-length")) || 1.6e6;
      if (!respuesta.body?.getReader) return new Uint8Array(await Promise.race([respuesta.arrayBuffer(), muda]));
      const lector = respuesta.body.getReader();
      const trozos = [];
      let llevo = 0;
      for (;;) {
        const { done, value } = await Promise.race([lector.read(), muda]);
        if (done) break;
        vigilar();
        trozos.push(value);
        llevo += value.length;
        alProgreso(Math.min(1, llevo / total));
      }
      const junto = new Uint8Array(llevo);
      let en = 0;
      for (const trozo of trozos) { junto.set(trozo, en); en += trozo.length; }
      return junto;
    } catch (error) {
      fallo = error;
      await esperar(400 * (intento + 1));
    } finally {
      clearTimeout(alarma);
    }
  }
  throw fallo;
}

function descomprimir(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  if (typeof DecompressionStream !== "undefined") {
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then((b) => new Uint8Array(b));
  }
  // iOS anterior a 16.4 no trae DecompressionStream.
  return new Promise((listo, error) => { gunzip(bytes, (e, salida) => (e ? error(e) : listo(salida))); });
}

/* ---------- Formato del modelo (lo escribe scripts/importar-estudio.mjs) ---------- */

// Cada canal viene como diferencias en zigzag con sus bytes separados. Se deja un cuarto canal
// vacío porque las gráficas de los móviles leen mejor los datos alineados a cuatro.
function leerPlanos(datos, en, n, canales, bytes, salida, ancho, factor = 1) {
  for (let c = 0; c < canales; c += 1) {
    let valor = 0;
    for (let i = 0; i < n; i += 1) {
      let z = 0;
      for (let b = 0; b < bytes; b += 1) z |= datos[en + (c * bytes + b) * n + i] << (8 * b);
      valor += (z >>> 1) ^ -(z & 1);
      salida[i * ancho + c] = valor * factor;
    }
  }
  return salida;
}

function leerIndices(datos, en, n, vertices) {
  const salida = new (vertices < 65536 ? Uint16Array : Uint32Array)(n);
  let alto = 0;
  for (let i = 0; i < n; i += 1) {
    const z = datos[en + i] | (datos[en + n + i] << 8) | (datos[en + 2 * n + i] << 16);
    const v = alto - ((z >>> 1) ^ -(z & 1));
    salida[i] = v;
    if (v >= alto) alto = v + 1;
  }
  return salida;
}

function leerModelo(bytes) {
  const largo = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  return { indice: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + largo))), datos: bytes.subarray(4 + largo) };
}

function crearGeometria(g, datos) {
  const geometria = new BufferGeometry();
  geometria.setAttribute("position", new BufferAttribute(leerPlanos(datos, g.pos, g.v, 3, 3, new Uint16Array(g.v * 4), 4), 4));
  geometria.setAttribute("normal", new BufferAttribute(leerPlanos(datos, g.nor, g.v, 3, 2, new Int8Array(g.v * 4), 4), 4, true));
  if (g.luz !== undefined) geometria.setAttribute("luz", new BufferAttribute(leerPlanos(datos, g.luz, g.v, 3, 2, new Uint16Array(g.v * 4), 4, 64), 4, true));
  if (g.uv !== undefined) geometria.setAttribute("uv", new BufferAttribute(leerPlanos(datos, g.uv, g.v, 2, 3, new Float32Array(g.v * 2), 2, 1 / 4096), 2));
  geometria.setIndex(new BufferAttribute(leerIndices(datos, g.idx, g.i, g.v), 1));
  return geometria;
}

// Los reflejos llegan ya filtrados por rugosidad (atlas CubeUV de three.js 0.180); los calcula
// scripts/reflejos-estudio.mjs.
async function cargarReflejos(ruta, maxLuz) {
  const imagen = new Image();
  imagen.src = ruta;
  await imagen.decode();
  URL.revokeObjectURL(ruta);
  const { naturalWidth: w, naturalHeight: h } = imagen;
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imagen, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  const tabla = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat((i / 255) ** 2 * maxLuz));
  const salida = new Uint16Array(w * h * 4);
  for (let i = 0; i < salida.length; i += 4) {
    salida[i] = tabla[px[i]];
    salida[i + 1] = tabla[px[i + 1]];
    salida[i + 2] = tabla[px[i + 2]];
    salida[i + 3] = 15360; // 1 en coma flotante de 16 bits
  }
  const textura = new DataTexture(salida, w, h, RGBAFormat, HalfFloatType);
  textura.minFilter = LinearFilter;
  textura.magFilter = LinearFilter;
  textura.needsUpdate = true;
  return textura;
}

/* ---------- El único programa de la escena ---------- */

// Hace lo justo: luz horneada, reflejos del entorno y piezas que brillan. El material genérico de
// three.js daba lo mismo, pero sus programas tardaban segundos en compilar en móviles.
const VERTICES = `
  attribute vec3 luz;
  uniform float uEscalaLuz;
  varying vec3 vLuz;
  varying vec3 vSitio;
  varying vec3 vNormal;
  varying vec2 vUv;
  void main() {
    vec3 cubo = luz * uEscalaLuz;
    vLuz = cubo * cubo * cubo;
    vNormal = normal; // Ya viene en el espacio de la sala.
    vUv = uv;
    vec4 sitio = modelMatrix * vec4(position, 1.0);
    vSitio = sitio.xyz;
    gl_Position = projectionMatrix * viewMatrix * sitio;
  }`;

const FRAGMENTOS = `
  #include <common>
  #define ENVMAP_TYPE_CUBE_UV
  #include <cube_uv_reflection_fragment>
  uniform sampler2D uReflejos;
  uniform sampler2D uMapa;
  uniform sampler2D uMapaBrillo;
  uniform vec3 uColor;
  uniform vec3 uBrillo;
  uniform float uRugosidad;
  uniform float uMetal;
  uniform float uReflejo;
  uniform float uOpacidad;
  uniform float uGotele;
  uniform float uMaxLuz;
  varying vec3 vLuz;
  varying vec3 vSitio;
  varying vec3 vNormal;
  varying vec2 vUv;

  float azar(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float ruido(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(mix(azar(i), azar(i + vec3(1,0,0)), f.x), mix(azar(i + vec3(0,1,0)), azar(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(azar(i + vec3(0,0,1)), azar(i + vec3(1,0,1)), f.x), mix(azar(i + vec3(0,1,1)), azar(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float relieve(vec3 p) { return ruido(p) * .65 + ruido(p * 2.1 + 7.) * .35; }

  void main() {
    vec3 luz = vLuz * uMaxLuz;
    // Gotelé: en Blender es relieve. Con la luz ya horneada se imita sombreando un ruido, y se apaga
    // a distancia para que no haga aguas.
    if (uGotele > 0.5) {
      vec3 g = vSitio * 290.;
      float nitido = 1. - smoothstep(.5, 1.5, length(fwidth(g)));
      if (nitido > 0.) luz *= 1. + nitido * .62 * (relieve(g) - relieve(g + vec3(.5, .75, .5)));
    }
    vec3 base = uColor * texture2D(uMapa, vUv).rgb;
    vec3 normal = normalize(vNormal);
    vec3 vista = normalize(cameraPosition - vSitio);
    float frente = saturate(dot(normal, vista));
    vec3 rebote = normalize(mix(reflect(-vista, normal), normal, uRugosidad * uRugosidad));
    vec3 reflejo = textureCubeUV(uReflejos, rebote, max(uRugosidad, .0525)).rgb * uReflejo;
    // Aproximación de Karis al brillo especular.
    vec4 r = uRugosidad * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
    float a004 = min(r.x * r.x, exp2(-9.28 * frente)) * r.x + r.y;
    vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
    vec3 especular = mix(vec3(.04), base, uMetal) * ab.x + ab.y;
    float tapado = uOpacidad < 1. ? 1. : clamp(dot(luz, vec3(.3, .5, .2)) * 3. + .18, 0., 1.);
    vec3 color = base * (1. - uMetal) * luz + reflejo * especular * tapado + uBrillo * texture2D(uMapaBrillo, vUv).rgb;
    gl_FragColor = vec4(color, uOpacidad);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function fabricaDeMateriales(indice, texturas, reflejos) {
  const blanca = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blanca.needsUpdate = true;
  const color = (c) => new Color().setRGB(c[0], c[1], c[2], LinearSRGBColorSpace);
  const { width, height } = reflejos.image;
  const defines = {
    CUBEUV_TEXEL_WIDTH: (1 / width).toFixed(10),
    CUBEUV_TEXEL_HEIGHT: (1 / height).toFixed(10),
    CUBEUV_MAX_MIP: (Math.log2(height) - 2).toFixed(1)
  };
  const comunes = {
    uReflejos: { value: reflejos },
    uMaxLuz: { value: indice.maxLuz },
    uEscalaLuz: { value: 65535 / 64 / indice.niveles }
  };
  return (dato) => {
    // Los LED pequeños, a su potencia real, se queman y pierden el color: se contienen.
    const led = ["4K • activo", "Señal", "RGB • rosa"].includes(dato.nombre);
    const fuerza = led ? Math.min(dato.fuerza, 0.8) : dato.fuerza;
    const ventana = dato.vidrio && !dato.nombre.startsWith("Vidrio");
    return new ShaderMaterial({
      vertexShader: VERTICES,
      fragmentShader: FRAGMENTOS,
      defines,
      transparent: dato.vidrio,
      depthWrite: !dato.vidrio,
      uniforms: {
        ...comunes,
        uMapa: { value: texturas.get(dato.mapa) ?? blanca },
        uMapaBrillo: { value: texturas.get(dato.mapaEmi) ?? blanca },
        uColor: { value: dato.vidrio ? new Color("#06110f") : color(dato.color) },
        uBrillo: { value: color(dato.mapaEmi ? [1, 1, 1] : dato.emi).multiplyScalar(dato.vidrio ? 0 : fuerza) },
        uRugosidad: { value: dato.vidrio ? 0.04 : dato.rug },
        uMetal: { value: dato.vidrio ? 0 : dato.met },
        uReflejo: { value: dato.vidrio ? 3 : 1 + dato.met * 1.4 },
        uOpacidad: { value: dato.vidrio ? (ventana ? 0.3 : 0.5) : 1 },
        uGotele: { value: dato.nombre.startsWith("Gotelé") ? 1 : 0 }
      }
    });
  };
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

export async function crearEstudio(anfitrion, { modelo, primera, movimientoReducido = false, alMover, alProgreso = () => {} } = {}) {
  // El progreso es real: la descarga cuenta como tres cuartos y el resto es montarlo.
  const avance = { modelo: 0, texturas: 0, listo: 0 };
  const avisar = (parte, valor) => {
    avance[parte] = valor;
    alProgreso(avance.modelo * 0.75 + avance.texturas * 0.08 + avance.listo * 0.17);
  };
  const tactil = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor("#020309");
  renderer.toneMapping = CustomToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tactil ? 1.5 : 1.75));
  const lienzo = renderer.domElement;
  const escena = new Scene();
  const camara = new PerspectiveCamera(50, 1, 0.02, 40);

  const { indice, datos } = leerModelo(await descomprimir(await descargar(modelo, primera, (p) => avisar("modelo", p))));
  avisar("modelo", 1);
  // Las imágenes vienen dentro del mismo archivo.
  const enlace = (nombre) => {
    const [en, largo] = indice.imagenes[nombre];
    return URL.createObjectURL(new Blob([datos.subarray(en, en + largo)], { type: "image/webp" }));
  };
  const nombres = Object.keys(indice.imagenes).filter((nombre) => nombre !== "reflejos");
  let montadas = 0;
  const cargador = new TextureLoader();
  const texturas = new Map(await Promise.all(nombres.map(async (nombre) => {
    const url = enlace(nombre);
    const textura = await cargador.loadAsync(url);
    URL.revokeObjectURL(url);
    textura.colorSpace = SRGBColorSpace;
    textura.wrapS = RepeatWrapping;
    textura.wrapT = RepeatWrapping;
    textura.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    montadas += 1;
    avisar("texturas", montadas / nombres.length);
    return [nombre, textura];
  })));
  const reflejos = await cargarReflejos(enlace("reflejos"), indice.maxLuz);

  const materiales = indice.materiales.map(fabricaDeMateriales(indice, texturas, reflejos));
  for (const g of indice.grupos) {
    const geometria = crearGeometria(g, datos);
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

  // Pintar antes de que la gráfica termine de compilar bloquearía la página entera.
  let compilado = false;
  const medir = () => {
    const ancho = anfitrion.clientWidth;
    const alto = anfitrion.clientHeight;
    if (!ancho || !alto) return;
    vertical = ancho / alto <= 4 / 5;
    camara.aspect = ancho / alto;
    renderer.setSize(ancho, alto, false);
    pendiente = true;
    if (compilado) pintar(performance.now());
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
    // Un dedo de lado a lado recorre todo el giro de la vista, ni más ni menos.
    const [desde, hasta] = VISTAS[vista].giro;
    const escala = ((hasta - desde) * 1.15) / Math.max(320, Math.min(anfitrion.clientWidth, 1100));
    girar(-(evento.clientX - dedo.x) * escala, (evento.clientY - dedo.y) * escala * 0.6);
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
  medir();
  await renderer.compileAsync(escena, camara);
  compilado = true;
  avisar("listo", 0.5);
  // Se ensaya el recorrido antes de abrir la puerta: así la gráfica ya tiene todo subido y el
  // primer desliz no da tirones. De paso se mide, y en equipos justos se baja la resolución.
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const ensayo = [0, 240, 385, 535, 650, 720];
  const tiempos = [];
  for (const f of ensayo) {
    fotograma = f;
    const inicio = performance.now();
    colocar(inicio);
    renderer.render(escena, camara);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    tiempos.push(performance.now() - inicio);
    avisar("listo", 0.5 + (tiempos.length / ensayo.length) * 0.5);
    await new Promise((listo) => { setTimeout(listo, 0); });
  }
  const tipico = tiempos.slice(2).sort((x, y) => x - y)[1];
  if (tipico > 24) renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() * Math.sqrt(24 / tipico)));
  fotograma = 0;
  const observador = new ResizeObserver(medir);
  observador.observe(anfitrion);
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
