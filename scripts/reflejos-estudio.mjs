// Filtra una sola vez los reflejos del estudio (PMREM de three.js) y los guarda como imagen, para
// que ningún visitante espere por ello. Hace falta Chrome. Se repite si cambia entorno.png o three.js.
// Después, ejecuta scripts/importar-estudio.mjs.
// Uso: node scripts/reflejos-estudio.mjs <carpeta de playwright-core> [carpeta AFROPX-3D/Web]
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";
import sharp from "sharp";

const { chromium } = createRequire(`${process.argv[2]}/`)("playwright-core");
const origen = path.resolve(process.argv[3] ?? "../AFROPX-3D/Web", "modelo/entorno.png");
const MAX = 12; // El mismo tope de luz que usa hornear.py.

const codigo = `
import { DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, PMREMGenerator, RGBAFormat, WebGLRenderer } from "three";
window.filtrar = async (url) => {
  const imagen = new Image(); imagen.src = url; await imagen.decode();
  const w = imagen.naturalWidth, h = imagen.naturalHeight, c = new OffscreenCanvas(w, h), x = c.getContext("2d");
  x.drawImage(imagen, 0, 0);
  const px = x.getImageData(0, 0, w, h).data, e = new Uint16Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (j * w + i) * 4, b = ((h - 1 - j) * w + i) * 4; for (let k = 0; k < 3; k++) e[b + k] = DataUtils.toHalfFloat((px[a + k] / 255) ** 2 * ${MAX}); e[b + 3] = 15360; }
  const t = new DataTexture(e, w, h, RGBAFormat, HalfFloatType);
  t.colorSpace = LinearSRGBColorSpace; t.mapping = EquirectangularReflectionMapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  const r = new WebGLRenderer(), rt = new PMREMGenerator(r).fromEquirectangular(t);
  const m = new Uint16Array(rt.width * rt.height * 4); r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, m);
  const bytes = new Array(rt.width * rt.height * 3);
  // La fila 0 de la imagen es la de abajo en la textura.
  for (let i = 0; i < rt.width * rt.height; i++) for (let k = 0; k < 3; k++) bytes[i * 3 + k] = Math.round(Math.sqrt(Math.min(${MAX}, Math.max(0, DataUtils.fromHalfFloat(m[i * 4 + k]))) / ${MAX}) * 255);
  return { w: rt.width, h: rt.height, bytes };
};`;
const { outputFiles } = await build({ stdin: { contents: codigo, resolveDir: process.cwd() }, bundle: true, format: "iife", write: false });
const entorno = await sharp(origen).resize(512, 256).png().toBuffer();
const navegador = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const pagina = await navegador.newPage();
await pagina.addScriptTag({ content: outputFiles[0].text });
const { w, h, bytes } = await pagina.evaluate((url) => window.filtrar(url), `data:image/png;base64,${entorno.toString("base64")}`);
await navegador.close();
const { size } = await sharp(Buffer.from(bytes), { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(path.join(path.dirname(origen), "reflejos.webp"));
console.log(`reflejos.webp: ${w}×${h}, ${Math.round(size / 1024)} KB`);
