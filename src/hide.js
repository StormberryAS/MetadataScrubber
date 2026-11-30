/*! src/hide.js is compiled from ts/src/hide.ts by tools/build-ts.sh, which leaves out every comment
    but this one: the explanations are in the source. Edit the TypeScript, never the .js: the build
    refuses to overwrite a hand edit, and its check mode fails on one. */
export const PICTURE_HOLDING_ID = /thumbnail|preview|gain-?map|mpf|extra-image|aux-image|^jpeg:trailing:|^(?:png|webp):trailing|^png:iend-data|^jpeg:stray|extra-copies|^irb:embedded|^heic:item:|^xmp:extended|c2pa/;
export function holdsPicture(id) {
    return PICTURE_HOLDING_ID.test(id);
}
export const EMOJI_REACH = 0.7;
export function hideItemBounds(item) {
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
export function hideItemTouches(item, region) {
    const b = hideItemBounds(item);
    return b.x1 > region.x && b.x0 < region.x + region.w && b.y1 > region.y && b.y0 < region.y + region.h;
}
export function cleanColour(text) {
    return typeof text === 'string' && /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : null;
}
const EMOJI_SEQUENCE = /^(?:\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?[\u{E0020}-\u{E007F}]*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2}|[0-9#*]️?⃣)$/u;
export function isOneEmoji(text) {
    if (!text)
        return false;
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)];
        if (parts.length !== 1)
            return false;
    }
    return EMOJI_SEQUENCE.test(text);
}
