import SITE_CONFIG, { getFeaturedRelease } from "../../../config/site.js";
import { initAnalytics, track } from "./analytics.js";

function hydrateContacts() {
  document.querySelectorAll("[data-artist-email]").forEach((element) => {
    const display =
      element.dataset.artistEmailCase === "upper"
        ? SITE_CONFIG.site.contactEmail.toUpperCase()
        : SITE_CONFIG.site.contactEmail;
    if (element instanceof HTMLAnchorElement) {
      element.href = `mailto:${SITE_CONFIG.site.contactEmail}`;
    }
    if (element.dataset.artistEmailText !== "false") {
      element.textContent = display;
    }
  });

  document.querySelectorAll("[data-mixing-email]").forEach((element) => {
    if (element instanceof HTMLAnchorElement) {
      element.href = `mailto:${SITE_CONFIG.site.mixingEmail}`;
    }
  });

  document.querySelectorAll("[data-booking-link]").forEach((element) => {
    if (element instanceof HTMLAnchorElement) {
      element.href = "/mixing/reservar/";
    }
  });
}

const RELEASE_TICK_MS = 1_000;

function parseInstant(value) {
  const time = Date.parse(String(value || ""));
  return Number.isFinite(time) ? time : null;
}

function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1_000));
  const pad = (value) => String(value).padStart(2, "0");
  const days = Math.floor(total / 86_400);
  const clock = `${pad(Math.floor((total % 86_400) / 3_600))}:${pad(
    Math.floor((total % 3_600) / 60)
  )}:${pad(total % 60)}`;
  return days > 0 ? `${days}D ${clock}` : clock;
}

function readReleaseLink(link, release) {
  const key = link.dataset.releaseLink;
  return {
    link,
    url: String(release.links[key] || link.getAttribute("href") || "").trim(),
    note: link.querySelector("[data-release-note]"),
    output: link.querySelector("[data-release-countdown]"),
    target: parseInstant(release.countdowns?.[key]),
    // Un enlace "gated" permanece bloqueado hasta que la cuenta atrás llega a cero,
    // aunque ya exista la URL: es el caso de un vídeo todavía privado.
    gated: link.dataset.countdownGate === "true"
  };
}

// Devuelve true cuando el enlace ya no necesita seguir refrescándose.
function paintReleaseLink(entry, now) {
  const { link, url, note, output, target, gated } = entry;
  const remaining = target === null ? 0 : target - now;
  const released = remaining <= 0;
  const usable = Boolean(url) && (released || !gated);

  if (output) {
    if (target !== null) output.dateTime = new Date(target).toISOString();
    output.textContent = released ? "" : formatRemaining(remaining);
    output.hidden = released;
  }

  if (usable) {
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.classList.remove("is-unavailable");
    link.removeAttribute("aria-disabled");
  } else {
    link.removeAttribute("href");
    link.classList.add("is-unavailable");
    link.setAttribute("aria-disabled", "true");
  }

  link.classList.toggle("is-released", released && usable);

  if (note) {
    const label = released
      ? link.dataset.readyLabel
      : usable
        ? link.dataset.liveLabel || link.dataset.readyLabel
        : link.dataset.pendingLabel;
    note.textContent = label || (usable ? "Abrir enlace" : "Disponible pronto");
  }

  return released;
}

// Textos que pasan de "cuándo sale" a "ya está fuera" sin recargar la página.
function paintReleaseState(targets, release, releasedAt, now) {
  if (!targets.length || releasedAt === null) return true;
  const released = now >= releasedAt;
  const label = released ? release.statusReleased : release.status;
  targets.forEach((target) => {
    target.textContent = label || "";
    target.classList.toggle("is-released", released);
  });
  return released;
}

function hydrateRelease() {
  const release = getFeaturedRelease();
  if (!release?.links) return;

  const entries = [...document.querySelectorAll("[data-release-link]")].map((link) =>
    readReleaseLink(link, release)
  );
  const states = [...document.querySelectorAll("[data-release-state]")];
  if (!entries.length && !states.length) return;
  const releasedAt = parseInstant(release.releasedAt);

  // map antes de every: every cortocircuita y dejaría elementos sin pintar.
  const paintAll = () => {
    const now = Date.now();
    const done = entries.map((entry) => paintReleaseLink(entry, now));
    done.push(paintReleaseState(states, release, releasedAt, now));
    return done.every(Boolean);
  };

  if (paintAll()) return;
  const timer = window.setInterval(() => {
    if (paintAll()) window.clearInterval(timer);
  }, RELEASE_TICK_MS);
}

async function copyText(value, button) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const input = document.createElement("textarea");
    input.value = value;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    document.execCommand("copy");
    input.remove();
  }

  const original = button.textContent;
  button.textContent = button.dataset.copySuccess || "Copiado";
  button.setAttribute("data-copied", "true");
  window.setTimeout(() => {
    button.textContent = original;
    button.removeAttribute("data-copied");
  }, 1_800);
}

function initCopyAndShare() {
  document.addEventListener("click", async (event) => {
    const copyButton = event.target.closest("[data-copy]");
    if (copyButton) {
      const value =
        copyButton.dataset.copy === "current-url"
          ? window.location.href
          : copyButton.dataset.copy;
      await copyText(value, copyButton);
      track("link_copy", copyButton.dataset.trackDetail || "page");
      return;
    }

    const shareButton = event.target.closest("[data-share]");
    if (!shareButton) return;
    const data = {
      title: shareButton.dataset.shareTitle || document.title,
      text: shareButton.dataset.shareText || "",
      url:
        shareButton.dataset.share === "current-url"
          ? window.location.href
          : shareButton.dataset.share
    };
    track("share_open", shareButton.dataset.trackDetail || "page");

    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    await copyText(data.url, shareButton);
  });
}

function initEnhancedReveals() {
  if (!("IntersectionObserver" in window)) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;

  const candidates = document.querySelectorAll(
    "[data-scroll-reveal]:not(.is-visible)"
  );
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );
  candidates.forEach((candidate) => observer.observe(candidate));
}

hydrateContacts();
hydrateRelease();
initCopyAndShare();
initEnhancedReveals();
initAnalytics();

window.AfroPX = Object.freeze({
  config: SITE_CONFIG,
  track
});
