// Película del estudio: el scroll controla el tiempo de cada clip.
// Técnica: vídeo cargado como blob (seeks fiables sin depender de byte ranges),
// currentTime suavizado en un bucle rAF y fundido con zoom entre clips.
//
// Grano: el ruido de película no se puede comprimir (con el grano aprobado, 9 s de vídeo
// pesan ~50 MB), así que se suma a cada fotograma al pintarlo, igual que hace AV1 con su
// "film grain synthesis". El patrón depende del número de fotograma: si el vídeo se para,
// el grano se queda quieto, y cada fotograma tiene siempre el mismo grano.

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

function primeVideo(video) {
  // iOS no pinta un vídeo que solo ha recibido seeks: un play/pause silencioso lo despierta.
  const attempt = video.play();
  if (attempt && typeof attempt.then === "function") {
    attempt.then(() => video.pause()).catch(() => {});
  }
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

function initFilm(film) {
  const layers = [...film.querySelectorAll("[data-film-layer]")].map((layer) => ({
    layer,
    video: layer.querySelector("video"),
    poster: layer.querySelector("img"),
    grain: null,
    posterDrawn: false,
    state: "idle",
    duration: 0,
    current: 0
  }));
  const chapters = [...film.querySelectorAll("[data-film-chapter]")].map((element) => ({
    element,
    frame: element.querySelector(".film-frame"),
    copies: [...element.querySelectorAll("[data-film-copy]")].map((copy) => ({
      copy,
      envelope: copy.dataset.filmCopy.split(/\s+/u).map(Number)
    })),
    top: 0,
    height: 0,
    videoSpan: 1,
    copySpan: 1
  }));
  const progressBar = film.querySelector("[data-film-progress]");
  if (!layers.length || layers.length !== chapters.length) return;

  film.classList.add("is-live");
  layers.forEach((entry) => { entry.grain = attachGrain(entry.layer, "film-canvas"); });
  if (layers.every((entry) => entry.grain)) film.classList.add("has-grain");
  else layers.forEach((entry) => { entry.grain?.canvas.remove(); entry.grain = null; });

  let viewport = window.innerHeight;
  let lastWidth = window.innerWidth;
  let filmTop = 0;
  let filmSpan = 1;
  let fade = 1;
  let running = false;
  let visible = true;
  const seekThreshold = isTouch ? 0.02 : 0.008;

  const measure = () => {
    viewport = window.innerHeight;
    const scrollY = window.scrollY;
    filmTop = film.getBoundingClientRect().top + scrollY;
    filmSpan = Math.max(1, film.offsetHeight - viewport);
    fade = viewport * 0.2;
    chapters.forEach((chapter, index) => {
      chapter.top = chapter.element.getBoundingClientRect().top + scrollY;
      chapter.height = chapter.element.offsetHeight;
      chapter.copySpan = Math.max(1, chapter.height - viewport);
      chapter.videoSpan = index === chapters.length - 1 ? chapter.copySpan : chapter.height;
    });
  };

  const drawVideo = (entry) => {
    const { video, grain } = entry;
    if (!grain) {
      entry.layer.classList.add("is-ready");
      return;
    }
    if (grain.renderer.draw(video, video.videoWidth, video.videoHeight, frameNumber(video.currentTime))) {
      entry.layer.classList.add("is-ready");
    }
  };

  // Mientras llega el vídeo, el póster ya se muestra con el mismo grano.
  const drawPoster = (entry) => {
    const { poster, grain } = entry;
    if (entry.posterDrawn || !grain || entry.state === "ready" || !poster?.complete || !poster.naturalWidth) return;
    entry.posterDrawn = grain.renderer.draw(poster, poster.naturalWidth, poster.naturalHeight, 0);
    if (entry.posterDrawn) entry.layer.classList.add("has-frame");
  };

  const load = (entry) => {
    if (entry.state !== "idle" || !entry.video) return;
    entry.state = "loading";
    fetch(sourceFor(entry.video))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.blob();
      })
      .then((blob) => {
        const { video } = entry;
        video.addEventListener("loadedmetadata", () => {
          entry.duration = Number.isFinite(video.duration) ? video.duration : 0;
          entry.state = "ready";
          primeVideo(video);
          video.currentTime = Math.min(entry.current, Math.max(0, entry.duration - 0.05));
        }, { once: true });
        // Cada seek terminado pinta su fotograma: el grano solo cambia si cambia la imagen.
        video.addEventListener("seeked", () => {
          drawVideo(entry);
          entry.layer.classList.add("has-frame");
        });
        video.src = URL.createObjectURL(blob);
        video.load();
      })
      .catch(() => {
        // Sin vídeo queda el póster: la página sigue siendo legible.
        entry.state = "failed";
      });
  };

  const render = () => {
    const scrollY = window.scrollY;
    const last = chapters.length - 1;
    // Al terminar la película el escenario se va con el scroll; el texto fijo lo acompaña.
    const exit = Math.max(0, scrollY - (filmTop + filmSpan));

    chapters.forEach((chapter, index) => {
      const entry = layers[index];
      const next = chapters[index + 1];

      if (scrollY > chapter.top - viewport * 1.6) load(entry);

      const fadeIn = index === 0 ? 1 : smoothstep(chapter.top - fade, chapter.top + fade, scrollY);
      const nextIn = next ? smoothstep(next.top - fade, next.top + fade, scrollY) : 0;
      // La capa entrante se pinta encima; la saliente se oculta cuando la nueva ya cubre.
      const opacity = nextIn >= 1 ? 0 : fadeIn;
      const scale = index === 0 ? 1 + nextIn * 0.05 : 1.08 - fadeIn * 0.08 + nextIn * 0.05;
      entry.layer.style.opacity = opacity.toFixed(3);
      entry.layer.style.visibility = opacity > 0 ? "visible" : "hidden";
      entry.layer.style.transform = `scale(${scale.toFixed(4)})`;

      if (opacity > 0) drawPoster(entry);

      if (entry.state === "ready" && opacity > 0) {
        const progress = clamp((scrollY - chapter.top) / chapter.videoSpan);
        const target = progress * Math.max(0, entry.duration - 0.05);
        entry.current += (target - entry.current) * 0.2;
        if (Math.abs(target - entry.current) < 0.002) entry.current = target;
        const { video } = entry;
        if (!video.seeking && Math.abs(video.currentTime - entry.current) > seekThreshold) {
          video.currentTime = entry.current;
        }
      }

      // El texto sigue el mismo reloj que el vídeo del capítulo.
      const copyProgress = clamp((scrollY - chapter.top) / chapter.videoSpan, -1, 2);
      let frameVisible = false;
      chapter.copies.forEach(({ copy, envelope }) => {
        const [inStart, inEnd, outStart, outEnd] = envelope;
        const shown = smoothstep(inStart, inEnd, copyProgress);
        const gone = smoothstep(outStart, outEnd, copyProgress);
        const value = index === last && outStart > 1 ? shown : shown * (1 - gone);
        copy.style.opacity = value.toFixed(3);
        copy.style.transform = `translate3d(0, ${((1 - shown) * 32 - gone * 32 - exit).toFixed(1)}px, 0)`;
        copy.classList.toggle("is-active", value > 0.5);
        if (value > 0.001) frameVisible = true;
      });
      chapter.frame.style.visibility = frameVisible && exit < viewport ? "visible" : "hidden";
    });

    if (progressBar) {
      progressBar.style.transform = `scaleX(${clamp((scrollY - filmTop) / filmSpan).toFixed(4)})`;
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
  load(layers[0]);
  layers.forEach((entry) => entry.poster?.addEventListener("load", () => render(), { once: true }));

  new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) start();
  }).observe(film);

  window.addEventListener("resize", () => {
    // En móvil, la barra de direcciones cambia solo la altura: no recalcular evita saltos.
    if (isTouch && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    measure();
    render();
  });
  window.addEventListener("load", () => { measure(); render(); });

  const wake = () => layers.forEach((entry) => entry.state === "ready" && primeVideo(entry.video));
  window.addEventListener("touchstart", wake, { once: true, passive: true });
  window.addEventListener("pointerdown", wake, { once: true, passive: true });

  // Los anclajes a un capítulo aterrizan cuando su texto ya es visible.
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const chapter = chapters.find(({ element }) => element.id && `#${element.id}` === link.getAttribute("href"));
    if (!chapter) return;
    event.preventDefault();
    window.scrollTo({ top: chapter.top + chapter.copySpan * 0.4, behavior: "smooth" });
    history.replaceState(null, "", link.getAttribute("href"));
  });
}

/* ---------- Vídeo en bucle de Trabajos ---------- */

function initAmbient(video) {
  if (reduceMotion) return;
  const host = video.parentElement;
  const grain = attachGrain(host, "studio-works-canvas");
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

  if (grain) {
    video.addEventListener("playing", () => {
      if (playing) return;
      playing = true;
      loop();
    });
    video.addEventListener("pause", () => { playing = false; });
  }

  new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        if (!loaded) {
          loaded = true;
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

const film = document.querySelector("[data-film]");
if (film && !reduceMotion && "IntersectionObserver" in window && "fetch" in window) initFilm(film);
document.querySelectorAll("[data-ambient]").forEach(initAmbient);
document.querySelectorAll("[data-word-reveal]").forEach(initWordReveal);
