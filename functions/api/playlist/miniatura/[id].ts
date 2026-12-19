import { edgeCache, methodNotAllowed } from "../../../lib/http";
import type { Env } from "../../../lib/types";

// Portadas servidas desde el propio dominio: YouTube no sabe quién visita la web hasta que
// alguien pulsa una canción. Solo acepta identificadores de vídeo, nunca una URL.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const id = String(context.params.id ?? "");
  if (!/^[\w-]{11}$/u.test(id)) return new Response(null, { status: 404 });

  const cache = edgeCache();
  const key = new Request(
    new URL(`/api/playlist/miniatura/${id}`, context.request.url)
  );
  const cached = await cache.match(key);
  if (cached) return cached;

  let image: Response;
  try {
    image = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, {
      signal: AbortSignal.timeout(5000)
    });
  } catch {
    return new Response(null, { status: 502 });
  }
  if (!image.ok || !image.headers.get("content-type")?.startsWith("image/")) {
    return new Response(null, { status: 404 });
  }

  const response = new Response(image.body, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=604800"
    }
  });
  context.waitUntil(cache.put(key, response.clone()));
  return response;
};

export const onRequest: PagesFunction<Env> = async () =>
  methodNotAllowed(["GET"]);
