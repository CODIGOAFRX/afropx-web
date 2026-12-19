// Trae al repositorio el material generado con Blender en AFROPX-3D/Web y lo empaqueta en dos
// versiones: estudio-g.bin (ordenador) y estudio-m.bin (móvil, con menos detalle donde no se nota).
// Uso: node scripts/importar-estudio.mjs [carpeta AFROPX-3D/Web]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const origen = path.resolve(process.argv[2] ?? "../AFROPX-3D/Web");
const modelo = path.join(origen, "modelo");
const destino = path.resolve("assets/3d");
await mkdir(destino, { recursive: true });

const indice = JSON.parse(await readFile(path.join(modelo, "estudio.json"), "utf8"));
const texturas = new Set(indice.materiales.flatMap(({ mapa, mapaEmi }) => [mapa, mapaEmi].filter(Boolean)));
// Trayectoria del recorrido, una muestra cada 5 fotogramas: posición, mirada y focal.
const trayectoria = async (formato) => JSON.parse(await readFile(path.join(modelo, `camara-${formato}.json`), "utf8"));
const camara = { cada: 5, h: await trayectoria("h"), v: await trayectoria("v") };
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);

// Los puntos de pared y suelo que quedan detrás de una moldura se hornean en negro y dibujan
// dientes en el borde. Se sustituyen por la luz de sus vecinos visibles.
const datos = gunzipSync(await readFile(path.join(modelo, "estudio.bin.gz")));
for (const grupo of indice.grupos) {
  if (!/^(Gotelé|Gres)/u.test(indice.materiales[grupo.m].nombre)) continue;
  const inicio = datos.byteOffset;
  const luz = new Uint16Array(datos.buffer.slice(inicio + grupo.luz, inicio + grupo.luz + grupo.v * 6));
  const Indices = grupo.v < 65536 ? Uint16Array : Uint32Array;
  const indices = new Indices(datos.buffer.slice(inicio + grupo.idx, inicio + grupo.idx + grupo.i * Indices.BYTES_PER_ELEMENT));
  const vecinos = Array.from({ length: grupo.v }, () => new Set());
  for (let t = 0; t < indices.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      vecinos[indices[t + k]].add(indices[t + ((k + 1) % 3)]);
      vecinos[indices[t + ((k + 1) % 3)]].add(indices[t + k]);
    }
  }
  let cambiados = 0;
  for (let pasada = 0; pasada < 4; pasada += 1) {
    const antes = luz.slice();
    const brillo = (v) => antes[v * 3] + antes[v * 3 + 1] * 1.4 + antes[v * 3 + 2] * 0.6;
    for (let v = 0; v < grupo.v; v += 1) {
      const claros = [...vecinos[v]].sort((x, y) => brillo(y) - brillo(x)).slice(0, Math.max(2, Math.ceil(vecinos[v].size / 2)));
      if (claros.length < 2) continue;
      const media = claros.reduce((suma, n) => suma + brillo(n), 0) / claros.length;
      if (brillo(v) > media * 0.8) continue;
      cambiados += 1;
      for (let c = 0; c < 3; c += 1) luz[v * 3 + c] = Math.round((claros.reduce((suma, n) => suma + antes[n * 3 + c], 0) / claros.length) * 0.92);
    }
  }
  Buffer.from(luz.buffer).copy(datos, grupo.luz);
  console.log(`${indice.materiales[grupo.m].nombre}: ${cambiados} correcciones en ${grupo.v} puntos.`);
}

/* ---------- Simplificar y empaquetar ---------- */

