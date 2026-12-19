// Landing de AFRX Studios: recorrido por el estudio con el scroll, modelo en 3D y vídeo real.
//
// Grano del vídeo real de «Trabajos»: el ruido de película no se puede comprimir (con el grano aprobado, 9 s de vídeo
// pesan ~50 MB), así que se suma a cada fotograma al pintarlo, igual que hace AV1 con su
// "film grain synthesis". El patrón depende del número de fotograma: si el vídeo se para,
// el grano se queda quieto, y cada fotograma tiene siempre el mismo grano.

import { ALBUM_ID, PLAYLIST_SNAPSHOT } from "../../../config/playlist.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
const usePortrait = window.matchMedia("(max-aspect-ratio: 4/5)").matches;

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function smoothstep(edge0, edge1, value) {
  if (edge1 <= edge0) return value >= edge1 ? 1 : 0;
  const t = clamp((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sourceFor(video) {
  return (usePortrait && video.dataset.srcMobile) || video.dataset.src;
}

/* ---------- Grano por fotograma (WebGL) ---------- */

// Desviación típica medida en el fotograma aprobado (escala 0-255): luminancia y color.
const GRAIN_LUMA = 22.6 / 255;
const GRAIN_CHROMA = 9.3 / 255;
const GRAIN_FPS = 30;
// Lado largo del lienzo: el grano se calcula a esta resolución, como en el fotograma aprobado.
const GRAIN_LONG_SIDE = 1920;

const GRAIN_VERTEX = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const GRAIN_FRAGMENT = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_frame;
uniform float u_seed;
uniform float u_luma;
uniform float u_chroma;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Suma de cuatro uniformes: aproximación gaussiana con desviación típica 1.
float gauss(vec2 cell, float k) {
  float s = u_seed * 7.0 + k * 101.0;
  float sum = hash13(vec3(cell, s + 0.5))
    + hash13(vec3(cell + vec2(37.0, 11.0), s + 13.5))
    + hash13(vec3(cell + vec2(71.0, 53.0), s + 29.5))
    + hash13(vec3(cell + vec2(13.0, 97.0), s + 47.5));
  return (sum - 2.0) * 1.7320508;
}

void main() {
  vec3 color = texture2D(u_frame, v_uv).rgb;
  vec2 cell = floor(gl_FragCoord.xy) + 0.5;
  float luma = gauss(cell, 0.0) * u_luma;
  vec3 chroma = vec3(gauss(cell, 1.0), gauss(cell, 2.0), gauss(cell, 3.0)) * u_chroma;
  gl_FragColor = vec4(clamp(color + luma + chroma, 0.0, 1.0), 1.0);
}`;

function createGrainRenderer(canvas) {
  let gl;
  try {
    gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false
    });
  } catch {
    return null;
  }
  if (!gl) return null;
  const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!precision || precision.precision === 0) return null;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, GRAIN_VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, GRAIN_FRAGMENT);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const seedLocation = gl.getUniformLocation(program, "u_seed");
  gl.uniform1i(gl.getUniformLocation(program, "u_frame"), 0);
  gl.uniform1f(gl.getUniformLocation(program, "u_luma"), GRAIN_LUMA);
  gl.uniform1f(gl.getUniformLocation(program, "u_chroma"), GRAIN_CHROMA);

  return {
    // Pinta un fotograma (vídeo o imagen) con el grano de ese número de fotograma.
    draw(source, width, height, frame) {
      if (!width || !height) return false;
      const scale = GRAIN_LONG_SIDE / Math.max(width, height);
      const targetWidth = Math.round(width * scale);
      const targetHeight = Math.round(height * scale);
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        gl.viewport(0, 0, targetWidth, targetHeight);
      }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      } catch {
        return false;
      }
      gl.uniform1f(seedLocation, frame % 4096);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    }
  };
}

function frameNumber(time) {
  return Math.round(time * GRAIN_FPS);
}

function attachGrain(host, className) {
  const canvas = document.createElement("canvas");
  canvas.className = className;
  canvas.setAttribute("aria-hidden", "true");
  const renderer = createGrainRenderer(canvas);
  if (!renderer) return null;
  host.append(canvas);
  return { canvas, renderer };
}

/* ---------- Película ---------- */

// El scroll mueve un único reloj en fotogramas (0-720) y la cámara del modelo 3D lo sigue.
// Mientras el modelo carga, o si no puede mostrarse, se ve la imagen fija de cada capítulo.
function initFilm(film) {
  const layers = [...film.querySelectorAll("[data-film-layer]")];
  const chapters = [...film.querySelectorAll("[data-film-chapter]")].map((element) => {
    const [from, to] = element.dataset.filmChapter.split(" ").map(Number);
    return {
      element,
      from,
      to,
      frame: element.querySelector(".film-frame"),
      copies: [...element.querySelectorAll("[data-film-copy]")].map((copy) => ({
        copy,
        envelope: copy.dataset.filmCopy.split(/\s+/u).map(Number)
      })),
      top: 0,
      span: 1
    };
  });
  const stage = film.querySelector("[data-estudio]");
  const shade = film.querySelector(".film-shade");
  if (!layers.length || layers.length !== chapters.length) return null;

  film.classList.add("is-live");
  const last = chapters.length - 1;
  const end = chapters[last].to;
  let viewport = window.innerHeight;
  let lastWidth = window.innerWidth;
  let clock = -1;
  let lastTime = 0;
  let running = false;
  let visible = true;
  let arrived = false;
  let model = null;
  let backup = false;

  const measure = () => {
    viewport = window.innerHeight;
    const scrollY = window.scrollY;
    chapters.forEach((chapter, index) => {
      chapter.top = chapter.element.getBoundingClientRect().top + scrollY;
      // El último tramo se recorre en una pantalla; el resto de su altura es para explorar.
      chapter.span = index === last ? viewport : chapter.element.offsetHeight;
    });
  };

  const render = () => {
    const scrollY = window.scrollY;
    const current = chapters.findLastIndex?.((chapter) => scrollY >= chapter.top) ?? chapters.reduce((found, chapter, index) => (scrollY >= chapter.top ? index : found), 0);
    const chapter = chapters[Math.max(0, current)];
    const target = chapter.from + clamp((scrollY - chapter.top) / chapter.span) * (chapter.to - chapter.from);
    if (clock < 0) clock = target;
    // Suavizado por tiempo, no por fotograma: igual a 60 que a 120 Hz.
    const now = performance.now();
    clock += (target - clock) * (1 - Math.exp(-Math.min(0.25, (now - lastTime) / 1000) * 10));
    lastTime = now;
    if (Math.abs(target - clock) < 0.05) clock = target;

    chapters.forEach((item, index) => {
      const shown = clock >= item.from && (clock < item.to || index === last);
      layers[index].style.visibility = shown ? "visible" : "hidden";
      // Sin modelo, la imagen fija también acompaña el scroll: nunca parece una página colgada.
      if (backup && shown && !model) {
        const avance = clamp((clock - item.from) / (item.to - item.from));
        layers[index].style.transform = `scale(${(1.04 + avance * 0.16).toFixed(4)}) translate3d(0, ${(-avance * 2.5).toFixed(2)}%, 0)`;
      }

      const progress = (scrollY - item.top) / item.span;
      let frameVisible = false;
      item.copies.forEach(({ copy, envelope }) => {
        const [inStart, inEnd, outStart, outEnd] = envelope;
        const entered = smoothstep(inStart, inEnd, progress);
        const gone = smoothstep(outStart, outEnd, progress);
        const value = entered * (1 - gone);
        copy.style.opacity = value.toFixed(3);
        copy.style.transform = `translate3d(0, ${((1 - entered) * 28 - gone * 28).toFixed(1)}px, 0)`;
        copy.classList.toggle("is-active", value > 0.5);
        copy.inert = value < 0.05;
        if (value > 0.001) frameVisible = true;
      });
      if (item.frame) item.frame.style.visibility = frameVisible ? "visible" : "hidden";
    });

    // El velo que da contraste al texto se retira antes del relevo: el modelo no lo lleva.
    if (shade) shade.style.opacity = (1 - smoothstep(chapters[last].from, end - 20, clock)).toFixed(3);

    // La vista 3D toma el relevo cuando la cámara del vídeo se para en el último fotograma.
    const reached = clock >= end - 0.6;
    if (model) {
      if (reached) model.liberar();
      else model.seguir(clock);
    }
    if (reached !== arrived) {
      arrived = reached;
      stage?.classList.toggle("is-arrived", arrived);
      stage?.dispatchEvent(new CustomEvent("estudio:llegada", { detail: arrived }));
    }
  };

  const tick = () => {
    render();
    if (visible) window.requestAnimationFrame(tick);
    else running = false;
  };
  const start = () => {
    if (running) return;
    running = true;
    window.requestAnimationFrame(tick);
  };

  measure();
  render();

  new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) start();
    else render(); // Al salir de golpe (un ancla, recargar abajo) no puede quedar texto fijo en pantalla.
  }).observe(film);

  window.addEventListener("resize", () => {
    // En móvil, la barra de direcciones cambia solo la altura: no recalcular evita saltos.
    if (isTouch && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    measure();
    render();
  });
  window.addEventListener("load", () => { measure(); render(); });

  // Los anclajes a un capítulo aterrizan cuando su contenido ya se ve.
  const land = (hash, behavior) => {
    const index = chapters.findIndex(({ element }) => element.id && `#${element.id}` === hash);
    if (index < 0) return false;
    const chapter = chapters[index];
    window.scrollTo({ top: chapter.top + chapter.span * (index === last ? 1.02 : 0.45), behavior });
    return true;
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    const hash = link?.getAttribute("href");
    if (!hash || !land(hash, "smooth")) return;
    event.preventDefault();
    history.replaceState(null, "", hash);
  });
  if (window.location.hash) window.addEventListener("load", () => land(window.location.hash, "instant"), { once: true });
  return {
    isArrived: () => arrived,
    clock: () => Math.max(0, clock),
    onVisible: (notify) => new IntersectionObserver(([entry]) => notify(entry.isIntersecting)).observe(film),
    setModel: (value) => { model = value; },
    showBackup: () => {
      if (backup) return;
      backup = true;
      film.querySelectorAll("[data-film-layer] [data-srcset]").forEach((source) => { source.srcset = source.dataset.srcset; });
      film.querySelectorAll("[data-film-layer] [data-src]").forEach((image) => { image.src = image.dataset.src; });
    },
    refresh: () => { measure(); render(); },
    stage: film.querySelector(".film-stage")
  };
}

