/*! src/hide.js is compiled from ts/src/hide.ts by tools/build-ts.sh, which leaves out every comment
    but this one: the explanations are in the source. Edit the TypeScript, never the .js: the build
    refuses to overwrite a hand edit, and its check mode fails on one. */

// Hide parts (1.2.0): the parts of that feature that need no page, so Node tests run them as they
// ship. The drawing, the pointer handling and the check after the save are in ts/app.ts.
//
// No DOM, no dependencies: this runs in browsers and in Node 24 alike.

/**
 * One thing hidden in the picture. All numbers are in right-way-up full-picture pixels (the space
 * of the crop rectangle), whatever the crop is. A colour is "#rrggbb" and always opaque. An
 * emoji's size is its em size.
 */
export type HideItem =
  | { kind: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number; colour: string }
  | { kind: 'emoji'; cx: number; cy: number; size: number; emoji: string }
  | { kind: 'stroke'; points: { x: number; y: number }[]; width: number; colour: string };

/** A box in picture pixels. */
export type HideBox = { x0: number; y0: number; x1: number; y1: number };

/**
 * The ids of details that can hold a picture of their own: a built-in preview, a thumbnail, an HDR
 * gain map, a second picture in an MPF index or after the end of the image, extra or auxiliary
 * images in a HEIC file, any other data the engine says "may hold anything" (after the end of a
 * PNG or WebP file, stray bytes in a JPEG, a second copy of the EXIF or XMP block, which can carry
 * its own thumbnail, an embedded Photoshop resource, an item of a HEIC file, extended XMP), and
 * Content Credentials (which can carry a thumbnail of the parent picture). A picture that hides parts is re-saved from a fresh canvas, so none of these can be in
 * its new file; if the read-back lists one, the page does not offer the file (processEntry).
 * Deliberately wide: a false alarm costs a retry, a miss costs the hidden part.
 */
export const PICTURE_HOLDING_ID = /thumbnail|preview|gain-?map|mpf|extra-image|aux-image|^jpeg:trailing:|^(?:png|webp):trailing|^png:iend-data|^jpeg:stray|extra-copies|^irb:embedded|^heic:item:|^xmp:extended|c2pa/;

/** Whether a detail's id names something that can hold a picture. */
export function holdsPicture(id: string): boolean {
  return PICTURE_HOLDING_ID.test(id);
}

// How far an emoji's picture reaches from its centre, as a share of its em size. The colour emoji
// fonts draw a glyph a little wider than the em square, so this is generous: it is used to decide
// whether an emoji touches the crop (a miss there would leave a part unhidden without the page
// saying so) and to place the outline and to find an emoji under a finger.
export const EMOJI_REACH = 0.7;

/** The smallest box that holds the item, a little generous for an emoji. */
export function hideItemBounds(item: HideItem): HideBox {
  if (item.kind === 'emoji') {
    const r = item.size * EMOJI_REACH;
    return { x0: item.cx - r, y0: item.cy - r, x1: item.cx + r, y1: item.cy + r };
  }
  if (item.kind === 'stroke') {
    const r = item.width / 2;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of item.points) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    return { x0: x0 - r, y0: y0 - r, x1: x1 + r, y1: y1 + r };
  }
  return { x0: item.x, y0: item.y, x1: item.x + item.w, y1: item.y + item.h };
}

/** Whether any part of the item can lie inside the region (a box in picture pixels). */
export function hideItemTouches(item: HideItem, region: { x: number; y: number; w: number; h: number }): boolean {
  const b = hideItemBounds(item);
  return b.x1 > region.x && b.x0 < region.x + region.w && b.y1 > region.y && b.y0 < region.y + region.h;
}

/** "#rrggbb" in lower case, or null for anything else (a colour is never transparent). */
export function cleanColour(text: unknown): string | null {
  return typeof text === 'string' && /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : null;
}

// One emoji sequence: a pictograph with an optional emoji presentation selector or skin tone, an
// optional run of tag characters (the flags of England, Scotland and Wales), joined by zero width
// joiners to more of the same; or two regional indicators (a flag); or a keycap.
const EMOJI_SEQUENCE = /^(?:\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?[\u{E0020}-\u{E007F}]*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2}|[0-9#*]️?⃣)$/u;

/**
 * Whether the text is exactly one emoji. Intl.Segmenter says whether it is one grapheme (a thumbs
 * up with a skin tone, a flag and a family are each one); where it is missing, the sequence test
 * alone decides, which also accepts joined sequences and refuses two emoji in a row.
 */
export function isOneEmoji(text: string): boolean {
  if (!text) return false;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)];
    if (parts.length !== 1) return false;
  }
  return EMOJI_SEQUENCE.test(text);
}