// Error máximo en metros. «Cerca» es la mesa y su equipo, que la cámara recorre a medio metro.
const VERSIONES = {
  g: { cerca: 0.00022, lejos: 0.0012, ancho: { "Isolineas.png": 1536, "Medallon.png": 1024, "Sesion.png": 1920, "Mezclador.png": 1920, "Seda.png": 384 }, otras: 800, calidad: 80 },
  m: { cerca: 0.0007, lejos: 0.005, ancho: { "Isolineas.png": 768, "Medallon.png": 512, "Sesion.png": 1152, "Mezclador.png": 1152, "Seda.png": 256 }, otras: 384, calidad: 68 }
};
const CENTRO = [0.05, 1, 0.15]; // Ejes de la web: x, alto, fondo.
const RADIO_CERCA = 1.15;
// La luz se guarda con 10 bits en raíz cúbica: más finura en las sombras, que es donde se ven escalones.
const NIVELES = 1023;

const leerGrupo = (grupo) => {
  const inicio = datos.byteOffset;
  const trozo = (desde, bytes) => datos.buffer.slice(inicio + desde, inicio + desde + bytes);
  const Indices = grupo.v < 65536 ? Uint16Array : Uint32Array;
  return {
    pos: new Uint16Array(trozo(grupo.pos, grupo.v * 6)),
    nor: new Int8Array(trozo(grupo.nor, grupo.v * 3)),
    luz: grupo.luz === undefined ? null : new Uint16Array(trozo(grupo.luz, grupo.v * 6)),
    uv: grupo.uv === undefined ? null : new Float32Array(trozo(grupo.uv, grupo.v * 8)),
    idx: Uint32Array.from(new Indices(trozo(grupo.idx, grupo.i * Indices.BYTES_PER_ELEMENT)))
  };
};

const zigzag = (n) => ((n << 1) ^ (n >> 31)) >>> 0;
// Cada canal va por diferencias con el vértice anterior y con sus bytes separados: así gzip rinde el doble.
const planos = (valores, canales, bytes) => {
  const n = valores.length / canales;
  const salida = Buffer.alloc(valores.length * bytes);
  for (let c = 0; c < canales; c += 1) {
    let previo = 0;
    for (let i = 0; i < n; i += 1) {
      const actual = valores[i * canales + c];
      const z = zigzag(actual - previo);
      previo = actual;
      for (let b = 0; b < bytes; b += 1) salida[(c * bytes + b) * n + i] = (z >>> (8 * b)) & 255;
    }
  }
  return salida;
};

