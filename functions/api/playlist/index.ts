import { PLAYLIST_ID, PLAYLIST_SNAPSHOT } from "../../../config/playlist.js";
import { edgeCache, methodNotAllowed } from "../../lib/http";
import { parsePlaylistFeed, type PlaylistVideo } from "../../lib/playlist";
import type { Env } from "../../lib/types";

const FEED = `https://www.youtube.com/feeds/videos.xml?playlist_id=${PLAYLIST_ID}`;

// El canal de YouTube trae como mucho 15 vídeos. Si falla, se sirve la copia guardada.
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const cache = edgeCache();
  const key = new Request(new URL("/api/playlist", context.request.url));
  const cached = await cache.match(key);
  if (cached) return cached;

  let videos: PlaylistVideo[] = [];
  try {
    const feed = await fetch(FEED, { signal: AbortSignal.timeout(5000) });
    if (feed.ok) videos = parsePlaylistFeed(await feed.text());
  } catch (error) {
    console.warn("Playlist de YouTube no disponible", error);
  }
  const live = videos.length > 0;

  const response = new Response(
    JSON.stringify({ ok: true, live, videos: live ? videos : PLAYLIST_SNAPSHOT }),
    {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": `public, max-age=${live ? 3600 : 120}`
      }
    }
  );
  context.waitUntil(cache.put(key, response.clone()));
  return response;
};

export const onRequest: PagesFunction<Env> = async () =>
  methodNotAllowed(["GET"]);