/* ---------- Pantalla de carga ---------- */

// El logo se llena con el progreso real. Se abre cuando el estudio está descargado, montado y ensayado.
function initCarga() {
  const html = document.documentElement;
  const pantalla = document.querySelector("[data-carga]");
  if (!pantalla || !html.classList.contains("cargando")) return { progreso() {}, abrir() {}, abierta: () => true };
  const barra = pantalla.querySelector("[data-carga-barra]");
  const cifra = pantalla.querySelector("[data-carga-cifra]");
  const entrar = pantalla.querySelector("[data-carga-entrar]");
  let real = 0;
  let visto = 0;
  let abierta = false;
  let alAbrir = null;
  let antes = performance.now();

  const pintar = (ahora) => {
    if (!html.classList.contains("cargando")) return;
    const paso = Math.min(0.1, (ahora - antes) / 1000);
    antes = ahora;
    visto += (real - visto) * (1 - Math.exp(-paso * 9));
    if (real - visto < 0.004) visto = real;
    const tanto = Math.round(visto * 100);
    pantalla.style.setProperty("--nivel", `${(100 - visto * 100).toFixed(1)}%`);
    cifra.textContent = `${tanto} %`;
    barra.setAttribute("aria-valuenow", String(tanto));
    if (abierta && visto >= 0.995) {
      html.classList.remove("cargando");
      return;
    }
    window.requestAnimationFrame(pintar);
  };
  window.requestAnimationFrame(pintar);

  const forzar = () => {
    if (abierta) return;
    abierta = true;
    alAbrir?.();
    html.classList.remove("cargando");
  };
  // Con mala cobertura, a los 6 s se puede pasar; a los 12 s se entra solo.
  window.setTimeout(() => { if (!abierta) entrar.hidden = false; }, 6000);
  window.setTimeout(forzar, 12000);
  entrar.addEventListener("click", forzar);
  return {
    progreso: (valor) => { real = Math.max(real, valor); },
    abrir: () => { real = 1; abierta = true; },
    forzar,
    alForzar: (aviso) => { alAbrir = aviso; },
    abierta: () => abierta
  };
}

