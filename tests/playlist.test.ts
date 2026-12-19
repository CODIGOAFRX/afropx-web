import { describe, expect, it } from "vitest";
import { PLAYLIST_SNAPSHOT } from "../config/playlist.js";
import { cleanTitle, parsePlaylistFeed } from "../functions/lib/playlist";

const entry = (id: string, title: string, views: number) =>
  `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><media:group><media:community><media:statistics views="${views}"/></media:community></media:group></entry>`;

describe("playlist de trabajos", () => {
  it("ordena por visitas, limpia los títulos y descarta entradas rotas", () => {
    const videos = parsePlaylistFeed(
      `<feed><title>AFRX STUDIOS</title>${entry("Y3mF1eDZ7CM", "Disco - Afro Px (Visualizer)", 453)}${entry("ELjF_16QfA4", "Pboy - Cora Fr&#237;o (Official Video)", 265436)}${entry("malo", "Sin identificador", 9)}<entry><title>Sin datos</title></entry></feed>`
    );
    expect(videos).toEqual([
      { id: "ELjF_16QfA4", title: "Pboy - Cora Frío", views: 265436 },
      { id: "Y3mF1eDZ7CM", title: "Disco - Afro Px", views: 453 }
    ]);
  });

  it("conserva las colaboraciones y quita el resto de coletillas", () => {
    expect(cleanTitle("AFRO PX - CAOS (FEAT BEEFSOUP)")).toBe("AFRO PX - CAOS (FEAT BEEFSOUP)");
    expect(cleanTitle("Pboy, Cocco Lexa - All Eyez On Me (Official Audio) Prod. Pabloziv")).toBe("Pboy, Cocco Lexa - All Eyez On Me");
    expect(cleanTitle("FRÂNCES - WINE & DINE FREESTYLE (PROD. CHIEF)")).toBe("FRÂNCES - WINE & DINE FREESTYLE");
  });

  it("la copia de reserva está ordenada y completa", () => {
    const views = PLAYLIST_SNAPSHOT.map((video) => video.views);
    expect(views).toEqual([...views].sort((a, b) => b - a));
    expect(PLAYLIST_SNAPSHOT.every((video) => /^[\w-]{11}$/u.test(video.id))).toBe(true);
  });
});