for (const [version, ajuste] of Object.entries(VERSIONES)) {
  const partes = [];
  let total = 0;
  const meter = (buffer) => { const en = total; partes.push(buffer); total += buffer.length; return en; };
  const grupos = [];
  let triangulos = 0;
  for (const grupo of indice.grupos) {
    const g = leerGrupo(grupo);
    const puntos = new Float32Array(grupo.v * 3);
    for (let i = 0; i < puntos.length; i += 1) puntos[i] = grupo.min[i % 3] + g.pos[i] * grupo.esc[i % 3];
    // Normal y luz también cuentan como error: no se puede borrar una sombra ni un canto.
    const atributos = new Float32Array(grupo.v * 6);
    for (let v = 0; v < grupo.v; v += 1) {
      for (let c = 0; c < 3; c += 1) {
        atributos[v * 6 + c] = g.nor[v * 3 + c] / 127;
        atributos[v * 6 + 3 + c] = g.luz ? g.luz[v * 3 + c] / 65535 : 0;
      }
    }
    const zonas = [[], []];
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = g.idx[t] * 3;
      const lejos = Math.hypot(puntos[a] - CENTRO[0], puntos[a + 1] - CENTRO[1], puntos[a + 2] - CENTRO[2]) > RADIO_CERCA;
      zonas[Number(lejos)].push(g.idx[t], g.idx[t + 1], g.idx[t + 2]);
    }
    const reducidos = zonas.map((lista, lejos) => {
      if (!lista.length || indice.materiales[grupo.m].vidrio) return Uint32Array.from(lista);
      const error = lejos ? ajuste.lejos : ajuste.cerca;
      const pesoNormal = error * 4;
      const pesoLuz = error * 28;
      return MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(lista), puntos, 3, atributos, 6,
        [pesoNormal, pesoNormal, pesoNormal, pesoLuz, pesoLuz, pesoLuz], null, 0, error, ["LockBorder", "ErrorAbsolute"])[0];
    });
    const idx = new Uint32Array(reducidos[0].length + reducidos[1].length);
    idx.set(reducidos[0]);
    idx.set(reducidos[1], reducidos[0].length);
    if (!idx.length) continue;
    const [mapa, usados] = MeshoptEncoder.reorderMesh(idx, true, true);
    const mover = (origen, canales, f = (x) => x) => {
      const salida = new Int32Array(usados * canales);
      for (let v = 0; v < grupo.v; v += 1) {
        if (mapa[v] === 0xffffffff) continue;
        for (let c = 0; c < canales; c += 1) salida[mapa[v] * canales + c] = f(origen[v * canales + c]);
      }
      return salida;
    };
    // Índices respecto al vértice más alto visto: casi todos quedan en uno o dos dígitos.
    const relativos = new Int32Array(idx.length);
    let alto = 0;
    for (let i = 0; i < idx.length; i += 1) {
      relativos[i] = alto - idx[i];
      if (idx[i] >= alto) alto = idx[i] + 1;
    }
    const indices = Buffer.alloc(idx.length * 3);
    relativos.forEach((r, i) => { const z = zigzag(r); for (let b = 0; b < 3; b += 1) indices[b * idx.length + i] = (z >>> (8 * b)) & 255; });
    const salida = { m: grupo.m, v: usados, i: idx.length, min: grupo.min, esc: grupo.esc,
      idx: meter(indices), pos: meter(planos(mover(g.pos, 3), 3, 3)), nor: meter(planos(mover(g.nor, 3), 3, 2)) };
    if (g.luz) salida.luz = meter(planos(mover(g.luz, 3, (x) => Math.round(Math.cbrt((x / 65535) ** 2) * NIVELES)), 3, 2));
    if (g.uv) salida.uv = meter(planos(mover(g.uv, 2, (x) => Math.round(x * 4096)), 2, 3));
    grupos.push(salida);
    triangulos += idx.length / 3;
  }
  // Texturas y reflejos viajan dentro del mismo archivo: una sola petición y un progreso exacto.
  const imagenes = {};
  const sinPng = (nombre) => nombre.toLowerCase().replace(".png", "");
  for (const nombre of texturas) {
    const imagen = await sharp(path.join(modelo, nombre)).resize({ width: ajuste.ancho[nombre] ?? ajuste.otras, withoutEnlargement: true })
      .webp({ quality: ajuste.calidad, effort: 6, smartSubsample: true }).toBuffer();
    imagenes[sinPng(nombre)] = [meter(imagen), imagen.length];
  }
  const reflejos = await readFile(path.join(modelo, "reflejos.webp"));
  imagenes.reflejos = [meter(reflejos), reflejos.length];
  const materiales = indice.materiales.map(({ mapa, mapaEmi, ...resto }) => ({
    ...resto, ...(mapa && { mapa: sinPng(mapa) }), ...(mapaEmi && { mapaEmi: sinPng(mapaEmi) })
  }));
  const cabecera = Buffer.from(JSON.stringify({ maxLuz: indice.maxLuz, niveles: NIVELES, camara, imagenes, materiales, grupos }));
  const largo = Buffer.alloc(4);
  largo.writeUInt32LE(cabecera.length);
  // Va comprimido con gzip, pero sin la extensión: así ningún servidor lo descomprime por su cuenta.
  const archivo = gzipSync(Buffer.concat([largo, cabecera, ...partes]), { level: 9 });
  await writeFile(path.join(destino, `estudio-${version}.bin`), archivo);
  console.log(`estudio-${version}.bin: ${Math.round(triangulos / 1000)} mil triángulos, ${grupos.reduce((n, g) => n + g.v, 0)} vértices, ${(archivo.length / 1e6).toFixed(2)} MB`);
}
console.log("Si ha cambiado entorno.png, ejecuta también scripts/reflejos-estudio.mjs.");