/* ---------- Estudio en 3D ---------- */

// Qué se cuenta de cada punto, dónde va su marca (metros, ejes de Blender) y su nombre.
const PUNTOS = {
  sala: { texto: "Arrastra para mirar alrededor o elige un punto para acercarte." },
  pantallas: { nombre: "Pantallas", en: [0, 0.09, 1.08], texto: "A la izquierda, la sesión. A la derecha, el mezclador con todas las pistas." },
  monitores: { nombre: "Monitores", en: [-0.61, 0.0, 1.17], texto: "Un par de monitores de campo cercano, uno a cada lado de las pantallas." },
  micro: { nombre: "Micrófono", en: [0.2, -0.3, 1.46], texto: "Aquí se graban las voces, con filtro y brazo articulado." },
  ssl: { nombre: "SSL 2+", en: [0.66, -0.09, 0.84], texto: "La interfaz de audio: por aquí entra la voz y sale la escucha." },
  auriculares: { nombre: "Auriculares", en: [0.43, -0.31, 0.84], texto: "Para escuchar la base mientras grabas sin que se cuele en la toma." },
  sofa: { nombre: "Sofá", en: [-0.1, -2, 0.6], texto: "Dos plazas para sentarse a escuchar el tema entero." }
};

function initEstudio(host, film, carga) {
  const vista = host.querySelector("[data-estudio-vista]");
  const marcas = host.querySelector("[data-estudio-puntos]");
  const texto = host.querySelector("[data-estudio-texto]");
  const mandos = host.querySelector("[data-estudio-mandos]");
  const botones = [...mandos.querySelectorAll("[data-ir]")];
  // Con el recorrido en marcha, el mismo lienzo acompaña toda la película y no solo la sala.
  if (film) film.stage.insertBefore(vista, film.stage.querySelector(".film-shade"));
  let estudio = null;
  let estado = "espera";
  let cerca = false;
  let intentos = 0;

  const puntos = Object.entries(PUNTOS).filter(([, { en }]) => en).map(([id, { nombre, en }]) => {
    const marca = document.createElement("button");
    marca.type = "button";
    marca.tabIndex = -1;
    marca.className = "estudio-punto";
    marca.innerHTML = "<i></i><span></span>";
    marca.lastElementChild.textContent = nombre;
    marca.addEventListener("click", () => ir(id));
    marcas.append(marca);
    return { marca, en, id };
  });

  const colocarMarcas = ({ vista: actual, volando, proyectar }) => {
    const enSala = actual === "sala" && !volando;
    marcas.classList.toggle("is-on", enSala);
    if (!enSala) return;
    const { clientWidth: w, clientHeight: h } = vista;
    puntos.forEach(({ marca, en }) => {
      const p = proyectar(en);
      const dentro = p.delante && p.x > 0.03 && p.x < 0.97 && p.y > 0.1 && p.y < 0.92;
      marca.hidden = !dentro;
      if (dentro) marca.style.transform = `translate(${(p.x * w).toFixed(1)}px, ${(p.y * h).toFixed(1)}px)`;
    });
  };

  function ir(id) {
    if (!estudio) return;
    estudio.ir(id);
    botones.forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.ir === id)));
    texto.textContent = PUNTOS[id].texto;
  }

  const actualizar = () => {
    const lista = estado === "lista";
    vista.classList.toggle("is-on", lista);
    vista.classList.toggle("is-libre", lista && (!film || film.isArrived()));
    host.classList.toggle("is-on", lista && cerca && (!film || film.isArrived()));
    estudio?.activar(lista && cerca);
  };

  const cargar = async () => {
    if (estado !== "espera") return;
    estado = "cargando";
    intentos += 1;
    texto.textContent = "Cargando el estudio en 3D…";
    try {
      const previa = window.__estudio;
      const { crearEstudio } = await import(host.dataset.modulo);
      estudio = await crearEstudio(vista, {
        modelo: previa?.url ?? host.dataset.modelo,
        primera: intentos === 1 ? previa?.primera : undefined,
        movimientoReducido: reduceMotion,
        alMover: colocarMarcas,
        alProgreso: carga.progreso
      });
      if (film && !film.isArrived()) estudio.seguir(film.clock());
      else estudio.liberar();
      film?.setModel(estudio);
      estado = "lista";
      mandos.hidden = false;
      texto.textContent = PUNTOS.sala.texto;
      actualizar();
      carga.abrir();
    } catch (error) {
      console.warn("Estudio 3D:", error);
      vista.querySelectorAll("canvas").forEach((lienzo) => lienzo.remove());
      estado = "fallo";
      film?.showBackup();
      texto.textContent = "Tu navegador no puede mostrar el modelo en 3D, pero esta es la sala.";
      actualizar();
      carga.forzar?.();
    }
  };

  botones.forEach((boton) => boton.addEventListener("click", () => ir(boton.dataset.ir)));
  mandos.addEventListener("click", (event) => {
    const orden = event.target.closest("[data-camara]")?.dataset.camara;
    if (orden === "izquierda") estudio.girar(-0.22, 0);
    else if (orden === "derecha") estudio.girar(0.22, 0);
    else if (orden === "cerca") estudio.acercar(0.85);
    else if (orden === "lejos") estudio.acercar(1.18);
  });
  host.addEventListener("estudio:llegada", ({ detail }) => {
    // Al volver hacia arriba, el scroll recupera la cámara y el panel vuelve a la sala.
    if (!detail) {
      botones.forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.ir === "sala")));
      if (estado === "lista") texto.textContent = PUNTOS.sala.texto;
    }
    actualizar();
  });
  // Los móviles tiran el 3D de la memoria al cambiar de aplicación. Se vuelve a montar al
  // regresar (sale de la caché) y, mientras, acompañan las imágenes fijas.
  vista.addEventListener("estudio:perdido", () => {
    estudio?.destruir();
    estudio = null;
    film?.setModel(null);
    film?.showBackup();
    mandos.hidden = true;
    estado = intentos < 4 ? "espera" : "fallo";
    actualizar();
    if (document.visibilityState === "visible") window.setTimeout(cargar, 300);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && estado === "espera" && intentos > 0) cargar();
  });

  if (film) {
    film.onVisible((valor) => { cerca = valor; actualizar(); });
    carga.alForzar?.(() => { if (estado !== "lista") film.showBackup(); });
    if (carga.abierta()) film.showBackup();
    cargar();
    return;
  }
  new IntersectionObserver(([entrada]) => { if (entrada.isIntersecting) cargar(); }, { rootMargin: "100% 0px" }).observe(host);
  new IntersectionObserver(([entrada]) => {
    cerca = entrada.isIntersecting;
    actualizar();
  }).observe(host);
}

