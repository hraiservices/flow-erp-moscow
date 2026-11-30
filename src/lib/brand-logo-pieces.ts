/**
 * The Flow > wordmark cut into separate shapes — seven letters, the dot on the "i",
 * the second line's F / l / o / w, its four coloured dots, and the red arrow — so each can animate
 * on its own. Every piece is a transparent WebP in public/brand/logo/, and its box is given as a
 * percentage of the whole logo, so they line up exactly at any size (together they rebuild the
 * original artwork to within an average of under 1/255 per pixel). Listed in reading order, which
 * is the order they appear in on the sign-in screen.
 *
 * `kind` only decides how a piece arrives: letters spring up, dots drop in, the arrow slides in.
 */
export type LogoPiece = { file: string; left: number; top: number; w: number; h: number; kind: "letter" | "dot" | "arrow" };

/** Width / height of the whole wordmark. */
export const FF_LOGO_ASPECT = 460 / 160;

/** Temporary "Flow >" wordmark: four stroked letters plus the teal chevron. Each piece is a full-size
 *  transparent SVG layer (public/brand/logo/), so every box is the whole logo. */
const FULL = { left: 0, top: 0, w: 100, h: 100 } as const;
export const FF_LOGO_PIECES: LogoPiece[] = [
  { file: "p01.svg", ...FULL, kind: "letter" },
  { file: "p02.svg", ...FULL, kind: "letter" },
  { file: "p03.svg", ...FULL, kind: "letter" },
  { file: "p04.svg", ...FULL, kind: "letter" },
  { file: "p05.svg", ...FULL, kind: "arrow" },
];

export const ffLogoSrc = (piece: LogoPiece) => `/brand/logo/${piece.file}`;

/** Fetches every piece into the browser cache, so the sign-in animation never waits on an image. */
export function preloadFfLogo(): void {
  if (typeof window === "undefined") return;
  for (const piece of FF_LOGO_PIECES) new Image().src = ffLogoSrc(piece);
}
