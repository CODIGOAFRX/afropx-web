// Trae al repositorio el material generado con Blender en AFROPX-3D/Web.
// Uso: node scripts/importar-estudio.mjs [carpeta AFROPX-3D/Web]
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import sharp from "sharp";

const origen = path.resolve(process.argv[2] ?? "../AFROPX-3D/Web");
const modelo = path.join(origen, "modelo");
const destino = path.resolve("assets/3d");
await mkdir(destino, { recursive: true });

const indice = JSON.parse(await readFile(path.join(modelo, "estudio.json"), "utf8"));
const texturas = new Set(indice.materiales.flatMap(({ mapa, mapaEmi }) => [mapa, mapaEmi].filter(Boolean)));
const limite = { "Isolineas.png": 1536, "Medallon.png": 1024, "Sesion.png": 1920, "Mezclador.png": 1920 };

for (const nombre of texturas) {
  await sharp(path.join(modelo, nombre))
    .resize({ width: limite[nombre] ?? 1280, withoutEnlargement: true })
    .webp({ quality: 82, effort: 6, smartSubsample: true })
    .toFile(path.join(destino, nombre.toLowerCase().replace(".png", ".webp")));
}
for (const material of indice.materiales) {
  for (const clave of ["mapa", "mapaEmi"]) {
    if (material[clave]) material[clave] = material[clave].toLowerCase().replace(".png", ".webp");
    else delete material[clave];
  }
}
await sharp(path.join(modelo, "entorno.png")).resize(512, 256).webp({ quality: 96, effort: 6 }).toFile(path.join(destino, "entorno.webp"));
// Trayectoria del recorrido, una muestra cada 5 fotogramas: posición, mirada y focal.
const trayectoria = async (formato) => JSON.parse(await readFile(path.join(modelo, `camara-${formato}.json`), "utf8"));
indice.camara = { cada: 5, h: await trayectoria("h"), v: await trayectoria("v") };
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
// Va comprimido con gzip, pero sin la extensión: así ningún servidor lo descomprime por su cuenta.
await writeFile(path.join(destino, "estudio.bin"), gzipSync(datos, { level: 9 }));

const huella = createHash("sha256");
for (const nombre of ["entorno.webp", ...[...texturas].sort().map((t) => t.toLowerCase().replace(".png", ".webp"))]) huella.update(await readFile(path.join(destino, nombre)));
huella.update(await readFile(path.join(destino, "estudio.bin")));
indice.version = huella.digest("hex").slice(0, 10);
await writeFile(path.join(destino, "estudio.json"), JSON.stringify(indice));
console.log(`Modelo importado: ${indice.grupos.length} mallas y ${texturas.size} texturas.`);