/* ---------- Vídeo en bucle de Trabajos ---------- */

function initAmbient(video) {
  if (reduceMotion) return;
  const host = video.parentElement;
  let grain = null;
  let loaded = false;
  let playing = false;
  let lastFrame = -1;

  const paint = () => {
    const frame = frameNumber(video.currentTime);
    if (frame === lastFrame) return;
    if (grain.renderer.draw(video, video.videoWidth, video.videoHeight, frame)) {
      lastFrame = frame;
      host.classList.add("has-frame");
    }
  };

  const loop = () => {
    if (!playing) return;
    paint();
    if (typeof video.requestVideoFrameCallback === "function") video.requestVideoFrameCallback(loop);
    else window.requestAnimationFrame(loop);
  };

  // El lienzo del grano se crea al llegar a la sección: hacerlo al abrir frenaba la carga.
  const prepararGrano = () => {
    grain = attachGrain(host, "studio-works-canvas");
    if (!grain) return;
    video.addEventListener("playing", () => {
      if (playing) return;
      playing = true;
      loop();
    });
    video.addEventListener("pause", () => { playing = false; });
  };

  new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        if (!loaded) {
          loaded = true;
          prepararGrano();
          video.poster = video.dataset.poster;
          video.src = sourceFor(video);
        }
        video.play().catch(() => {});
      } else if (loaded) {
        video.pause();
      }
    });
  }, { rootMargin: "200px 0px" }).observe(video);
}

