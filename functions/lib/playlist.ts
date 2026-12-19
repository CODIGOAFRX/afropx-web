export interface PlaylistVideo {
  id: string;
  title: string;
  views: number;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'"
};

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/giu, (whole, code: string) => {
    if (code.startsWith("#")) {
      const point = /^#x/iu.test(code)
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10);
      return point > 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : whole;
    }
    return ENTITIES[code] ?? whole;
  });
}

/** Quita las coletillas de YouTube: «(Official Video)», «(PROD. CHIEF)», «Prod. …». */
export function cleanTitle(title: string): string {
  return title
    .replace(
      /[([](?:official|video|audio|visualizer|lyric|videoclip|prod\b)[^)\]]*[)\]]/giu,
      ""
    )
    .replace(/\s+prod\.?\s+.*$/iu, "")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

/** Lee el canal público (Atom) de una lista de YouTube y la ordena por visitas. */
export function parsePlaylistFeed(xml: string): PlaylistVideo[] {
  const videos: PlaylistVideo[] = [];
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gu)) {
    const id = entry?.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/u)?.[1];
    const title = entry?.match(/<title>([^<]+)<\/title>/u)?.[1];
    const views = Number(entry?.match(/<media:statistics views="(\d+)"/u)?.[1]);
    if (!id || !title || !Number.isFinite(views)) continue;
    videos.push({ id, title: cleanTitle(decode(title)), views });
  }
  return videos.sort((a, b) => b.views - a.views);
}