/* ---------- Frase palabra a palabra ---------- */

function initWordReveal(element) {
  const words = element.textContent.trim().split(/\s+/u);
  element.textContent = "";
  const spans = words.map((word, index) => {
    const span = document.createElement("span");
    span.className = "word";
    if (word.replace(/[.,]/gu, "") === "dirección") span.classList.add("word-red");
    span.textContent = word;
    element.append(span);
    if (index < words.length - 1) element.append(" ");
    return span;
  });
  if (reduceMotion || !("IntersectionObserver" in window)) {
    spans.forEach((span) => span.classList.add("is-on"));
    return;
  }
  // Cálculo directo por posición: funciona también si se salta el párrafo desde el menú.
  let queued = false;
  const update = () => {
    queued = false;
    const line = window.innerHeight * 0.62;
    spans.forEach((span) => span.classList.toggle("is-on", span.getBoundingClientRect().top < line));
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
}

/* ---------- Trabajos: canciones con sus visitas ---------- */

const VISIBLES = 6;
const ALBUM = { id: ALBUM_ID, title: "A la gente buena le pasan cosas malas" };
const cifras = new Intl.NumberFormat("es-ES", { useGrouping: "always" });

// El álbum abre la sección y es lo que suena por defecto. Debajo, las demás canciones de la
// lista, de más a menos vistas: al elegir una, suena en el mismo reproductor.
function initTrabajos(host) {
  const uno = (nombre) => host.querySelector(`[data-trabajos-${nombre}]`);
  const [visor, play, ahora, album, lista, mas, total] = ["visor", "play", "ahora", "album", "lista", "mas", "total"].map(uno);
  let videos = PLAYLIST_SNAPSHOT;
  let sonando = null;
  let abiertas = false;

  const plegar = () => {
    const filas = [...lista.children];
    filas.forEach((fila, puesto) => { fila.hidden = !abiertas && puesto >= VISIBLES; });
    mas.hidden = filas.length <= VISIBLES;
    mas.textContent = abiertas ? "Ver menos" : `Ver las ${filas.length}`;
    mas.setAttribute("aria-expanded", String(abiertas));
  };
  const marcar = () => {
    lista.querySelectorAll("button").forEach((boton) => {
      if (boton.dataset.id === sonando) boton.setAttribute("aria-current", "true");
      else boton.removeAttribute("aria-current");
    });
  };

  const pintar = () => {
    total.textContent = cifras.format(videos.reduce((suma, { views }) => suma + views, 0));
    lista.replaceChildren(...videos.filter(({ id }) => id !== ALBUM_ID).map((cancion) => {
      const fila = document.createElement("li");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "studio-track";
      boton.dataset.id = cancion.id;
      const imagen = document.createElement("img");
      Object.assign(imagen, { alt: "", width: 320, height: 180, loading: "lazy", src: `/api/playlist/miniatura/${cancion.id}` });
      const nombre = document.createElement("strong");
      nombre.textContent = cancion.title;
      const cifra = document.createElement("span");
      cifra.textContent = `${cifras.format(cancion.views)} visitas`;
      boton.append(imagen, nombre, cifra);
      boton.addEventListener("click", () => reproducir(cancion));
      fila.append(boton);
      return fila;
    }));
    plegar();
    marcar();
  };

  function reproducir({ id, title }) {
    sonando = id;
    const marco = document.createElement("iframe");
    marco.className = "studio-player-frame";
    marco.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    marco.title = `${title}, en YouTube`;
    marco.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    marco.referrerPolicy = "strict-origin-when-cross-origin";
    marco.allowFullscreen = true;
    visor.replaceChildren(marco);
    const otra = id !== ALBUM_ID;
    ahora.hidden = !otra;
    album.hidden = !otra;
    ahora.textContent = otra ? `Suena: ${title}` : "";
    marcar();
    host.closest(".studio-works")?.querySelector("[data-ambient]")?.pause();
    // La lista queda debajo del reproductor: se sube para ver qué suena.
    const { top, bottom } = visor.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
      visor.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  play.addEventListener("click", () => reproducir(ALBUM));
  album.addEventListener("click", () => reproducir(ALBUM));
  mas.addEventListener("click", () => { abiertas = !abiertas; plegar(); });
  // Nada de esta sección se descarga hasta que el visitante se acerca a ella.
  const observador = new IntersectionObserver(([entrada]) => {
    if (!entrada.isIntersecting) return;
    observador.disconnect();
    pintar();
    fetch("/api/playlist")
      .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
      .then((datos) => {
        if (!datos?.live || !datos.videos?.length) return;
        videos = datos.videos;
        pintar();
      })
      .catch(() => {}); // Si YouTube no contesta, se queda la copia guardada.
  }, { rootMargin: "900px 0px" });
  observador.observe(host);
}

const film = document.querySelector("[data-film]");
const reloj = film && !reduceMotion && "IntersectionObserver" in window && "fetch" in window ? initFilm(film) : null;
const sala = document.querySelector("[data-estudio]");
if (sala && "IntersectionObserver" in window) initEstudio(sala, reloj, initCarga());
document.querySelectorAll("[data-ambient]").forEach(initAmbient);
document.querySelectorAll("[data-word-reveal]").forEach(initWordReveal);
document.querySelectorAll("[data-trabajos]").forEach(initTrabajos);
