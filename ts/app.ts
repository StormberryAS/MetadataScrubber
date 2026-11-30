/*! app.js is compiled from ts/app.ts by tools/build-ts.sh, which leaves out every comment but
    this one: the explanations are in the source. Edit the TypeScript, never the .js: the build
    refuses to overwrite a hand edit, and its check mode fails on one. */

// MetadataScrubber: the interface (ES module).
//
// Everything happens in this page; nothing is sent anywhere. The page policy forbids
// network requests, inline styles and blob: pictures, which shapes this file:
//  * previews are drawn on <canvas> from createImageBitmap(file), never <img src=blob:>
//  * positions and sizes are set through element.style, never through style attributes
//  * the only blob: URLs are download links, and old ones are revoked
//  * metadata values come from untrusted files, so they are only ever written with
//    textContent, never as HTML
//
// Two ways to make the new file:
//  * lossless: scrub() removes the ticked items and leaves the picture bytes untouched
//  * re-saved: when the user crops, hides parts, resizes, changes format, or removes a
//    rotation that is not "normal", the picture is drawn on a canvas, encoded by the
//    browser, and only the kept EXIF details are written back with buildExif() and
//    insertExif()
// Either way the new file is read back with inspect(), and its privacy word comes from
// privacyWord() on that read-back, never from what we meant to do.
//
// One button makes the new file, and it is neutral ("Prepare picture"): a person may
// only want to edit or resize. When nothing would change, no identical copy is made;
// the page says so instead.
//
// Edit the picture (1.2.0): Crop and Hide parts. Hiding paints solid shapes, an emoji or
// brush strokes over the picture on the same canvas the re-save path already draws on, so
// what is under them is gone from the new file's pixels. There is no blur and no pixelation,
// on purpose: both can be partly undone or recognised. A new file that hides parts is only
// offered after two checks (see processEntry): nothing in it can hold another copy of the
// picture, and each hidden area, read back from the new file, matches what was drawn.
//
// Take a photo (1.1.0): on phones and tablets the website offers the device's camera app
// through a file input with capture="environment", and the photo then goes through the
// normal steps like any picture. In the Android app the same button opens the app's own
// camera (window.MSAndroid.takePhoto); its photo is made without metadata, and when the
// page's own read-back agrees (a JPEG with nothing listed and nothing to normalise), the
// photo itself is the new file and is offered at once, without pressing Prepare picture.

import { GROUPS, TIERS, buildExif, detectFormat, insertExif, inspect, privacyWord, scrub } from './src/scrub-core.js';
import type { Item, Tier } from './src/core/taxonomy.js';
import { EMOJI_REACH, cleanColour, hideItemBounds, hideItemTouches, holdsPicture, isOneEmoji } from './src/hide.js';
import type { HideItem } from './src/hide.js';

// Types, erased when compiled; see README, TypeScript.
export type Format = NonNullable<ReturnType<typeof detectFormat>>;
export type Info = Awaited<ReturnType<typeof inspect>>;
export type Word = ReturnType<typeof privacyWord>;
export type Rect = { x: number; y: number; w: number; h: number };
export type { HideItem };
export type HideKind = 'rect' | 'ellipse' | 'emoji' | 'brush';
/**
 * What the encoder remembers of one hidden area to check it in the new file (see
 * hideProbe): its box in the new file's pixels and a sample of the pixels that the item
 * covers completely, with the colours that were drawn there before encoding.
 */
export type HideProbeItem = { x: number; y: number; w: number; h: number; at: Uint32Array; rgb: Uint8Array; emoji: boolean };
export type HideProbe = { items: HideProbeItem[]; skipped: number };
/** One loaded file. */
export interface Entry {
  file: File;
  bytes: Uint8Array;
  format: Format;
  info: Info;
  /** kept only when one file is loaded */
  bitmap: ImageBitmap | null;
  decodable: boolean;
  turned: boolean;
  w: number;
  h: number;
  thumb?: HTMLCanvasElement;
}
/** One line of the list, merged by id across files. */
export type Row = Item & { count: number; values: Set<string> };
export type ListItem = (Item & { count?: undefined; values?: undefined }) | Row;
/** A copy of the choices on screen, see readOptions(). */
export interface Options {
  resize: { mode: string; value?: number; bytes?: number };
  format: 'same' | Format;
  background: string;
  cropOn: boolean;
  /** a copy of the hide items, empty unless editing is on for the one picture loaded */
  hide: HideItem[];
  error: string | null;
  field: 'resize-percent' | 'resize-edge' | 'resize-size' | null;
  selected: Set<string>;
  cropRect: Rect | null;
}
/** What will happen to one file, see planEntry(). */
export interface Plan {
  remove: Set<string>;
  region: Rect;
  bake: boolean;
  crop: Rect | null;
  resized: boolean;
  convert: boolean;
  resave: boolean;
  sizeLimit: number | null | undefined;
  scale: number;
  outW: number;
  outH: number;
  enc: Format;
  warnings: string[];
  notes: string[];
  decodable: boolean;
  /** the hide items that touch the region, drawn into the new file */
  hide: HideItem[];
  /** how many hide items lie wholly outside the crop */
  hideOutside: number;
}
export type Encoded = { bytes: Uint8Array; width: number; height: number; quality: number | null | undefined; scale: number; probe?: HideProbe };
export type Encode = (scale: number, quality: number | undefined) => Promise<Encoded>;
/** One new file, see processEntry(). */
export interface Made {
  bytes: Uint8Array;
  format: Format;
  width: number;
  height: number;
  quality: number | null | undefined;
  lossless: boolean;
  readback: Info;
  word: Word;
  notes: string[];
  warnings: string[];
  /** set when parts were hidden: how many were checked in the new file, and the largest difference measured */
  hideCheck?: { checked: number; skipped: number; worst: number; over: number };
}
export type OkResult = Made & { entry: Entry; index: number; camera?: boolean; error?: undefined };
export type FailedResult = { entry: Entry; index: number; error: Error; camera?: undefined };
export type Result = OkResult | FailedResult;
/** The page's elements by id. Every one is in index.html, and nothing removes them. */
export type PageElements = {
  'announcer': HTMLDivElement;
  'background-field': HTMLDivElement;
  'background-input': HTMLInputElement;
  'camera-input': HTMLInputElement;
  'choose-btn': HTMLButtonElement;
  'colour-note': HTMLParagraphElement;
  'crop-box': HTMLDivElement;
  'crop-layer': HTMLDivElement;
  'crop-options': HTMLDivElement;
  'crop-part': HTMLDivElement;
  'crop-ratios': HTMLDivElement;
  'crop-readout': HTMLParagraphElement;
  'crop-toggle': HTMLInputElement;
  'drop-zone': HTMLDivElement;
  'edit-card': HTMLElement;
  'edit-controls': HTMLDivElement;
  'edit-multi': HTMLParagraphElement;
  'edit-notes': HTMLUListElement;
  'edit-options': HTMLDivElement;
  'edit-toggle': HTMLInputElement;
  'edit-tools': HTMLDivElement;
  'edit-unavailable': HTMLParagraphElement;
  'file-input': HTMLInputElement;
  'file-list': HTMLUListElement;
  'file-summary': HTMLParagraphElement;
  'format-field': HTMLDivElement;
  'format-select': HTMLSelectElement;
  'go-btn': HTMLButtonElement;
  'go-nothing': HTMLParagraphElement;
  'go-stale': HTMLParagraphElement;
  'hide-add': HTMLButtonElement;
  'hide-canvas': HTMLCanvasElement;
  'hide-clear': HTMLButtonElement;
  'hide-colour-field': HTMLDivElement;
  'hide-colour-input': HTMLInputElement;
  'hide-colour-shown': HTMLParagraphElement;
  'hide-emoji': HTMLInputElement;
  'hide-emoji-error': HTMLParagraphElement;
  'hide-emoji-field': HTMLDivElement;
  'hide-emoji-picks': HTMLDivElement;
  'hide-kinds': HTMLDivElement;
  'hide-layer': HTMLDivElement;
  'hide-list': HTMLUListElement;
  'hide-list-title': HTMLHeadingElement;
  'hide-outline': HTMLDivElement;
  'hide-part': HTMLDivElement;
  'hide-readout': HTMLParagraphElement;
  'hide-size': HTMLInputElement;
  'hide-size-field': HTMLDivElement;
  'hide-size-readout': HTMLSpanElement;
  'hide-swatches': HTMLDivElement;
  'hide-undo': HTMLButtonElement;
  'meta-empty': HTMLParagraphElement;
  'meta-groups': HTMLDivElement;
  'meta-intro': HTMLParagraphElement;
  'meta-warnings': HTMLUListElement;
  'mode-box': HTMLDivElement;
  'mode-line': HTMLParagraphElement;
  'mode-reasons': HTMLUListElement;
  'name-input': HTMLInputElement;
  'name-preview': HTMLParagraphElement;
  'pick-actions': HTMLDivElement;
  'pick-card': HTMLElement;
  'pick-errors': HTMLDivElement;
  'preview-canvas': HTMLCanvasElement;
  'preview-missing': HTMLParagraphElement;
  'preview-title': HTMLHeadingElement;
  'preview-wrap': HTMLDivElement;
  'reset-btn': HTMLButtonElement;
  'resize-edge': HTMLInputElement;
  'resize-error': HTMLParagraphElement;
  'resize-percent': HTMLInputElement;
  'resize-set': HTMLFieldSetElement;
  'resize-size': HTMLInputElement;
  'resize-unit': HTMLSelectElement;
  'results': HTMLElement;
  'results-list': HTMLDivElement;
  'results-title': HTMLHeadingElement;
  'select-count': HTMLParagraphElement;
  'stage': HTMLDivElement;
  'workspace': HTMLDivElement;
};

// ---------------------------------------------------------------------------------------
// Constants

const MIME: Record<Format, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
const EXT: Record<Format, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', heic: 'heic' };
const FORMAT_NAME: Record<string, string> = { jpeg: 'JPEG', png: 'PNG', webp: 'WebP', heic: 'HEIC' };
const TIER_ORDER: Tier[] = ['red', 'amber', 'green'];
const TIER_RANK: Record<Tier, number> = { red: 0, amber: 1, green: 2 };
const TIER_WORD: Record<Tier, string> = { red: 'Red', amber: 'Amber', green: 'Green' };
const GROUP_RANK = Object.fromEntries(GROUPS.map((g, i) => [g.id, i]));
const GROUP_LABEL = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]));
// The tiers ticked for removal to start with: red only (0.0.3). Free text that can name
// people (captions, titles, descriptions, keywords, comments) is red; amber holds only
// structured details (dates, time zone, camera, lens, software, the HDR details), kept
// unless the user ticks them. Green holds rotation and the colour profile; removing those
// re-saves many phone photos and can shift colours, so it starts unticked too.
const DEFAULT_TIERS = new Set(['red']);
// The HDR gain map changes how the photo looks, not who took it, so it and its XMP
// description stay unticked: the engine keeps only the fields a gain map needs to render
// and lists everything else in or around it as its own detail, ticked by tier.
const GAIN_MAP_ID = 'jpeg:trailing:gain-map';
const HEIC_GAIN_MAP_ID = 'heic:gain-map';
const GAIN_MAP_IDS = new Set([GAIN_MAP_ID, HEIC_GAIN_MAP_ID]);
// The amber details that belong to the gain map itself: unticked to start with, and named
// in the note on a result that kept them. An iPhone gain map (JPEG or HEIC) also needs the
// photo's Apple HDR brightness, two numbers the engine keeps in a maker note of their own.
const GAIN_MAP_OWN = new Set([GAIN_MAP_ID, HEIC_GAIN_MAP_ID, 'xmp:gainmap', 'exif:apple-hdr']);
// Details whose removal changes how the picture looks on a screen: the colour profile (of
// the picture or of its gain map) and the HDR gain map with what it needs. Ticking any of
// them (red copies, ticked by default, do not count) shows COLOUR_NOTE_TEXT above the button.
const COLOUR_LOSS_IDS = new Set(['icc:profile', 'png:colour', `${GAIN_MAP_ID}:colour`, ...GAIN_MAP_OWN]);
const COLOUR_NOTE_TEXT = 'Colours may look a little duller and bright areas less vivid on HDR screens.';

// The tier words and their meanings, from the spec's file name table. The colour is the
// tier of the most sensitive kind of item that can be left in a file with that word.
const PRIVACY: Record<Word, { tier: Tier; text: string }> = {
  public: { tier: 'amber', text: 'Safe to share publicly: location, serial numbers, names, captions and the hidden preview are gone. Dates and device details may remain; check them under Amber.' },
  minimal: { tier: 'green', text: 'Only technical data left: rotation, colour, size and exposure.' },
  clean: { tier: 'green', text: 'No metadata left at all.' },
  custom: { tier: 'red', text: 'Your own selection. Check the list of what remains.' },
};
const CUSTOM_WARNING = 'Not recommended for public sharing.';
const GAIN_MAP_KEPT_NOTE = 'The HDR gain map stays, so the photo keeps its brightness on HDR screens. Tick HDR gain map under Amber for a minimal file.';

// Share and Copy, under Save. The page never sends anything itself: Share hands the new
// file to the device's own share sheet, and Copy puts the picture on the clipboard.
const SHARE_WARNING_TEXT = 'Once it is online, you cannot take it back. Your device will open the app you choose.';
const SHARE_FAILED = 'The file could not be shared. Save it and share it from your device instead.';
const COPY_DONE = 'Copied. The image is on your clipboard without its file details. Once you paste it online, you cannot take it back.';
// In the Android app the copied picture can be pasted for 2 minutes, then the app deletes it
// (Marcos, 2026-10-06: "keep website as is. do the 2 minutes limit on the app, including the message").
const COPY_DONE_APP = 'Copied. You can paste it for the next 2 minutes.';
// Shown in its place once those 2 minutes are over (Marcos, 2026-10-06: "fix it").
const COPY_EXPIRED_APP = 'The copy has expired. Tap Copy image again to paste it.';
const COPY_FAILED = 'The image could not be copied. Save it instead.';

// Take a photo (1.1.0). The line under a photo taken in the app's own camera, and what a
// screen reader hears when it arrives. "Made without", not "removed": the app never wrote
// the camera's header anywhere (CameraActivity in the Android app).
const CAMERA_BUTTON = 'Take a photo';
const CAMERA_NOTE = 'Taken in MetadataScrubber: made without a location or device details.';
const CAMERA_DONE = 'Photo taken. No metadata in it. It is ready to save or share.';
// Above that photo's result, where the page would otherwise say the new file would be the
// same as the original and offer Prepare picture, which would make nothing.
const CAMERA_IDLE = 'This photo is already your new file, below. To make another version, edit, resize or change the format first.';

const RATIOS: Record<string, number | null> = { free: null, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '1.91:1': 1.91 };

// Re-saving with no size limit: high quality, so the loss is as small as it can be.
const RESAVE_QUALITY: Record<string, number | undefined> = { jpeg: 0.92, webp: 0.9 };
// Size limit: search on scale at a good fixed quality first, then lower the quality step
// by step to a floor, and only then make the picture smaller than FLOOR_EDGE.
const SIZE_QUALITY = 0.85;
// A size search stops once a version fits and uses at least this share of the target.
const CLOSE_ENOUGH = 0.97;
const QUALITY_STEPS = [0.8, 0.75, 0.7];
const FLOOR_EDGE = 1280;
const TARGET_SHARE = 0.95;
const MIN_EDGE = 16;

const PREVIEW_LONG_EDGE = 1600;
const THUMB_EDGE = 72;
// Canvases up to this many pixels work in every current browser, so they are not tested
// first. iOS Safari's limit is exactly this area.
const SAFE_CANVAS_AREA = 16777216;

const ROTATION_ID = /^exif:orientation(?::\d+)?$/;
const HEIC_NO_PREVIEW = 'Preview is not available for HEIC in this browser. Removing metadata still works; editing, resizing and changing format do not.';
const OTHER_NO_PREVIEW = 'This browser could not open the picture itself, so there is no preview. Removing metadata still works; editing, resizing and changing format do not.';
const DAMAGED_NO_PREVIEW = 'This picture looks damaged or only partly saved, so this browser cannot show it. Removing metadata still works; editing, resizing and changing format do not.';
const RESAVE_LINE = 'Cropping, hiding parts, resizing or changing format re-saves the picture.';

// Hide parts (1.2.0). The size slider is a share of the picture's shorter side: a shape or an
// emoji from 2 to 100 per cent (20 to start with), the brush from 0.5 to 20 per cent (4).
const HIDE_SIZE = { min: 2, max: 100, start: 20, step: 1 };
const HIDE_BRUSH = { min: 0.5, max: 20, start: 4, step: 0.5 };
const HIDE_COLOURS: Record<string, string> = { '#000000': 'Black', '#ffffff': 'White', '#808080': 'Grey' };
const HIDE_EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Twemoji Mozilla", sans-serif';
const HIDE_KIND_NAME: Record<string, string> = { rect: 'Square', ellipse: 'Circle', emoji: 'Emoji', stroke: 'Brush stroke' };
const EMOJI_MESSAGE = 'Type or paste one emoji.';
const EMOJI_NOT_DRAWN = 'This device has no picture for that emoji. Choose another one.';
const HIDE_UNDO_LIMIT = 60;
// The check after the save (see hideProbe and checkHidden). At most this many fully covered
// pixels are kept per hidden area, so a large picture costs no more than a small one.
const PROBE_SAMPLES = 2500;
// For JPEG and WebP, the covered pixels this close to the item's edge are not compared (see hideProbe).
const PROBE_ERODE = 2;
// A sampled pixel is "far" when any colour channel is this many levels off.
const PROBE_FAR = 96;
// The most the mean absolute difference per colour channel may be, over the pixels a hidden
// area covers completely (for JPEG and WebP: not within PROBE_ERODE pixels of its edge), between
// the drawn picture (before it was encoded) and the new file read back. Measured on the
// fixtures (tests/e2e.ts, flow hide-tolerance, 2026-11-26: every format, quality 92 down to the
// lowest the size search uses, the picture made smaller, parts from 0.5 to 20 per cent of the
// shorter side), worst mean difference per channel, in a 0 to 255 scale:
//   PNG:  0.00 in every run (lossless; the limit 2 only allows for a browser's rounding).
//   JPEG and WebP, a square, circle or brush stroke: 0.03 to 3.4, and up to 10.6 for the
//         thinnest brush that is still checked (0.5 per cent of an 853 pixel picture, a stroke
//         of 4 pixels). A stroke too thin to keep any pixel clear of its edge is not compared.
//   JPEG and WebP, an emoji of at least EMOJI_CHECK_MIN_PX pixels: 2.2 at 20 per cent of the
//         shorter side, up to 19.1 at 5 per cent at quality 70 (the 8 quick picks, a 15 KB
//         limit). An emoji has many small edges inside it, and the encoder blurs each, so it
//         has a wider limit than a solid colour.
// Where the picture shows through instead of a solid colour or an emoji, the difference is
// tens of levels (a photo's sky against black is over 100), and PROBE_FAR_SHARE sees an area
// that is wrong in one part even when its mean is not.
const PROBE_TOLERANCE: Record<string, { solid: number; emoji: number }> = {
  png: { solid: 2, emoji: 2 },
  jpeg: { solid: 20, emoji: 32 },
  webp: { solid: 20, emoji: 32 },
};
// The most pixels of an area that may be "far" (a colour channel PROBE_FAR levels off or more).
// Zero in every run on the fixtures; the limit leaves room for a rounding of the odd pixel.
const PROBE_FAR_SHARE = 0.01;
// An emoji that draws nothing at this many pixels (its em size in the new file) or more is one the
// device has no picture for. Below it, an emoji can fail to draw for being tiny.
const EMOJI_BLANK_MIN_PX = 4;
// In JPEG and WebP, an emoji smaller than this (its em size in the new file) is not compared.
const EMOJI_CHECK_MIN_PX = 24;
const HIDE_EMOJI_BLANK = 'An emoji in the picture could not be drawn on this device, so the new file is not offered. Delete that emoji or choose another one.';
const HIDE_CHECK_FAILED = 'The hidden parts could not be confirmed in the new file, so it is not offered. Try again, or choose PNG.';

// A tiny EXIF block holding only Orientation = 6, used once per format to learn whether
// this browser turns pictures by their rotation setting when it decodes them.
const ORIENT_TEST_TIFF = new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);

// ---------------------------------------------------------------------------------------
// Small helpers

// A known id gives its element type; any other id may find nothing.
const $ = (
  (id: string) => document.getElementById(id)) as { <K extends keyof PageElements>(id: K): PageElements[K]; (id: string): HTMLElement | null };

// Builds an element. Strings become text nodes, so untrusted text can never become markup.
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown> | null, ...kids: unknown[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = (value as string);
    else if (key === 'text') node.textContent = (value as string);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value as EventListener);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid instanceof Node ? kid : String(kid));
  }
  return node;
}

const intFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const fmtInt = (n: number) => intFormat.format(Math.round(n));
const fmtDims = (w: number, h: number) => `${fmtInt(w)} × ${fmtInt(h)} pixels`;

function fmtBytes(n: number) {
  if (n < 1000) return `${fmtInt(n)} bytes`;
  const unit: [string, number] = n < 1e6 ? ['KB', 1e3] : ['MB', 1e6];
  const v = n / unit[1];
  const digits = v < 10 ? 1 : 0;
  return `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(v)} ${unit[0]}`;
}

const plural = (n: number, one: string, many: string) => `${fmtInt(n)} ${n === 1 ? one : many}`;

function listText(words: string[]) {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

// Reads a number typed by a person: accepts "59,4" and "59.4", spaces, a Unicode minus
// and a unit after the number ("50 %", "2048 px"). A comma followed by groups of exactly
// three digits is a thousands separator ("2,048").
function parseNumber(text: unknown) {
  let t = String(text || '').trim()
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/\u2212/g, '-')
    .replace(/(%|[a-z]+)$/i, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return parseFloat(t);
}

function announce(text: string): void {
  const node = $('announcer');
  node.textContent = '';
  // A fresh text node after a tick makes screen readers read repeated messages too.
  setTimeout(() => { node.textContent = text; }, 60);
}

const canvasBlob: (canvas: HTMLCanvasElement, type: string, quality?: number) => Promise<Blob | null> = (canvas, type, quality) => new Promise((resolve) => {
  try { canvas.toBlob(resolve, type, quality); } catch { resolve(null); }
});

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

// ---------------------------------------------------------------------------------------
// Browser abilities, learned once

let webpSupport: Promise<boolean> | null = null;
function canEncodeWebp() {
  if (!webpSupport) {
    webpSupport = (async () => {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const blob = await canvasBlob(c, 'image/webp', 0.8);
      releaseCanvas(c);
      return !!blob && blob.type === 'image/webp';
    })();
  }
  return webpSupport;
}

// Whether createImageBitmap() turns a picture by its EXIF rotation, per format: true,
// false, or null when it cannot be tested here.
const orientationTests: Record<string, Promise<boolean | null>> = {};
function decodeAppliesRotation(format: Format) {
  if (!(format in orientationTests)) {
    orientationTests[format] = (async () => {
      try {
        const c = document.createElement('canvas');
        c.width = 2;
        c.height = 1;
        // A fresh canvas always has a 2D context; were it missing, the catch below answers null.
        const ctx = (c.getContext('2d') as CanvasRenderingContext2D);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 2, 1);
        const blob = await canvasBlob(c, MIME[format], 0.9);
        releaseCanvas(c);
        if (!blob || blob.type !== MIME[format]) return null;
        const tagged = insertExif(new Uint8Array(await blob.arrayBuffer()), format, ORIENT_TEST_TIFF);
        // The engine's bytes are never backed by a SharedArrayBuffer, which is all the cast rules out.
        const bmp = await createImageBitmap(new Blob([tagged as Uint8Array<ArrayBuffer>], { type: MIME[format] }));
        const turned = bmp.width === 1 && bmp.height === 2;
        bmp.close();
        return turned;
      } catch {
        return null;
      }
    })();
  }
  return orientationTests[format];
}

// ---------------------------------------------------------------------------------------
// State

/** One step back for Undo: the items and the selection as they were. */
type HideUndo = { items: HideItem[]; selected: number };
function newHideState() {
  return {
    tool: 'crop' as 'crop' | 'hide',
    kind: 'rect' as HideKind,
    colour: '#000000',
    emoji: '🙂',
    size: HIDE_SIZE.start,    // per cent of the shorter side, for a shape or an emoji
    brush: HIDE_BRUSH.start,  // per cent of the shorter side
    items: [] as HideItem[],
    selected: -1,             // an index into items, or -1
    undo: [] as HideUndo[],
    draft: null as HideItem | null,  // what the pointer is drawing now, shown but not yet an item
  };
}

const state = {
  entries: [] as Entry[],  // one per loaded file, see loadFiles()
  rows: [] as Row[],        // the metadata list: items merged by id across files
  selected: new Set() as Set<string>,
  crop: { on: false, ratio: 'free', rect: null } as { on: boolean; ratio: string; rect: Rect | null },
  // "Edit the picture" is the tick box that turns every edit on or off (1.2.0); the crop and
  // the hidden parts it holds are kept while it is off, but not used.
  edit: { on: false },
  hide: newHideState(),
  results: [] as Result[],
  urls: [] as string[],
  busy: false,
  loadToken: 0,
  choiceVersion: 0,
};

const single = () => state.entries.length === 1;
const current = () => (single() ? state.entries[0] : null);
const goLabel = () => (state.entries.length > 1 ? 'Prepare pictures' : 'Prepare picture');

// ---------------------------------------------------------------------------------------
// Loading files

// camera: the file is a photo from the app's own camera (1.1.0). If the page's read-back
// confirms it holds no metadata, it becomes the result straight away (showCameraResult);
// otherwise it goes through the normal steps like any other picture.
async function loadFiles(fileList: Iterable<File>, { camera = false }: { camera?: boolean } = {}): Promise<void> {
  const files = [...fileList].filter((f) => f && typeof f.arrayBuffer === 'function');
  if (!files.length) return;
  resetAll();
  const token = ++state.loadToken;
  const errors: string[] = [];
  const entries: Entry[] = [];
  announce(files.length === 1 ? 'Reading the picture.' : `Reading ${files.length} pictures.`);

  for (const file of files) {
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      errors.push(`"${file.name}" could not be opened.`);
      continue;
    }
    if (token !== state.loadToken) return;
    const format = detectFormat(bytes);
    if (!format) {
      errors.push(`"${file.name}" is not a JPEG, PNG, WebP or HEIC picture, so it cannot be cleaned here.`);
      continue;
    }
    let info;
    try {
      info = await inspect(bytes);
    } catch {
      errors.push(`"${file.name}" could not be read. It may be damaged or only partly saved.`);
      continue;
    }
    if (token !== state.loadToken) return;
    entries.push({ file, bytes, format, info, bitmap: null, decodable: false, turned: true, w: 0, h: 0 });
  }

  showPickErrors(errors);
  if (!entries.length) {
    announce(errors.length ? 'No picture could be read.' : '');
    return;
  }

  const keepBitmap = entries.length === 1;
  for (const entry of entries) {
    await prepareEntry(entry, keepBitmap);
    if (token !== state.loadToken) {
      if (entry.bitmap) entry.bitmap.close();
      return;
    }
  }

  state.entries = entries;
  state.rows = mergeRows(entries);
  state.selected = defaultIds();
  resetEditState();
  renderWorkspace();
  if (camera && files.length === 1 && !errors.length && cameraClean(entries[0])) {
    showCameraResult(entries[0]);
    return;
  }
  // On a phone the workspace starts below the picker; bring it into view.
  if (matchMedia('(max-width: 879px)').matches) $('workspace').scrollIntoView({ behavior: 'instant', block: 'start' });

  const ticked = state.selected.size;
  const found = state.rows.length;
  const what = entries.length === 1 ? 'Picture loaded.' : `${entries.length} pictures loaded.`;
  const tickedText = ticked
    ? `${fmtInt(ticked)} of them ${ticked === 1 ? 'is' : 'are'} red and ticked for removal.`
    : state.rows.some((row) => row.tier === 'red')
      // In a batch, the only red rows can be merged rows of a kept HDR gain map, which
      // defaultIds() leaves unticked.
      ? 'Nothing is ticked: the red details belong to the HDR gain map, which is kept.'
      : 'None of them is red, so nothing is ticked.';
  announce(found
    ? `${what} ${plural(found, 'metadata detail', 'metadata details')} found. ${tickedText}`
    : `${what} No metadata found.`);
}

// Fail closed: a photo from the app's camera skips Prepare picture only when this page's
// own reading of its bytes finds a JPEG with no detail at all, no warning and nothing to
// put in standard form. The app checked it twice already; this is the third check, and
// the one the page can see for itself.
function cameraClean(entry: Entry) {
  const info = entry.info;
  return entry.format === 'jpeg' && info.format === 'jpeg' && info.items.length === 0 && info.warnings.length === 0 && !info.normalise;
}

// The photo itself is the new file: run() would refuse to copy a file with nothing to
// change, so the result is built here from the photo's own bytes, as a lossless result
// with the read-back the page just made. Crop, resize and format below still work; any
// change clears this result, as for any other, and Prepare picture then makes a re-saved
// file without the camera line.
function showCameraResult(entry: Entry): void {
  state.results = [{
    entry, index: 0, bytes: entry.bytes, format: 'jpeg', width: entry.w, height: entry.h, quality: null, lossless: true,
    readback: entry.info, word: privacyWord([]), notes: [], warnings: [], camera: true,
  }];
  renderResults();
  refreshDerived();
  announce(CAMERA_DONE);
  const section = $('results');
  section.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

// Decodes the picture (when the browser can) to learn its size the right way up, and
// whether createImageBitmap already applied the rotation setting.
async function prepareEntry(entry: Entry, keepBitmap: boolean): Promise<void> {
  const { info } = entry;
  const o = info.orientation || 1;
  const sideways = o >= 5;
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(entry.file);
  } catch {
    bitmap = null;
  }
  if (!bitmap) {
    entry.decodable = false;
    entry.w = sideways ? info.height : info.width;
    entry.h = sideways ? info.width : info.height;
    return;
  }
  entry.decodable = true;
  if (o === 1 || entry.format === 'heic') {
    entry.turned = true;
  } else {
    let turned = await decodeAppliesRotation(entry.format);
    const square = info.width === info.height;
    if (sideways && !square && info.width && info.height) {
      // The picture itself settles it when it is not square.
      turned = bitmap.width === info.height && bitmap.height === info.width;
    } else if (turned === null) {
      turned = false;
    }
    entry.turned = turned;
  }
  entry.w = entry.turned || !sideways ? bitmap.width : bitmap.height;
  entry.h = entry.turned || !sideways ? bitmap.height : bitmap.width;
  if (keepBitmap) {
    entry.bitmap = bitmap;
  } else {
    entry.thumb = drawThumb(entry, bitmap);
    bitmap.close();
  }
}

async function getBitmap(entry: Entry) {
  if (entry.bitmap) return { bitmap: entry.bitmap, owned: false };
  const bitmap = await createImageBitmap(entry.file);
  return { bitmap, owned: true };
}

// The matrix that maps the decoded picture onto the right-way-up picture, for each EXIF
// rotation value. w and h are the decoded picture's size.
function orientMatrix(o: number, w: number, h: number): [number, number, number, number, number, number] {
  switch (o) {
    case 2: return [-1, 0, 0, 1, w, 0];
    case 3: return [-1, 0, 0, -1, w, h];
    case 4: return [1, 0, 0, -1, 0, h];
    case 5: return [0, 1, 1, 0, 0, 0];
    case 6: return [0, 1, -1, 0, h, 0];
    case 7: return [0, -1, -1, 0, h, w];
    case 8: return [0, -1, 1, 0, 0, w];
    default: return [1, 0, 0, 1, 0, 0];
  }
}

// Draws the part `region` (in right-way-up picture pixels) of the picture into a target
// of tw x th pixels.
function drawRegion(ctx: CanvasRenderingContext2D, entry: Entry, bitmap: ImageBitmap, region: Rect, tw: number, th: number): void {
  const sx = tw / region.w;
  const sy = th / region.h;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(sx, 0, 0, sy, -region.x * sx, -region.y * sy);
  const o = entry.info.orientation || 1;
  if (!entry.turned && o !== 1) ctx.transform(...orientMatrix(o, bitmap.width, bitmap.height));
  ctx.drawImage(bitmap, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function fullRegion(entry: Entry): Rect {
  return { x: 0, y: 0, w: entry.w, h: entry.h };
}

function fitSize(w: number, h: number, longEdge: number) {
  const s = Math.min(1, longEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

function drawThumb(entry: Entry, bitmap: ImageBitmap) {
  const size = fitSize(entry.w, entry.h, THUMB_EDGE * 2);
  const canvas = h('canvas', { class: 'ms-thumb', width: size.w, height: size.h, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  if (ctx) drawRegion(ctx, entry, bitmap, fullRegion(entry), size.w, size.h);
  return canvas;
}

// Merges the items of every loaded file by id, so one tick applies to all files.
function mergeRows(entries: Entry[]): Row[] {
  const rows: Map<string, Row> = new Map();
  for (const entry of entries) {
    for (const item of entry.info.items) {
      let row = rows.get(item.id);
      if (!row) {
        row = { id: item.id, group: item.group, tier: item.tier, label: item.label, value: item.value, source: item.source, note: item.note, count: 0, values: new Set() };
        rows.set(item.id, row);
      }
      row.count += 1;
      row.values.add(item.value);
      if (TIER_RANK[item.tier] < TIER_RANK[row.tier]) row.tier = item.tier;
    }
  }
  return [...rows.values()];
}

// The details ticked for removal to start with: every red one, except the HDR gain map and
// its description when a file holds an amber gain map. That holds whatever tier the merged
// rows have: in a batch, another file's second picture that is not plausibly
// a gain map makes its description red, but that description still goes with its own red
// picture, while ticking the row would leave the real gain map without one. Red details in
// or around a gain map stay ticked.
function defaultIds() {
  const hdr = hdrKept();
  return new Set(state.rows.filter((row) => DEFAULT_TIERS.has(row.tier)
    && !(hdr && GAIN_MAP_OWN.has(row.id))).map((row) => row.id));
}

// Whether the files hold an amber HDR gain map (JPEG or HEIC), which starts unticked.
function hdrKept() {
  return state.rows.some((row) => GAIN_MAP_IDS.has(row.id) && row.tier === 'amber');
}

// ---------------------------------------------------------------------------------------
// Rendering the workspace

function showPickErrors(errors: string[]): void {
  const box = $('pick-errors');
  box.replaceChildren();
  if (!errors.length) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  if (errors.length === 1) box.append(h('p', { text: errors[0] }));
  else box.append(h('ul', { class: 'ms-plain-list' }, errors.map((e) => h('li', { text: e }))));
}

function renderWorkspace() {
  const entries = state.entries;
  $('workspace').hidden = false;
  $('pick-card').classList.add('is-loaded');
  $('choose-btn').textContent = 'Choose other pictures';
  $('preview-title').textContent = single() ? 'Your picture' : `Your pictures (${entries.length})`;
  $('results-title').textContent = single() ? 'Your new file' : 'Your new files';
  $('go-btn').textContent = goLabel();
  $('go-stale').textContent = single()
    ? `Your choices have changed, so the new file was cleared. Press ${goLabel()} to make it again.`
    : `Your choices have changed, so the new files were cleared. Press ${goLabel()} to make them again.`;
  renderPreview();
  renderMetadata();
  renderEditAvailability();
  updateFormatOptions();
  refreshDerived();
}

// The engine says so when a file stops early or has broken parts.
function looksDamaged(entry: Entry) {
  return entry.info.warnings.some((w) => /cut short|damaged|ends without/i.test(w)) || entry.info.items.some((it) => /:damaged$/.test(it.id));
}

function fileFacts(entry: Entry) {
  return `${FORMAT_NAME[entry.format]}, ${fmtDims(entry.w, entry.h)}, ${fmtBytes(entry.bytes.length)}`;
}

function renderPreview() {
  const stage = $('stage');
  const missing = $('preview-missing');
  const list = $('file-list');
  const entry = current();
  // A new picture starts with no edit ticked (loadFiles has reset the state).
  $('edit-toggle').checked = false;
  $('crop-toggle').checked = false;

  if (entry) {
    $('file-summary').textContent = fileFacts(entry);
    list.hidden = true;
    list.replaceChildren();
    if (entry.bitmap) {
      stage.hidden = false;
      missing.hidden = true;
      const canvas = $('preview-canvas');
      const size = fitSize(entry.w, entry.h, PREVIEW_LONG_EDGE);
      canvas.width = size.w;
      canvas.height = size.h;
      // The preview canvas is only ever used for 2D drawing, so its context always exists.
      const ctx = (canvas.getContext('2d') as CanvasRenderingContext2D);
      ctx.clearRect(0, 0, size.w, size.h);
      drawRegion(ctx, entry, entry.bitmap, fullRegion(entry), size.w, size.h);
      canvas.classList.toggle('is-pixelated', size.w < 400 && size.h < 400);
      // The hidden parts are drawn over it at the same resolution (see redrawHide).
      $('hide-canvas').width = size.w;
      $('hide-canvas').height = size.h;
      layoutStage();
    } else {
      stage.hidden = true;
      missing.hidden = false;
      missing.textContent = entry.format === 'heic' ? HEIC_NO_PREVIEW : looksDamaged(entry) ? DAMAGED_NO_PREVIEW : OTHER_NO_PREVIEW;
    }
    // index.html wraps the Edit the picture tick box in its label.
    ($('edit-toggle').closest('label') as HTMLLabelElement).hidden = !entry.bitmap;
    $('edit-multi').hidden = true;
    syncEditUi();
    refreshHideUi();
    return;
  }

  stage.hidden = true;
  const total = state.entries.reduce((n, e) => n + e.bytes.length, 0);
  $('file-summary').textContent = `${state.entries.length} pictures, ${fmtBytes(total)} in all.`;
  const undecodable = state.entries.filter((e) => !e.decodable);
  missing.hidden = !undecodable.length;
  missing.textContent = undecodable.length
    ? `${plural(undecodable.length, 'picture cannot', 'pictures cannot')} be opened by this browser, so only their metadata can be removed. Editing, resizing and changing format do not work for ${undecodable.length === 1 ? 'it' : 'them'}.`
    : '';
  list.hidden = false;
  list.replaceChildren(...state.entries.map((e, i) => {
    const reds = e.info.items.filter((it) => it.tier === 'red').length;
    const thumb = e.thumb || h('span', { class: 'ms-thumb ms-thumb-none', 'aria-hidden': 'true', text: FORMAT_NAME[e.format] });
    return h('li', { class: 'ms-file' },
      thumb,
      h('div', { class: 'ms-file-text' },
        h('p', { class: 'ms-file-name' }, h('span', { class: 'ms-file-number', text: `Picture ${i + 1}: ` }), e.file.name),
        h('p', { class: 'ms-file-meta', text: `${fileFacts(e)}. ${e.info.items.length ? `${plural(e.info.items.length, 'detail', 'details')}, ${fmtInt(reds)} red.` : 'No metadata.'}` })));
  }));
  ($('edit-toggle').closest('label') as HTMLLabelElement).hidden = true;
  $('edit-multi').hidden = false;
  syncEditUi();
}

// Sizes the preview to the space available, keeping its shape. The crop frame is placed
// in percentages, so it follows without being recalculated.
function layoutStage() {
  const entry = current();
  const stage = $('stage');
  if (!entry || !entry.bitmap || stage.hidden) return;
  const avail = $('preview-wrap').clientWidth || 300;
  const maxH = Math.max(220, Math.round(window.innerHeight * 0.62));
  const s = Math.min(avail / entry.w, maxH / entry.h);
  const w = Math.max(1, Math.floor(entry.w * s));
  const ht = Math.max(1, Math.floor(entry.h * s));
  stage.style.width = `${w}px`;
  stage.style.height = `${ht}px`;
}

function tierBadge(tier: Tier) {
  return h('span', { class: 'tier-badge', dataset: { tier }, text: TIER_WORD[tier] });
}

// The read-only list of what remains in a new file, one block per group (Where, Who and
// so on), most sensitive first within a group.
function renderGroups(items: Item[], { idPrefix }: { idPrefix: string }) {
  const frag = document.createDocumentFragment();
  for (const group of GROUPS) {
    const inGroup = items
      .filter((it) => it.group === group.id)
      .map((it, n) => ({ it, n }))
      .sort((a, b) => (TIER_RANK[a.it.tier] - TIER_RANK[b.it.tier]) || (a.n - b.n))
      .map((x) => x.it);
    if (!inGroup.length) continue;
    const titleId = `${idPrefix}-g-${group.id}`;
    const block = h('section', { class: 'ms-group', 'aria-labelledby': titleId },
      h('h4', { class: 'ms-group-title', id: titleId, text: group.label }),
      h('p', { class: 'ms-group-desc', text: group.description }),
      h('ul', { class: 'ms-items' }, inGroup.map((it, n) => renderItem(it, { pick: false, id: `${idPrefix}-${group.id}-${n}` }))));
    frag.append(block);
  }
  return frag;
}

// The selection list, one section per tier (red, amber, green), each holding only the
// details this file has. A section has a tick box that ticks or unticks every detail of its
// tier, the tier's meaning, a count, and an arrow that shows or hides the details. Every
// section starts closed; the tick boxes say what goes. Details go by their own tier, so a
// red Content Credentials detail sits with the other red details. Within a section the
// details follow the group order (Where, Who, When, Device, Hidden extras, Technical),
// then the order the engine found them in, and each names its group.
function renderTiers(items: Row[]) {
  const frag = document.createDocumentFragment();
  for (const tier of TIER_ORDER) {
    const inTier = items
      .map((it, n) => ({ it, n }))
      .filter((x) => x.it.tier === tier)
      .sort((a, b) => ((GROUP_RANK[a.it.group] ?? 99) - (GROUP_RANK[b.it.group] ?? 99)) || (a.n - b.n))
      .map((x) => x.it);
    if (!inTier.length) continue;
    // The group word is shown only when a section mixes groups; a tag that is the same on
    // every item (all green items are Technical) tells the reader nothing.
    const mixed = new Set(inTier.map((it) => it.group)).size > 1;
    const base = `m-tier-${tier}`;
    const open = false;
    const all = h('input', {
      type: 'checkbox', class: 'ms-tier-check', id: `${base}-all`,
      'aria-labelledby': `${base}-name ${base}-every`,
      'aria-describedby': `${base}-desc ${base}-count`,
      dataset: { tier },
    });
    const toggle = h('button', {
      type: 'button', class: 'ms-tier-toggle', id: `${base}-toggle`,
      'aria-expanded': String(open), 'aria-controls': `${base}-list`,
      dataset: { tier },
    },
    h('span', { class: 'visually-hidden', text: `${TIER_WORD[tier]} details` }),
    chevron());
    const block = h('section', { class: 'ms-tier', id: base, role: 'group', dataset: { tier }, 'aria-labelledby': `${base}-name` },
      h('div', { class: 'ms-tier-head' },
        all,
        h('div', { class: 'ms-tier-text' },
          // Only the badge is the tick box's label: a click on the heading words must not
          // untick a whole colour by surprise.
          h('h3', { class: 'ms-tier-title', id: `${base}-title`, 'aria-labelledby': `${base}-name` },
            h('label', { for: `${base}-all`, class: 'ms-tier-label' }, tierBadge(tier)),
            ' ',
            h('span', { class: 'ms-tier-name', text: `${TIERS[tier].label}.` })),
          // The name screen readers hear for the heading, the section and its tick box, with
          // a pause after the colour: "Red: Remove before sharing." The heading is a flex
          // box, so a colon placed inside it would be read as "Red :". Hidden from reading
          // order because the heading already says it.
          h('span', { class: 'visually-hidden', id: `${base}-name`, 'aria-hidden': 'true', text: `${TIER_WORD[tier]}: ${TIERS[tier].label}.` }),
          h('span', { class: 'visually-hidden', id: `${base}-every`, text: `Every ${tier} detail.` }),
          h('p', { class: 'ms-tier-desc', id: `${base}-desc`, text: TIERS[tier].description }),
          h('p', { class: 'ms-tier-count', id: `${base}-count` })),
        toggle),
      h('ul', { class: 'ms-items ms-tier-items', id: `${base}-list`, hidden: !open },
        inTier.map((it, n) => renderItem(it, { pick: true, id: `m-${tier}-${n}`, showGroup: mixed }))));
    frag.append(block);
  }
  return frag;
}

// The arrow on a tier section: it points down when the section is closed and turns to
// point up when it is open (see .ms-tier-toggle in style.css).
function chevron() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ms-chevron');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M6 9l6 6 6-6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

function setTierOpen(tier: string | undefined, open: boolean): void {
  const toggle = $(`m-tier-${tier}-toggle`);
  const list = $(`m-tier-${tier}-list`);
  if (!toggle || !list) return;
  toggle.setAttribute('aria-expanded', String(open));
  list.hidden = !open;
}

function itemValue(it: ListItem) {
  if (!it.values || state.entries.length < 2) return it.value;
  const where = it.count === state.entries.length ? 'in every picture' : `in ${fmtInt(it.count)} of ${fmtInt(state.entries.length)} pictures`;
  return it.values.size > 1 ? `Differs between pictures, ${where}` : `${it.value} (${where})`;
}

// One item: its name with the tier and source beside it, then its value and note. The
// tier is always a word next to the colour. For a checkbox, the name is the label and the
// value, note and tier are its description, read in that order.
function renderItem(it: ListItem, { pick, id, showGroup = false }: { pick: boolean; id: string; showGroup?: boolean }) {
  // An item whose value cannot be read is still in the file and can still be removed.
  const value = itemValue(it) || 'Present, but its value cannot be read.';
  const valueEl = value ? h('span', { class: 'ms-item-value', id: `${id}-v`, text: value }) : null;
  const noteEl = it.note ? h('span', { class: 'ms-item-note', id: `${id}-n`, text: it.note }) : null;
  const meta = h('span', { class: 'ms-item-meta', id: `${id}-m` },
    // The spaces keep the words apart when read aloud; a flex row does not draw them.
    showGroup ? h('span', { class: 'ms-group-word', text: GROUP_LABEL[it.group] || it.group }) : null,
    showGroup ? ' ' : null,
    tierBadge(it.tier),
    ' ',
    h('span', { class: 'ms-source', text: it.source }),
    h('span', { class: 'visually-hidden', text: `, ${TIERS[it.tier].label}.` }));
  const top = h('span', { class: 'ms-item-top' },
    pick ? h('span', { class: 'visually-hidden', id: `${id}-r`, text: 'Remove' }) : null,
    h('span', { class: 'ms-item-label', id: `${id}-l`, text: it.label }),
    meta);
  const body = h('span', { class: 'ms-item-body' }, top, valueEl, noteEl);
  if (!pick) return h('li', { class: 'ms-item ms-item-static', dataset: { tier: it.tier, id: it.id } }, body);
  const box = h('input', {
    type: 'checkbox', class: 'ms-check', id: `${id}-c`,
    'aria-labelledby': `${id}-r ${id}-l`,
    'aria-describedby': [valueEl && `${id}-v`, noteEl && `${id}-n`, `${id}-m`].filter(Boolean).join(' '),
    dataset: { id: it.id },
  });
  box.checked = state.selected.has(it.id);
  return h('li', { class: 'ms-item-li' },
    h('label', { class: `ms-item${box.checked ? ' is-ticked' : ''}`, for: `${id}-c`, dataset: { tier: it.tier } }, box, body));
}

function renderMetadata() {
  const groups = $('meta-groups');
  const empty = $('meta-empty');
  const hasItems = state.rows.length > 0;
  groups.replaceChildren(renderTiers(state.rows));
  empty.hidden = hasItems;
  empty.textContent = single()
    ? 'This file has no metadata. There is nothing hidden to remove.'
    : 'These files have no metadata. There is nothing hidden to remove.';
  $('meta-intro').hidden = !hasItems;
  $('select-count').hidden = !hasItems;

  const warnings: string[] = [];
  state.entries.forEach((e, i) => {
    for (const w of e.info.warnings) warnings.push(single() ? w : `Picture ${i + 1}: ${w}`);
  });
  const list = $('meta-warnings');
  list.hidden = !warnings.length;
  list.replaceChildren(...warnings.map((w) => h('li', { class: 'ms-note', dataset: { tier: 'amber' }, text: w })));
  syncSelectionUi();
}

function syncSelectionUi() {
  for (const box of (document.querySelectorAll('#meta-groups .ms-check') as NodeListOf<HTMLInputElement>)) {
    box.checked = state.selected.has(box.dataset.id as string);
    // renderItem puts every tick box inside its .ms-item label.
    (box.closest('.ms-item') as HTMLLabelElement).classList.toggle('is-ticked', box.checked);
  }
  // Each tier's own tick box: ticked when every detail of the tier is, half-ticked when some are.
  for (const all of (document.querySelectorAll('#meta-groups .ms-tier-check') as NodeListOf<HTMLInputElement>)) {
    const tier = all.dataset.tier;
    const rows = state.rows.filter((r) => r.tier === tier);
    const n = rows.filter((r) => state.selected.has(r.id)).length;
    all.checked = rows.length > 0 && n === rows.length;
    all.indeterminate = n > 0 && n < rows.length;
    const count = $(`m-tier-${tier}-count`);
    if (count) count.textContent = `${plural(rows.length, 'detail', 'details')}, ${fmtInt(n)} ticked`;
  }
  const total = state.rows.length;
  const ticked = state.rows.filter((r) => state.selected.has(r.id)).length;
  $('select-count').textContent = `${fmtInt(ticked)} of ${plural(total, 'detail', 'details')} ticked for removal.`;
}

// Size and format need the picture itself. When the browser cannot open any of the
// pictures, the controls are hidden and disabled, and the reason is shown instead.
function renderEditAvailability() {
  const decodable = state.entries.some((e) => e.decodable);
  const note = $('edit-unavailable');
  const controls = [...(document.querySelectorAll('#resize-set input, #resize-set select, #format-select, #background-input') as NodeListOf<HTMLInputElement | HTMLSelectElement>)];
  for (const c of controls) c.disabled = !decodable;
  $('resize-set').hidden = !decodable;
  $('format-field').hidden = !decodable;
  if (!decodable) {
    note.hidden = false;
    const heic = state.entries.every((e) => e.format === 'heic');
    // The preview card already shows the full sentence, so this card says only what it
    // means here, and in the singular when there is one picture.
    if (heic && single()) note.textContent = 'This browser cannot open HEIC pictures, so the size and format cannot be changed here. Removing metadata still works.';
    else if (single()) note.textContent = 'This browser cannot open this picture, so it can only have its metadata removed. Editing, resizing and changing format do not work here.';
    else note.textContent = 'This browser cannot open these pictures, so they can only have their metadata removed. Editing, resizing and changing format do not work here.';
    // The size choices are fixed in index.html, so this one is always found.
    (document.querySelector('input[name="resize"][value="none"]') as HTMLInputElement).checked = true;
    $('format-select').value = 'same';
  } else {
    note.hidden = true;
  }
}

async function updateFormatOptions() {
  const select = $('format-select');
  const webp = await canEncodeWebp();
  const option = select.querySelector('option[value="webp"]');
  // Hidden options are not hidden on every phone, so an unusable one is removed.
  if (!webp && option) {
    if (select.value === 'webp') select.value = 'same';
    option.remove();
  }
  // index.html holds this option, and only the WebP one is ever removed.
  const same = (select.querySelector('option[value="same"]') as HTMLOptionElement);
  const entry = current();
  same.textContent = entry ? `Same as the original (${FORMAT_NAME[entry.format]})` : 'Same as each original';
}

// ---------------------------------------------------------------------------------------
// Reading the options

function readOptions(): Options {
  const mode = (document.querySelector('input[name="resize"]:checked') as HTMLInputElement | null)?.value || 'none';
  const resize: Options['resize'] = { mode };
  let error: string | null = null;
  let field: Options['field'] = null;
  if (mode === 'percent') {
    const v = parseNumber($('resize-percent').value);
    if (!(v >= 1 && v <= 100)) { error = 'Enter a percentage from 1 to 100.'; field = 'resize-percent'; }
    resize.value = v;
  } else if (mode === 'edge') {
    const v = Math.round(parseNumber($('resize-edge').value));
    if (!(v >= MIN_EDGE)) { error = `Enter a number of pixels, ${MIN_EDGE} or more.`; field = 'resize-edge'; }
    resize.value = v;
  } else if (mode === 'size') {
    // A unit typed in the box wins over the list beside it: "500 KB" means 500 KB.
    const text = $('resize-size').value;
    const typed = /kb\s*$/i.test(text) ? 1000 : /mb\s*$/i.test(text) ? 1000000 : 0;
    const v = parseNumber(text);
    const bytes = Math.round(v * (typed || Number($('resize-unit').value)));
    if (!(bytes >= 5000)) { error = 'Enter a file size of at least 5 KB.'; field = 'resize-size'; }
    resize.bytes = bytes;
  }
  // The list offers only 'same' and formats the engine knows (index.html).
  const format = ($('format-select').value as Options['format']);
  const background = $('background-input').value || '#ffffff';
  const editing = single() && state.edit.on;
  const cropOn = editing && state.crop.on && !!state.crop.rect;
  // A copy of the choices, so a click while the files are being made cannot change
  // the work half way through.
  return {
    resize, format, background, cropOn, error, field,
    selected: new Set(state.selected),
    cropRect: cropOn ? { ...(state.crop.rect as Rect) } : null,
    hide: editing ? cloneItems(state.hide.items) : [],
  };
}

function cropRegion(entry: Entry, opts: Options): Rect | null {
  if (!opts.cropOn || !opts.cropRect || entry !== current()) return null;
  const r = opts.cropRect;
  const x = Math.max(0, Math.min(entry.w - 1, Math.round(r.x)));
  const y = Math.max(0, Math.min(entry.h - 1, Math.round(r.y)));
  const w = Math.max(1, Math.min(entry.w - x, Math.round(r.w)));
  const ht = Math.max(1, Math.min(entry.h - y, Math.round(r.h)));
  if (x === 0 && y === 0 && w === entry.w && ht === entry.h) return null;
  return { x, y, w, h: ht };
}

// What will happen to one file with the current choices. Used both to explain the choice
// before the button is pressed and to do the work after.
function planEntry(entry: Entry, opts: Options, webpOk: boolean): Plan {
  const info = entry.info;
  const remove = new Set(info.items.filter((it) => opts.selected.has(it.id)).map((it) => it.id));
  const rotationIds = info.items.filter((it) => ROTATION_ID.test(it.id)).map((it) => it.id);
  const warnings: string[] = [];
  const notes: string[] = [];
  let bake = (info.orientation || 1) !== 1 && rotationIds.some((id) => remove.has(id));
  const crop = cropRegion(entry, opts);
  const region = crop || fullRegion(entry);
  // Hidden parts that lie wholly outside the crop change nothing, and the page says so.
  const hideAll = entry === current() ? opts.hide : [];
  const hide = hideAll.filter((it) => hideItemTouches(it, region));
  const hideOutside = hideAll.length - hide.length;
  let scale = 1;
  if (opts.resize.mode === 'percent' && opts.resize.value) scale = Math.min(1, opts.resize.value / 100);
  else if (opts.resize.mode === 'edge' && opts.resize.value) scale = Math.min(1, opts.resize.value / Math.max(region.w, region.h));
  const outW = Math.max(1, Math.round(region.w * scale));
  const outH = Math.max(1, Math.round(region.h * scale));
  const resized = outW < region.w || outH < region.h;
  const wanted = opts.format === 'same' ? entry.format : opts.format;
  const convert = wanted !== entry.format;
  const sizeLimit = opts.resize.mode === 'size' ? opts.resize.bytes : null;

  if (!entry.decodable) {
    if (bake) {
      for (const id of rotationIds) remove.delete(id);
      bake = false;
      warnings.push('This browser cannot open the picture, so its rotation setting was kept to keep it the right way up.');
    }
    if (crop || resized || convert || sizeLimit || hideAll.length) {
      warnings.push('This browser cannot open the picture, so it was not edited, resized or converted. Only the metadata was removed.');
    }
    return { remove, region, bake: false, crop: null, resized: false, convert: false, resave: false, sizeLimit: null, scale: 1, outW: region.w, outH: region.h, enc: entry.format, warnings, notes, decodable: false, hide: [], hideOutside: 0 };
  }

  let enc = wanted;
  if (enc === 'heic') {
    enc = 'jpeg';
    notes.push('HEIC cannot be saved by a browser, so the re-saved picture is a JPEG.');
  }
  if (enc === 'webp' && !webpOk) {
    enc = 'png';
    notes.push('This browser cannot save WebP, so the re-saved picture is a PNG.');
  }
  const resave = bake || !!crop || resized || convert || hide.length > 0;
  return { remove, region, bake, crop, resized, convert, resave, sizeLimit, scale, outW, outH, enc, warnings, notes, decodable: true, hide, hideOutside };
}

// Whether the new file would be the original again: nothing ticked that it holds, and
// nothing that re-saves it. A size limit the file already meets changes nothing either.
// XMP that is not yet in the engine's standard form is always written again (normalise),
// so such a file changes even with nothing ticked.
function changesNothing(entry: Entry, plan: Plan) {
  if (plan.remove.size || plan.resave || (entry.info && entry.info.normalise)) return false;
  return !plan.sizeLimit || entry.bytes.length <= plan.sizeLimit;
}

const nothingToDo = (plans: Plan[]) => plans.every((p, i) => changesNothing(state.entries[i], p));

// What the page says, instead of making an identical copy, when the button is pressed
// and no file would change. It names only the choices this page can actually offer.
function nothingMessage(plans: Plan[]) {
  // A photo from the app's camera is its own new file already (showCameraResult).
  if (state.results[0]?.camera) return CAMERA_IDLE;
  const many = state.entries.length > 1;
  const hasItems = state.rows.length > 0;
  const editable = plans.some((p) => p.decodable);
  const fits = plans.some((p) => p.sizeLimit);
  if (!hasItems && !editable) {
    return many
      ? 'Nothing to change: these files have no metadata, and this browser cannot edit, resize or convert them.'
      : 'Nothing to change: this file has no metadata, and this browser cannot edit, resize or convert it.';
  }
  const facts = [];
  if (!hasItems) facts.push(many ? 'these files have no metadata' : 'this file has no metadata');
  if (fits) facts.push(many ? 'the pictures are already under the size limit' : 'the picture is already under the size limit');
  const choose = fits
    ? (many ? 'choose a smaller size or another format' : 'edit the picture, or choose a smaller size or another format')
    : (many ? 'choose a size or format' : 'edit the picture, or choose a size or format');
  const asks = [hasItems ? 'tick something to remove' : null, editable ? choose : null].filter(Boolean).join(', or ');
  if (!facts.length) return `Nothing to change yet: ${asks}.`;
  return `Nothing to change yet: ${listText(facts)}. ${asks[0].toUpperCase()}${asks.slice(1)}.`;
}

// ---------------------------------------------------------------------------------------
// Explaining the current choice

let webpKnown = true;

function refreshDerived() {
  if (!state.entries.length) return;
  const opts = readOptions();
  const err = $('resize-error');
  err.hidden = !opts.error;
  err.textContent = opts.error || '';
  const plans = state.entries.map((e) => planEntry(e, opts, webpKnown));

  // Edit notes
  const notes = [];
  const fromAlpha = state.entries.some((e) => e.decodable && (e.format === 'png' || e.format === 'webp'));
  $('background-field').hidden = !(fromAlpha && opts.format === 'jpeg');
  if (fromAlpha && opts.format === 'jpeg') notes.push('JPEG has no see-through areas, so they are filled with the colour you choose. White is the default.');
  if (opts.format === 'png' && state.entries.some((e) => e.format === 'jpeg')) notes.push('PNG makes a photo much larger and does not improve its quality.');
  if (opts.resize.mode === 'size' && plans.some((p) => p.decodable && p.enc === 'png')) notes.push('PNG is lossless, so the only way to make the file smaller is to make the picture smaller. Choose JPEG for a much smaller file.');
  if (state.entries.some((e) => e.format === 'heic' && e.decodable) && (opts.format === 'same' || opts.format === 'heic')) notes.push('If the picture is re-saved, it becomes a JPEG: browsers cannot save HEIC.');
  const editNotes = $('edit-notes');
  editNotes.hidden = !notes.length;
  editNotes.replaceChildren(...notes.map((n) => h('li', { class: 'ms-note', text: n })));

  // Mode line
  const line = $('mode-line');
  const reasons = $('mode-reasons');
  const box = $('mode-box');
  const items = [];
  const anyResave = plans.some((p) => p.resave);
  if (plans.some((p) => p.bake)) items.push('The rotation setting is being removed, so the picture is turned the right way up in its pixels and re-saved. Without this it would appear on its side.');
  if (plans.some((p) => p.crop)) {
    const p = (plans.find((x) => x.crop) as Plan & { crop: Rect });
    items.push(`Cropped to ${fmtDims(p.crop.w, p.crop.h)}.`);
  }
  if (plans.some((p) => p.hide.length)) {
    const n = plans[0].hide.length;
    items.push(`Hidden: ${plural(n, 'part is', 'parts are')} painted over in the picture itself.`);
  }
  if (plans.some((p) => p.hideOutside)) {
    const n = plans[0].hideOutside;
    items.push(`${plural(n, 'hidden part is', 'hidden parts are')} outside the crop, so ${n === 1 ? 'it changes' : 'they change'} nothing.`);
  }
  if (plans.some((p) => p.resized)) {
    if (single()) items.push(`Resized to ${fmtDims(plans[0].outW, plans[0].outH)}.`);
    // Only a percentage or a longest side with a value resizes a batch (planEntry).
    else items.push(opts.resize.mode === 'percent' ? `Resized to ${fmtInt(opts.resize.value as number)} per cent.` : `Resized so the longest side is at most ${fmtInt(opts.resize.value as number)} pixels.`);
  }
  if (plans.some((p) => p.convert)) items.push(`Saved as ${FORMAT_NAME[opts.format] || 'a new format'}.`);
  const keptOther = anyResave && state.entries.some((e, i) => plans[i].resave && e.info.items.some((it) => !plans[i].remove.has(it.id) && !it.id.startsWith('exif:') && it.tier !== 'green'));
  if (anyResave) items.push(keptOther
    ? 'Only the EXIF details you keep are written back. Other kept details, such as XMP, IPTC and PNG text, are left out, and colours are converted to sRGB, the standard web colour space.'
    : 'Only the EXIF details you keep are written back, and colours are converted to sRGB, the standard web colour space.');
  for (const p of plans) for (const w of p.warnings) if (!items.includes(w)) items.push(w);

  if (anyResave) {
    line.textContent = RESAVE_LINE;
    box.dataset.tier = 'amber';
  } else if (opts.resize.mode === 'size' && plans.some((p) => p.decodable)) {
    line.textContent = 'Lossless if the file is already under the size limit. If it is not, the picture is re-saved at a smaller size, which is lossy.';
    box.dataset.tier = 'amber';
  } else {
    line.textContent = 'Lossless: only the metadata is touched. The picture itself is not re-saved.';
    box.dataset.tier = 'green';
  }
  // With nothing to change no file is made, so neither lossless nor re-saved applies.
  const idle = nothingToDo(plans);
  if (idle) {
    line.textContent = state.results[0]?.camera
      ? CAMERA_IDLE
      : single()
        ? 'With these choices the new file would be the same as the original.'
        : 'With these choices each new file would be the same as its original.';
    delete box.dataset.tier;
  }
  if (!plans.some((p) => p.remove.size) && state.rows.length && !idle) items.unshift('Nothing is ticked, so the new file keeps all its metadata.');
  reasons.hidden = !items.length;
  reasons.replaceChildren(...items.map((t) => h('li', { class: 'ms-note', text: t })));

  // Colour note: shown while the choices remove a colour profile or the HDR gain map from
  // any picture. Its text is only changed when it appears or goes, so it is announced once.
  const colourLoss = plans.some((p, i) => state.entries[i].info.items.some((it) => it.tier !== 'red' && COLOUR_LOSS_IDS.has(it.id) && p.remove.has(it.id)));
  setColourNote(colourLoss);

  // Expected name
  const base = cleanName($('name-input').value);
  if (single()) {
    const p = plans[0];
    const items = state.entries[0].info.items;
    // As the engine does: the HDR gain map and its XMP description go together (a gain map
    // without its description cannot be found), and take along what lives in it and the
    // index and ISO segment that point to it. Rebuilding the multi-picture index for its
    // image IDs or layout details also leaves out its unexplained data.
    const gainGone = items.some((it) => GAIN_MAP_IDS.has(it.id)) && [...GAIN_MAP_OWN].some((id) => p.remove.has(id));
    const mpfRebuilt = p.remove.has('jpeg:mpf:ids') || p.remove.has('jpeg:mpf:layout');
    const withGainMap = (id: string) => GAIN_MAP_OWN.has(id) || id.startsWith(`${GAIN_MAP_ID}:`) || id.startsWith(`${HEIC_GAIN_MAP_ID}:`) || id.startsWith('jpeg:mpf:') || id.startsWith('jpeg:isogain:');
    const gone = (id: string) => p.remove.has(id) || (gainGone && withGainMap(id)) || (id === 'jpeg:mpf:extra' && mpfRebuilt);
    const remaining = items.filter((it) => !gone(it.id));
    const ext = EXT[p.resave || p.sizeLimit ? p.enc : state.entries[0].format];
    $('name-preview').textContent = `Expected name: ${base}.${privacyWord(remaining)}.${ext}. The privacy word is confirmed by reading the new file back.`;
  } else {
    $('name-preview').textContent = `Expected names: ${base}-1, ${base}-2 and so on, each followed by its privacy word and file type.`;
  }
  // Once shown, the "nothing to change" message follows the choices: it goes as soon as
  // there is something to do.
  const nothing = $('go-nothing');
  if (!nothing.hidden) {
    if (idle && !opts.error) nothing.textContent = nothingMessage(plans);
    else nothing.hidden = true;
  }
  // The button stays usable with a typing mistake in a size field, and when nothing would
  // change: pressing it then explains why, which a disabled button cannot do.
  $('go-btn').disabled = state.busy;
}

function setColourNote(show: boolean): void {
  const note = $('colour-note');
  const text = show ? COLOUR_NOTE_TEXT : '';
  if (note.textContent !== text) note.textContent = text;
  note.hidden = !show;
}

// The name typed by the user, made safe for a file name. The tier and extension are
// always added by us, so a typed extension or tier word is dropped.
function cleanName(text: unknown) {
  let name = String(text || '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s-]+|[.\s]+$/g, '');
  name = name.replace(/\.(jpe?g|png|webp|heic|heif)$/i, '').replace(/\.(public|minimal|clean|custom)$/i, '');
  if (name.length > 80) name = name.slice(0, 80).trim();
  return name || 'image';
}

// ---------------------------------------------------------------------------------------
// Making the new files

class TooBig extends Error {
  declare w: number;
  declare h: number;
  declare fit: { w: number; h: number } | null;
  constructor(w: number, h: number, fit: { w: number; h: number } | null) {
    super('canvas too large');
    this.w = w;
    this.h = h;
    this.fit = fit;
  }
}

function canvasWorks(w: number, h: number) {
  const c = document.createElement('canvas');
  try {
    c.width = w;
    c.height = h;
    if (c.width !== w || c.height !== h) return false;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = '#000';
    ctx.fillRect(w - 1, h - 1, 1, 1);
    return ctx.getImageData(w - 1, h - 1, 1, 1).data[3] === 255;
  } catch {
    return false;
  } finally {
    releaseCanvas(c);
  }
}

// The nearest size, keeping the shape, that this browser can actually draw. Known limits
// first (desktop browsers, then iOS), so only a few test canvases are ever made.
function nearestWorkable(w: number, h: number) {
  const limits = [[32767, 268435456], [16384, 268435456], [16384, 16777216], [8192, 16777216], [4096, 4194304], [2048, 4194304]];
  for (const [side, area] of limits) {
    const s = Math.min(1, side / Math.max(w, h), Math.sqrt(area / (w * h))) * 0.999;
    const tw = Math.max(1, Math.floor(w * s));
    const th = Math.max(1, Math.floor(h * s));
    if (canvasWorks(tw, th)) return { w: tw, h: th };
  }
  return null;
}

function makeCanvas(w: number, h: number, readBack = false) {
  if (w * h > SAFE_CANVAS_AREA || w > 16384 || h > 16384) {
    if (!canvasWorks(w, h)) throw new TooBig(w, h, nearestWorkable(w, h));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  // A picture that hides parts is read back from this canvas (hideProbe), which the browser
  // draws faster when it is told so.
  const ctx = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: readBack }) || canvas.getContext('2d');
  if (!ctx || canvas.width !== w || canvas.height !== h) throw new TooBig(w, h, nearestWorkable(w, h));
  return { canvas, ctx };
}

// ---------------------------------------------------------------------------------------
// Hide parts: drawing, and the check after the save

// Draws hide items on a canvas. This one function draws the overlay on the preview and the
// hidden parts of the new file, so what the person sees is what is saved. sx and sy turn
// picture pixels into target pixels; region is the part of the picture the target shows
// (only its x and y matter here). A colour is always opaque and drawn over what is there.
function drawHideItems(ctx: CanvasRenderingContext2D, items: HideItem[], region: { x: number; y: number }, sx: number, sy: number): void {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  for (const item of items) {
    if (item.kind === 'emoji') {
      // The font size and the position are worked out in target pixels and drawn with the
      // identity matrix, so a large font is not scaled by the matrix.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `${Math.max(1, item.size * ((sx + sy) / 2))}px ${HIDE_EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // A colour emoji brings its own colours; this is for a font that has only an outline.
      ctx.fillStyle = '#000000';
      ctx.fillText(item.emoji, (item.cx - region.x) * sx, (item.cy - region.y) * sy);
      continue;
    }
    ctx.setTransform(sx, 0, 0, sy, -region.x * sx, -region.y * sy);
    const colour = cleanColour(item.colour) || '#000000';
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    if (item.kind === 'stroke') {
      if (item.points.length === 1) {
        // One point is a dot of the brush's width.
        ctx.beginPath();
        ctx.arc(item.points[0].x, item.points[0].y, item.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.points.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = item.width;
        ctx.beginPath();
        ctx.moveTo(item.points[0].x, item.points[0].y);
        for (const pt of item.points.slice(1)) ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }
    } else if (item.kind === 'rect') {
      ctx.fillRect(item.x, item.y, item.w, item.h);
    } else {
      ctx.beginPath();
      ctx.ellipse(item.x + item.w / 2, item.y + item.h / 2, Math.abs(item.w) / 2, Math.abs(item.h) / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// What the encoder keeps of each hidden area to check it in the new file. For each item it draws
// the item alone, in opaque white on a clear canvas the size of its box, with the same
// transform as in the picture; the pixels whose alpha is 255 are covered completely (the
// anti-aliased edge is left out). For a lossy format (JPEG, WebP) the covered pixels within a
// few pixels of the item's edge are left out too (see erodeCovered): the encoder mixes the
// colours either side of an edge, so those pixels are not what was drawn even in a correct file.
// Of what is left, an even sample (at most PROBE_SAMPLES) is kept with the colour the picture
// has there now, which is what the new file must show. An item with no such pixel at this size
// is skipped and counted, unless it is an emoji that drew nothing at all, which stops the file.
function hideProbe(ctx: CanvasRenderingContext2D, items: HideItem[], region: Rect, tw: number, th: number, lossy: boolean): HideProbe {
  const sx = tw / region.w;
  const sy = th / region.h;
  const probed: HideProbeItem[] = [];
  let skipped = 0;
  for (const item of items) {
    const b = hideItemBounds(item);
    const rx0 = Math.floor((b.x0 - region.x) * sx);
    const ry0 = Math.floor((b.y0 - region.y) * sy);
    const rx1 = Math.ceil((b.x1 - region.x) * sx);
    const ry1 = Math.ceil((b.y1 - region.y) * sy);
    const x0 = Math.max(0, rx0);
    const y0 = Math.max(0, ry0);
    const x1 = Math.min(tw, rx1);
    const y1 = Math.min(th, ry1);
    if (x1 <= x0 || y1 <= y0) {
      skipped += 1;
      continue;
    }
    const w = x1 - x0;
    const ht = y1 - y0;
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = ht;
    const mctx = mask.getContext('2d', { willReadFrequently: true });
    if (!mctx) throw new Error('This browser could not check the hidden parts.');
    const white: HideItem = item.kind === 'emoji' ? item : { ...item, colour: '#ffffff' };
    drawHideItems(mctx, [white], { x: region.x + x0 / sx, y: region.y + y0 / sy }, sx, sy);
    const covered = mctx.getImageData(0, 0, w, ht).data;
    const drawn = ctx.getImageData(x0, y0, w, ht).data;
    releaseCanvas(mask);
    let drewAnything = false;
    const full = new Uint8Array(w * ht);
    for (let i = 3, p = 0; i < covered.length; i += 4, p++) {
      if (covered[i]) drewAnything = true;
      if (covered[i] === 255 && drawn[i] === 255) full[p] = 1;
    }
    // An emoji that draws no pixel at all at a size that can be seen is one this device has no
    // picture for. Nothing was hidden, so the file is not offered. (The field refuses such an
    // emoji already; this is the second line.)
    const emojiPx = item.kind === 'emoji' ? item.size * ((sx + sy) / 2) : 0;
    if (!drewAnything && emojiPx >= EMOJI_BLANK_MIN_PX) throw new Error(HIDE_EMOJI_BLANK);
    // A small emoji in a lossy file is a few blocks of the encoder's own blur and has no
    // solid area (an emoji of 13 pixels measured up to 29 levels off in a correct file), so
    // the comparison tells nothing there. It is counted as too small to check.
    if (lossy && item.kind === 'emoji' && emojiPx < EMOJI_CHECK_MIN_PX) {
      skipped += 1;
      continue;
    }
    // A side the picture's own edge cuts has nothing beyond it to mix in.
    const clip = { l: rx0 <= 0, t: ry0 <= 0, r: rx1 >= tw, b: ry1 >= th };
    const keep = lossy ? erodeCovered(full, w, ht, clip) : full;
    let count = 0;
    for (let p = 0; p < keep.length; p++) count += keep[p];
    if (!count) {
      skipped += 1;
      continue;
    }
    const stride = Math.ceil(count / PROBE_SAMPLES);
    const at: number[] = [];
    const rgb: number[] = [];
    let seen = 0;
    for (let p = 0; p < keep.length; p++) {
      if (!keep[p]) continue;
      if (seen % stride === 0) {
        at.push(p);
        rgb.push(drawn[p * 4], drawn[p * 4 + 1], drawn[p * 4 + 2]);
      }
      seen += 1;
    }
    probed.push({ x: x0, y: y0, w, h: ht, at: Uint32Array.from(at), rgb: Uint8Array.from(rgb), emoji: item.kind === 'emoji' });
  }
  return { items: probed, skipped };
}

// Leaves the covered pixels that lie at least PROBE_ERODE pixels from any uncovered pixel (a
// pixel is kept when the whole square of that radius round it is covered), or, for a part so
// thin that nothing is left, at least one pixel less. A side the picture's edge cuts counts as
// covered beyond the edge. Two passes along a row and a column, each by running totals, so a
// large picture costs a few operations per pixel.
function erodeCovered(full: Uint8Array, w: number, h: number, clip: { l: boolean; t: boolean; r: boolean; b: boolean }): Uint8Array {
  for (let radius = PROBE_ERODE; radius >= 1; radius--) {
    const across = erodeLines(full, w, h, radius, clip.l, clip.r, true);
    const out = erodeLines(across, w, h, radius, clip.t, clip.b, false);
    if (out.includes(1)) return out;
  }
  return new Uint8Array(w * h);
}

function erodeLines(src: Uint8Array, w: number, h: number, radius: number, padStart: boolean, padEnd: boolean, alongRows: boolean): Uint8Array {
  const out = new Uint8Array(w * h);
  const lines = alongRows ? h : w;
  const len = alongRows ? w : h;
  const step = alongRows ? 1 : w;
  const first = (line: number) => (alongRows ? line * w : line);
  // zeros[i] is how many uncovered pixels lie before position i of the padded line.
  const zeros = new Int32Array(len + 2 * radius + 1);
  for (let line = 0; line < lines; line++) {
    const base = first(line);
    for (let i = 0; i < len + 2 * radius; i++) {
      const pos = i - radius;
      let isZero: number;
      if (pos < 0) isZero = padStart ? 0 : 1;
      else if (pos >= len) isZero = padEnd ? 0 : 1;
      else isZero = src[base + pos * step] ? 0 : 1;
      zeros[i + 1] = zeros[i] + isZero;
    }
    for (let pos = 0; pos < len; pos++) {
      // The window of 2 * radius + 1 pixels centred on pos covers padded 0-based [pos, pos + 2 * radius].
      if (zeros[pos + 2 * radius + 1] - zeros[pos] === 0) out[base + pos * step] = 1;
    }
  }
  return out;
}

// Reads the new file back (not the canvas it came from) and compares each hidden area with
// what was drawn. The picture is decoded the ordinary way, which turns it by its rotation
// setting; a re-saved file always carries rotation "normal" (buildExif), so nothing turns, and a
// decoder that did turn it would show as a size or pixels that do not match, and the check then
// fails. (The older option imageOrientation "none" is not used: Chromium reports it as obsolete.)
// The measure is the mean absolute difference per colour channel over the sampled pixels of the
// area, the worst of the three channels; the area passes when that is within PROBE_TOLERANCE
// for the format and the kind of part, and when no more than PROBE_FAR_SHARE of its pixels are
// far off (a mean alone would pass an area that is wrong in one corner). It is a mean, not "one
// colour": an emoji has many.
async function checkHidden(blob: Blob, probe: HideProbe, width: number, height: number, format: Format): Promise<{ ok: boolean; checked: number; skipped: number; worst: number; over: number }> {
  const bad = { ok: false, checked: 0, skipped: probe.skipped, worst: Infinity, over: 1 };
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(blob);
  } catch {
    return bad;
  }
  try {
    if (bmp.width !== width || bmp.height !== height) return bad;
    const limits = PROBE_TOLERANCE[format] ?? PROBE_TOLERANCE.png;
    let worst = 0;
    let pass = true;
    let over = 0;
    for (const item of probe.items) {
      const c = document.createElement('canvas');
      c.width = item.w;
      c.height = item.h;
      const cctx = c.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
      if (!cctx) return bad;
      cctx.drawImage(bmp, item.x, item.y, item.w, item.h, 0, 0, item.w, item.h);
      const got = cctx.getImageData(0, 0, item.w, item.h).data;
      releaseCanvas(c);
      const sum = [0, 0, 0];
      let far = 0;
      for (let k = 0; k < item.at.length; k++) {
        const o = item.at[k] * 4;
        let most = 0;
        for (let ch = 0; ch < 3; ch++) {
          const d = Math.abs(got[o + ch] - item.rgb[k * 3 + ch]);
          sum[ch] += d;
          if (d > most) most = d;
        }
        if (most > PROBE_FAR) far += 1;
      }
      const mean = Math.max(...sum.map((v) => v / item.at.length));
      worst = Math.max(worst, mean);
      over = Math.max(over, far / item.at.length);
      if (mean > (item.emoji ? limits.emoji : limits.solid) || far / item.at.length > PROBE_FAR_SHARE) pass = false;
    }
    return { ok: pass, checked: probe.items.length, skipped: probe.skipped, worst, over };
  } finally {
    bmp.close();
  }
}

// Re-saves one picture: draw, encode, write back the kept EXIF, then remove anything the
// encoder added or the user ticked, so the file holds only what the user chose to keep.
function makeEncoder(entry: Entry, plan: Plan, bitmap: ImageBitmap, opts: Options): Encode {
  const kept = entry.info.items.filter((it) => !plan.remove.has(it.id)).map((it) => it.id);
  const sourceIds = new Set(entry.info.items.map((it) => it.id));
  const exif = buildExif(entry.bytes, kept);
  const fill = plan.enc === 'jpeg' ? opts.background : null;
  const region = plan.region;
  const cache: Map<string, Encoded> = new Map();
  return async (scale, quality) => {
    const tw = Math.max(1, Math.round(region.w * scale));
    const th = Math.max(1, Math.round(region.h * scale));
    const key = `${tw}x${th}@${quality}`;
    if (cache.has(key)) return (cache.get(key) as Encoded);
    const { canvas, ctx } = makeCanvas(tw, th, plan.hide.length > 0);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, tw, th);
    }
    drawRegion(ctx, entry, bitmap, region, tw, th);
    // The hidden parts go on after the picture (and the JPEG background), on every encode: the
    // size search makes many.
    let probe: HideProbe | undefined;
    if (plan.hide.length) {
      drawHideItems(ctx, plan.hide, region, tw / region.w, th / region.h);
      probe = hideProbe(ctx, plan.hide, region, tw, th, plan.enc !== 'png');
    }
    const blob = await canvasBlob(canvas, MIME[plan.enc], quality);
    releaseCanvas(canvas);
    if (!blob || blob.type !== MIME[plan.enc]) {
      if (!blob) throw new TooBig(tw, th, nearestWorkable(tw, th));
      throw new Error(`This browser could not save a ${FORMAT_NAME[plan.enc]} file.`);
    }
    let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
    if (exif) bytes = insertExif(bytes, plan.enc, exif);
    const after = await inspect(bytes);
    const extra = after.items.filter((it) => plan.remove.has(it.id) || !sourceIds.has(it.id)).map((it) => it.id);
    if (extra.length) bytes = (await scrub(bytes, extra)).bytes;
    const result = { bytes, width: tw, height: th, quality: plan.enc === 'png' ? null : quality, scale, probe };
    cache.set(key, result);
    return result;
  };
}

// Finds the largest scale in [lo, hi] whose file fits `target` bytes, in a handful of tries.
// File size grows roughly with the number of pixels, so each guess scales by the square
// root of the size ratio, and the search narrows between the best fit and the smallest miss.
async function searchScale(encode: Encode, quality: number | undefined, lo: number, hi: number, target: number, tries: number): Promise<{ fit: Encoded | null; smallest: Encoded }> {
  let fit: Encoded | null = null;
  let miss: Encoded | null = null;
  let smallest: Encoded | null = null;
  let s = hi;
  for (let i = 0; i < tries; i++) {
    const r = await encode(s, quality);
    if (!smallest || r.bytes.length < smallest.bytes.length) smallest = r;
    if (r.bytes.length <= target) {
      if (!fit || s > fit.scale) fit = r;
      if (s >= hi || r.bytes.length >= target * CLOSE_ENOUGH) break;
    } else {
      if (!miss || s < miss.scale) miss = r;
      if (s <= lo) break;
    }
    let next = s * Math.sqrt(target / r.bytes.length) * (r.bytes.length > target ? 0.97 : 1);
    if (fit && miss && !(next > fit.scale && next < miss.scale)) next = (fit.scale + miss.scale) / 2;
    next = Math.min(hi, Math.max(lo, next));
    if (miss && next >= miss.scale) next = Math.max(lo, miss.scale * 0.85);
    if (fit && next <= fit.scale) break;
    if (Math.abs(next - s) < 1e-4) break;
    s = next;
  }
  // tries is never 0, so at least one version was made.
  return { fit, smallest: (smallest as Encoded) };
}

async function fitToSize(encode: Encode, plan: Plan, maxBytes: number) {
  const target = Math.floor(maxBytes * TARGET_SHARE);
  const long = Math.max(plan.region.w, plan.region.h);
  const tiny = Math.min(1, MIN_EDGE / long);
  if (plan.enc === 'png') {
    const { fit, smallest } = await searchScale(encode, undefined, tiny, 1, target, 9);
    return fit ? { ...fit, fitted: true } : { ...smallest, fitted: false };
  }
  const floor = Math.min(1, FLOOR_EDGE / long);
  let { fit, smallest } = await searchScale(encode, SIZE_QUALITY, floor, 1, target, 7);
  if (fit) return { ...fit, fitted: true };
  for (const q of QUALITY_STEPS) {
    const r = await encode(floor, q);
    if (r.bytes.length < smallest.bytes.length) smallest = r;
    if (r.bytes.length <= target) return { ...r, fitted: true };
  }
  const last = await searchScale(encode, QUALITY_STEPS[QUALITY_STEPS.length - 1], tiny, floor, target, 7);
  if (last.fit) return { ...last.fit, fitted: true };
  return { ...(last.smallest.bytes.length < smallest.bytes.length ? last.smallest : smallest), fitted: false };
}

async function processEntry(entry: Entry, opts: Options, webpOk: boolean) {
  const plan = planEntry(entry, opts, webpOk);
  const notes = [...plan.notes];
  const warnings = [...plan.warnings];
  let out: { bytes: Uint8Array; format: Format; width: number; height: number; quality: number | null | undefined; lossless: boolean } | null = null;
  let probe: HideProbe | undefined;

  if (!plan.resave) {
    const res = await scrub(entry.bytes, plan.remove);
    warnings.push(...res.warnings);
    const over = plan.sizeLimit && res.bytes.length > plan.sizeLimit;
    if (!over || !plan.decodable) {
      if (plan.sizeLimit && !over) notes.push('The file is already under the size limit, so the picture was not re-saved.');
      if (over) warnings.push(`The file is still over the size limit (${fmtBytes(res.bytes.length)}).`);
      out = { bytes: res.bytes, format: entry.format, width: plan.region.w, height: plan.region.h, quality: null, lossless: true };
    } else {
      notes.push('The file was over the size limit, so the picture was re-saved at a smaller size.');
    }
  }

  if (!out) {
    const { bitmap, owned } = await getBitmap(entry);
    try {
      const encode = makeEncoder(entry, plan, bitmap, opts);
      let r;
      if (plan.sizeLimit) {
        r = await fitToSize(encode, plan, plan.sizeLimit);
        if (!r.fitted) warnings.push(`This picture could not be brought under ${fmtBytes(plan.sizeLimit)}. The smallest version is shown.`);
        if (plan.enc === 'png' && r.scale < 1) notes.push('PNG can only be made smaller by making the picture smaller.');
      } else {
        r = await encode(plan.scale, RESAVE_QUALITY[plan.enc]);
      }
      out = { bytes: r.bytes, format: plan.enc, width: r.width, height: r.height, quality: r.quality, lossless: false };
      probe = r.probe;
      if (plan.bake) notes.push('The picture was turned the right way up in its pixels, because its rotation setting was removed.');
    } finally {
      if (owned) bitmap.close();
    }
  }

  const readback = await inspect(out.bytes);
  let hideCheck: Made['hideCheck'];
  if (plan.hide.length) {
    // Fail closed, twice. First: a new file that hides parts is drawn on a fresh canvas, so
    // nothing in it can hold another copy of the picture; were the read-back to list such a
    // detail, the file is not offered. Second: each hidden area, read back from the new file,
    // must match what was drawn. Anything else (no probe, a file that cannot be decoded, a
    // different size) also ends here, with no Save, Share or Copy.
    const holders = readback.items.filter((it) => holdsPicture(it.id));
    if (holders.length) throw new Error(`The new file holds a picture inside it (${listText([...new Set(holders.map((it) => it.label))])}), so it is not offered. Try again, or choose PNG.`);
    if (!probe || out.lossless) throw new Error(HIDE_CHECK_FAILED);
    const seen = await checkHidden(new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: MIME[out.format] }), probe, out.width, out.height, out.format);
    if (!seen.ok) throw new Error(HIDE_CHECK_FAILED);
    hideCheck = { checked: seen.checked, skipped: seen.skipped, worst: seen.worst, over: seen.over };
    if (seen.checked) notes.push(`Hidden parts checked in the new file: ${fmtInt(seen.checked)} of ${fmtInt(seen.checked)} match what you drew.`);
    if (seen.skipped) notes.push(`${plural(seen.skipped, 'hidden part is', 'hidden parts are')} too small in the new file to be checked.`);
  }
  if (!out.lossless) {
    // Measured, not assumed: whatever the user kept that the new file does not hold.
    const present = new Set(readback.items.map((it) => it.id));
    const lost = entry.info.items.filter((it) => !plan.remove.has(it.id) && !present.has(it.id));
    // "Content Credentials (C2PA)" already names its source, so it is not repeated.
    const named = (it: Item) => (it.label.includes(`(${it.source})`) ? it.label : `${it.label} (${it.source})`);
    if (lost.length) notes.push(`You kept these, but re-saving the picture left them out: ${listText([...new Set(lost.map(named))])}.`);
  }
  return { ...out, readback, word: privacyWord(readback.items), notes, warnings, hideCheck };
}

async function run() {
  if (state.busy || !state.entries.length) return;
  const opts = readOptions();
  if (opts.error) {
    $('resize-error').hidden = false;
    $('resize-error').textContent = opts.error;
    if (opts.field) $(opts.field).focus();
    announce(opts.error);
    return;
  }
  const webpOk = await canEncodeWebp();
  const nothing = $('go-nothing');
  const plans = state.entries.map((e) => planEntry(e, opts, webpOk));
  if (nothingToDo(plans)) {
    // Every file would come out as it went in. Say so beside the button, where the
    // person is, and leave the focus there.
    const msg = nothingMessage(plans);
    nothing.textContent = msg;
    nothing.hidden = false;
    $('go-stale').hidden = true;
    nothing.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    announce(msg);
    return;
  }
  nothing.hidden = true;
  const loadToken = state.loadToken;
  const version = state.choiceVersion;
  state.busy = true;
  const btn = $('go-btn');
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = 'Working…';
  clearResults();
  $('go-stale').hidden = true;
  announce(single() ? 'Making the new file.' : 'Making the new files.');
  // Let the button repaint before the work starts.
  await new Promise((r) => setTimeout(r, 30));

  const results: Result[] = [];
  for (const [index, entry] of state.entries.entries()) {
    try {
      results.push({ entry, index, ...(await processEntry(entry, opts, webpOk)) });
    } catch (err) {
      // What the engine and the browser throw here are Errors and DOMExceptions.
      results.push({ entry, index, error: (err as Error) });
    }
  }

  state.busy = false;
  btn.removeAttribute('aria-busy');
  btn.textContent = goLabel();
  // Other pictures were loaded, or the choices changed, while this was running: the
  // files made no longer match the screen, so they are not offered.
  if (loadToken !== state.loadToken) {
    refreshDerived();
    return;
  }
  if (version !== state.choiceVersion) {
    $('go-stale').hidden = false;
    refreshDerived();
    announce(`Your choices changed while the ${single() ? 'file was' : 'files were'} being made. Press ${goLabel()} again.`);
    return;
  }
  state.results = results;
  renderResults();
  refreshDerived();

  const ok = results.filter((r) => !r.error);
  const names = ok.map((r) => resultName(r));
  const remaining = ok.reduce((n, r) => n + r.readback.items.length, 0);
  let msg;
  if (!ok.length) msg = 'The new file could not be made. The reason is shown under Your new file.';
  else if (ok.length === 1 && results.length === 1) msg = `Done. ${names[0]} is ready to save. ${remaining ? `${plural(remaining, 'detail remains', 'details remain')} in it.` : 'No metadata remains.'}`;
  else msg = `Done. ${plural(ok.length, 'file is', 'files are')} ready to save${ok.length < results.length ? `, ${fmtInt(results.length - ok.length)} failed` : ''}.`;
  announce(msg);
  const section = $('results');
  section.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

// ---------------------------------------------------------------------------------------
// Results

function resultName(r: OkResult) {
  const base = cleanName($('name-input').value);
  const n = state.entries.length > 1 ? `-${r.index + 1}` : '';
  return `${base}${n}.${r.word}.${EXT[r.format]}`;
}

function clearResults() {
  for (const url of state.urls) URL.revokeObjectURL(url);
  state.urls = [];
  state.results = [];
  $('results-list').replaceChildren();
  $('results').hidden = true;
}

function renderResults() {
  const list = $('results-list');
  list.replaceChildren(...state.results.map((r) => renderResult(r)));
  $('results').hidden = false;
}

function tierCounts(items: Item[]) {
  const parts = TIER_ORDER.map((t) => ({ t, n: items.filter((it) => it.tier === t).length })).filter((x) => x.n);
  return parts.map((x) => `${fmtInt(x.n)} ${x.t}`).join(', ');
}

function renderResult(r: Result) {
  const many = state.entries.length > 1;
  const headId = `r${r.index}-name`;
  if (r.error) {
    const err = r.error;
    const body = [];
    if (err instanceof TooBig) {
      body.push(h('p', { text: `This browser cannot make a picture of ${fmtDims(err.w, err.h)}.` }));
      if (err.fit) {
        body.push(h('p', { text: `The largest it can make here is ${fmtDims(err.fit.w, err.fit.h)}.` }));
        body.push(h('button', {
          type: 'button', class: 'btn btn-secondary',
          onclick: () => useWorkableSize(err.fit as { w: number; h: number }),
        }, `Use ${fmtDims(err.fit.w, err.fit.h)} instead`));
      } else {
        body.push(h('p', { text: 'Try a smaller size with Limit the longest side.' }));
      }
    } else {
      body.push(h('p', { text: `The new file could not be made. ${err && err.message ? err.message : ''}`.trim() }));
    }
    return h('article', { class: 'ms-result', 'aria-labelledby': headId },
      h('h3', { class: 'ms-result-title', id: headId, text: many ? `Picture ${r.index + 1}: ${r.entry.file.name}` : 'Something went wrong' }),
      h('div', { class: 'ms-notice', dataset: { tier: 'red' }, role: 'alert' }, body));
  }

  const name = resultName(r);
  // The engine's bytes are never backed by a SharedArrayBuffer, which is all the cast rules out.
  const blob = new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: MIME[r.format] });
  const url = URL.createObjectURL(blob);
  state.urls.push(url);
  const info = PRIVACY[r.word];
  const hasRed = r.readback.items.some((it) => it.tier === 'red');
  // The word is public only because the HDR gain map stayed, still usable (with its XMP
  // description when the photo had one): say why, and how to get minimal.
  const notGreen = r.readback.items.filter((it) => it.tier !== 'green');
  const kept = (id: string) => notGreen.some((it) => it.id === id);
  const hadDescription = r.entry.info.items.some((it) => it.id === 'xmp:gainmap');
  const keptOnlyGainMap = r.word === 'public' && [...GAIN_MAP_IDS].some(kept) && (!hadDescription || kept('xmp:gainmap'))
    && notGreen.every((it) => it.tier === 'amber' && GAIN_MAP_OWN.has(it.id));
  const facts = [`${FORMAT_NAME[r.format]}, ${fmtDims(r.width, r.height)}, ${fmtBytes(r.bytes.length)}.`];
  // A photo from the app's camera was never anything else, so "not re-saved" says nothing.
  if (!r.camera) {
    facts.push(r.lossless
      ? 'Lossless: the picture itself was not re-saved.'
      : `Re-saved${r.quality ? ` at quality ${Math.round(r.quality * 100)} per cent` : ''}.`);
  }

  const link = h('a', { class: 'btn btn-primary ms-download', href: url, download: name, dataset: { result: String(r.index) } },
    h('span', { text: 'Save ' }), h('span', { class: 'ms-download-name', text: name }));

  const notes = [...r.notes.map((t) => ({ t, tier: null })), ...r.warnings.map((t) => ({ t, tier: 'amber' }))];
  const items = r.readback.items;
  const remainsTitle = 'This is what remains in the new file';
  let readback;
  if (!items.length) {
    readback = h('p', { class: 'ms-notice', dataset: { tier: 'green' }, text: 'No metadata remains.' });
  } else {
    const groups = renderGroups(items, { idPrefix: `r${r.index}` });
    readback = many
      ? h('details', { class: 'ms-readback' },
        h('summary', { text: `${remainsTitle}: ${plural(items.length, 'detail', 'details')} (${tierCounts(items)})` }),
        h('div', { class: 'ms-groups' }, groups))
      : h('div', { class: 'ms-readback' },
        h('h4', { class: 'ms-readback-title', text: remainsTitle }),
        h('div', { class: 'ms-groups' }, groups));
  }
  if (many && !items.length) readback = h('p', { class: 'ms-notice', dataset: { tier: 'green' }, text: `${remainsTitle}: nothing. No metadata remains.` });

  // What the check after the save measured, for the tests: how many hidden parts matched and
  // the largest difference found.
  const article = h('article', { class: 'ms-result', 'aria-labelledby': headId, dataset: r.hideCheck ? { hideChecked: String(r.hideCheck.checked), hideSkipped: String(r.hideCheck.skipped), hideWorst: r.hideCheck.worst.toFixed(2), hideOver: r.hideCheck.over.toFixed(4) } : null },
    h('div', { class: 'ms-result-head' },
      single() ? h('canvas', { class: 'ms-result-preview', 'aria-hidden': 'true', hidden: true }) : null,
      h('div', { class: 'ms-result-main' },
        many ? h('p', { class: 'ms-result-from', text: `Picture ${r.index + 1}, from ${r.entry.file.name}` }) : null,
        h('h3', { class: 'ms-result-title', id: headId }, h('span', { class: 'ms-result-name', text: name })),
        h('p', { class: 'ms-result-facts', text: facts.join(' ') }),
        h('div', { class: 'ms-word-row', dataset: { tier: info.tier } },
          h('span', { class: 'tier-badge ms-word', dataset: { tier: info.tier }, text: r.word }),
          h('span', { class: 'ms-word-text', text: info.text })),
        r.word === 'custom' && hasRed ? h('p', { class: 'ms-word-warning', text: CUSTOM_WARNING }) : null,
        keptOnlyGainMap ? h('p', { class: 'ms-word-note', text: GAIN_MAP_KEPT_NOTE }) : null,
        r.camera ? h('p', { class: 'ms-word-note ms-camera-note', text: CAMERA_NOTE }) : null,
        link,
        renderShare(r, blob))),
    notes.length ? h('ul', { class: 'ms-notes' }, notes.map((n) => h('li', { class: 'ms-note', dataset: n.tier ? { tier: n.tier } : null, text: n.t }))) : null,
    readback);

  // With one picture the article above holds the preview canvas.
  if (single()) drawResultPreview(article.querySelector('.ms-result-preview') as HTMLCanvasElement, blob);
  return article;
}

async function drawResultPreview(canvas: HTMLCanvasElement, blob: Blob): Promise<void> {
  try {
    const bmp = await createImageBitmap(blob);
    const size = fitSize(bmp.width, bmp.height, 480);
    canvas.width = size.w;
    canvas.height = size.h;
    // A missing context would throw here, and the catch hides the preview.
    const ctx = (canvas.getContext('2d') as CanvasRenderingContext2D);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, size.w, size.h);
    bmp.close();
    canvas.hidden = false;
  } catch {
    canvas.hidden = true;
  }
}

// ---------------------------------------------------------------------------------------
// Share and Copy
//
// Both sit under Save, with an amber warning under them. Neither sends anything from the
// page.
//  * Share hands exactly the bytes Save would download to the device's share sheet
//    (Web Share API). It is offered only where the browser says it can share this file.
//    A press shares straight away; the warning stays visible under the button whenever
//    the button is shown, and the button points to it with aria-describedby.
//  * Copy draws the picture on a canvas and puts a fresh PNG on the clipboard, for any
//    format the browser can open. A canvas PNG carries pixels only, so nothing of the
//    file's details travels, whatever was kept in the file itself. The web clipboard takes
//    pictures as PNG only, and Chromium re-encodes them on the way in, so the exact file
//    could not be copied in any case.
// In the Android app (1.0.1), the bridge (android/web-overlay/android-bridge.js) adds
// window.MSAndroid, and the same buttons use it instead: Share hands the same bytes to
// Android's share sheet, and Copy hands the same fresh PNG to Android's clipboard. There
// the buttons always show (Copy only for a picture the app can open), because Android
// offers both. Without MSAndroid the block is marked data-web-only, so an app whose
// WebView is too old for the bridge still hides it, as 1.0.0 did.

// The app's one live copy. The app keeps a single copied picture and ends it after
// 2 minutes; its copyImage answers how long the copy has left, and it fires
// 'msandroid:clip-expired' when it ends the copy or finds it ended while the app was away.
// The line under the buttons follows both: a timer from the app's own count, a check when
// the page becomes visible again (timers do not run while Android has frozen the app), and
// the app's event. A newer Copy replaces the copy, so an older line reads as expired.
const appCopy: { status: HTMLElement | null; deadline: number; timer: number; listening: boolean } = { status: null, deadline: 0, timer: 0, listening: false };

function expireAppCopy() {
  clearTimeout(appCopy.timer);
  const el = appCopy.status;
  appCopy.status = null;
  if (el && el.isConnected && el.textContent === COPY_DONE_APP) el.textContent = COPY_EXPIRED_APP;
}

function checkAppCopy() {
  if (!appCopy.status) return;
  clearTimeout(appCopy.timer);
  const left = appCopy.deadline - Date.now();
  if (left <= 0) expireAppCopy();
  else appCopy.timer = setTimeout(checkAppCopy, left);
}

function startAppCopy(status: HTMLElement, expiresIn: number): void {
  if (!appCopy.listening) {
    appCopy.listening = true;
    window.addEventListener('msandroid:clip-expired', expireAppCopy);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkAppCopy(); });
    window.addEventListener('pageshow', checkAppCopy);
  }
  if (appCopy.status && appCopy.status !== status) expireAppCopy();
  clearTimeout(appCopy.timer);
  appCopy.status = status;
  appCopy.deadline = Date.now() + expiresIn;
  appCopy.timer = setTimeout(checkAppCopy, expiresIn);
}

function androidApp() {
  const a = window.MSAndroid;
  return a && typeof a.share === 'function' && typeof a.copyImage === 'function' ? a : null;
}

function resultFile(r: OkResult) {
  return new File([r.bytes as Uint8Array<ArrayBuffer>], resultName(r), { type: MIME[r.format] });
}

function canShareFile(file: File) {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) === true;
  } catch {
    return false;
  }
}

function canCopy(r: OkResult) {
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof window.ClipboardItem !== 'function') return false;
    if (typeof ClipboardItem.supports === 'function' && !ClipboardItem.supports('image/png')) return false;
  } catch {
    return false;
  }
  // A HEIC result stays HEIC only when nothing re-saved it; Copy needs the browser to open it.
  return r.format !== 'heic' || r.entry.decodable;
}

async function pngWithoutDetails(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bmp.close();
    throw new Error('no canvas');
  }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const png = await canvasBlob(canvas, 'image/png');
  canvas.width = 0;
  canvas.height = 0;
  if (!png) throw new Error('no PNG');
  return png;
}

function renderShare(r: OkResult, blob: Blob) {
  const app = androidApp();
  const share = app ? true : canShareFile(resultFile(r));
  // A HEIC result stays HEIC only when nothing re-saved it; Copy needs the page to open it.
  const copy = app ? (r.format !== 'heic' || r.entry.decodable) : canCopy(r);
  if (!share && !copy) return null;
  const id = `r${r.index}-share`;
  const status = h('p', { class: 'ms-share-status', id: `${id}-status`, role: 'status', 'aria-live': 'polite' });
  const say = (text: string) => { status.textContent = text; };

  let sharing = false;
  const doShare = async () => {
    if (sharing) return;
    sharing = true;
    try {
      const file = resultFile(r);
      if (app) {
        if (!(await app.share(file, file.name))) say(SHARE_FAILED);
      } else {
        await navigator.share({ files: [file], title: file.name });
      }
    } catch (err) {
      // AbortError: the person closed the share sheet. Nothing to say.
      if (!err || (err as Error).name !== 'AbortError') say(SHARE_FAILED);
    } finally {
      sharing = false;
    }
  };

  let shareBtn = null;
  let note = null;
  if (share) {
    shareBtn = h('button', {
      type: 'button', class: 'btn btn-primary ms-share-btn', dataset: { result: String(r.index) },
      'aria-describedby': `${id}-note`,
      onclick: () => { say(''); doShare(); },
    }, 'Share the new image');
    note = h('p', {
      class: 'ms-notice ms-share-note', id: `${id}-note`, dataset: { tier: 'amber' }, text: SHARE_WARNING_TEXT,
    });
  }

  let copying = false;
  const copyBtn = copy ? h('button', {
    type: 'button', class: 'btn btn-secondary ms-copy-btn',
    onclick: async () => {
      if (copying) return;
      copying = true;
      say('');
      try {
        if (app) {
          const copied = await app.copyImage(await pngWithoutDetails(blob));
          if (copied) {
            say(COPY_DONE_APP);
            startAppCopy(status, Number.isFinite(copied.expiresIn) ? copied.expiresIn : 120000);
          } else {
            say(COPY_FAILED);
          }
        } else {
          // The PNG is made after the press, so the clipboard gets a promise: the write
          // itself starts inside the press, as browsers require.
          const png = pngWithoutDetails(blob);
          png.catch(() => {});
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          say(COPY_DONE);
        }
      } catch {
        say(COPY_FAILED);
      } finally {
        copying = false;
      }
    },
  }, 'Copy image') : null;

  return h('div', { class: 'ms-share', dataset: app ? { app: '' } : { webOnly: '' } },
    h('div', { class: 'ms-share-row' }, copyBtn, shareBtn),
    note,
    status);
}

function renameResults() {
  for (const link of (document.querySelectorAll('#results-list .ms-download') as NodeListOf<HTMLAnchorElement>)) {
    // Only a made file has a Save link, so the result found is never a failed one.
    const r = (state.results.find((x) => String(x.index) === link.dataset.result) as OkResult | undefined);
    if (!r) continue;
    const name = resultName(r);
    link.download = name;
    // renderResult builds each link with its name span, inside its .ms-result article.
    (link.querySelector('.ms-download-name') as HTMLSpanElement).textContent = name;
    const article = (link.closest('.ms-result') as HTMLElement);
    const title = article.querySelector('.ms-result-name');
    if (title) title.textContent = name;
  }
}

function useWorkableSize(fit: { w: number; h: number }): void {
  (document.querySelector('input[name="resize"][value="edge"]') as HTMLInputElement).checked = true;
  $('resize-edge').value = String(Math.max(fit.w, fit.h));
  refreshDerived();
  run();
}

// Any change to the choices clears the new file, so what can be saved always
// matches what is on screen.
function choicesChanged() {
  state.choiceVersion += 1;
  if (state.results.length) {
    clearResults();
    $('go-stale').hidden = false;
  }
  refreshDerived();
}

// ---------------------------------------------------------------------------------------
// Edit the picture (1.2.0)
//
// One tick box, "Edit the picture", turns every edit on or off. Under it a tool switch picks
// what the pointer does on the picture, Crop or Hide parts; the two edits apply together, and
// each keeps its settings while the other tool is shown. The crop frame stays visible under
// the Hide tool (so the person sees what will be kept) but takes no pointer input, and the
// hidden parts stay drawn under the Crop tool for the same reason.

function resetEditState(): void {
  state.crop = { on: false, ratio: 'free', rect: null };
  state.edit = { on: false };
  state.hide = newHideState();
  undoTag = '';
  hideGesture = null;
  hidePointers.clear();
  clearTimeout(hideAnnounceTimer);
  $('hide-emoji').value = state.hide.emoji;
  $('hide-colour-input').value = '#d62828';
}

function setEditOn(on: boolean): void {
  const entry = current();
  state.edit.on = on && !!entry && !!entry.bitmap;
  syncEditUi();
  choicesChanged();
}

function setTool(tool: 'crop' | 'hide'): void {
  state.hide.tool = tool;
  syncEditUi();
  refreshHideUi();
}

// Shows what the edit state says: the options under the tick box, the part of the active tool,
// the crop frame and the hide layer, and which of the two takes the pointer and the keys.
function syncEditUi(): void {
  const on = state.edit.on && !!current();
  const tool = state.hide.tool;
  $('edit-options').hidden = !on;
  $('crop-part').hidden = tool !== 'crop';
  $('hide-part').hidden = tool !== 'hide';
  $('crop-options').hidden = !state.crop.on;
  $('crop-layer').hidden = !(on && state.crop.on);
  // inert takes the layer out of the pointer, the keys and the reading order together.
  $('crop-layer').inert = tool !== 'crop';
  $('hide-layer').hidden = !on;
  $('hide-layer').inert = tool !== 'hide';
  $('stage').dataset.tool = tool;
  for (const btn of (document.querySelectorAll('#edit-tools [data-tool]') as NodeListOf<HTMLElement>)) btn.setAttribute('aria-pressed', String(btn.dataset.tool === tool));
}

// ---------------------------------------------------------------------------------------
// Crop frame

function cropMin(entry: Entry) {
  return Math.max(1, Math.min(MIN_EDGE, entry.w, entry.h));
}

// The largest frame of the given shape, centred on the picture.
function largestWithRatio(entry: Entry, ratio: number): Rect {
  let w = entry.w;
  let ht = w / ratio;
  if (ht > entry.h) {
    ht = entry.h;
    w = ht * ratio;
  }
  return { x: (entry.w - w) / 2, y: (entry.h - ht) / 2, w, h: ht };
}

function setCropRect(rect: Rect): void {
  const entry = current();
  if (!entry) return;
  const min = cropMin(entry);
  let { x, y, w, h: ht } = rect;
  w = Math.max(min, Math.min(entry.w, w));
  ht = Math.max(min, Math.min(entry.h, ht));
  x = Math.max(0, Math.min(entry.w - w, x));
  y = Math.max(0, Math.min(entry.h - ht, y));
  state.crop.rect = { x, y, w, h: ht };
  placeCropBox();
}

function placeCropBox() {
  const entry = current();
  const r = state.crop.rect;
  if (!entry || !r) return;
  const box = $('crop-box');
  box.style.left = `${(r.x / entry.w) * 100}%`;
  box.style.top = `${(r.y / entry.h) * 100}%`;
  box.style.width = `${(r.w / entry.w) * 100}%`;
  box.style.height = `${(r.h / entry.h) * 100}%`;
  box.classList.toggle('is-locked', !!RATIOS[state.crop.ratio]);
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  $('crop-readout').textContent = `Crop: ${fmtDims(Math.round(r.w), Math.round(r.h))}, starting ${fmtInt(x)} from the left and ${fmtInt(y)} from the top.`;
}

function setCropOn(on: boolean): void {
  const entry = current();
  state.crop.on = on && !!entry && !!entry.bitmap;
  if (state.crop.on && !state.crop.rect) applyRatio(state.crop.ratio);
  syncEditUi();
  choicesChanged();
}

function applyRatio(id: string): void {
  const entry = current();
  if (!entry) return;
  state.crop.ratio = id in RATIOS ? id : 'free';
  for (const btn of (document.querySelectorAll('#crop-ratios [data-ratio]') as NodeListOf<HTMLElement>)) btn.setAttribute('aria-pressed', String(btn.dataset.ratio === state.crop.ratio));
  const ratio = RATIOS[state.crop.ratio];
  if (ratio) setCropRect(largestWithRatio(entry, ratio));
  else if (!state.crop.rect) setCropRect({ x: entry.w * 0.05, y: entry.h * 0.05, w: entry.w * 0.9, h: entry.h * 0.9 });
  else placeCropBox();
}

// Resizing from a handle. Edges move freely; with a fixed shape only the corners are
// shown, and the size follows whichever direction the pointer moved further.
function resizeFrom(start: Rect, handle: string, dx: number, dy: number): Rect {
  // Only a drag on the crop frame gets here, and the frame is shown for one picture only.
  const entry = (current() as Entry);
  const ratio = RATIOS[state.crop.ratio];
  const min = cropMin(entry);
  let l = start.x;
  let t = start.y;
  let r = start.x + start.w;
  let b = start.y + start.h;
  if (!ratio) {
    if (handle.includes('w')) l = Math.max(0, Math.min(r - min, l + dx));
    if (handle.includes('e')) r = Math.min(entry.w, Math.max(l + min, r + dx));
    if (handle.includes('n')) t = Math.max(0, Math.min(b - min, t + dy));
    if (handle.includes('s')) b = Math.min(entry.h, Math.max(t + min, b + dy));
    return { x: l, y: t, w: r - l, h: b - t };
  }
  const west = handle.includes('w');
  const north = handle.includes('n');
  const wFromX = start.w + (west ? -dx : dx);
  const wFromY = (start.h + (north ? -dy : dy)) * ratio;
  let w = Math.abs(dx) >= Math.abs(dy * ratio) ? wFromX : wFromY;
  const maxW = Math.min(west ? r : entry.w - l, (north ? b : entry.h - t) * ratio);
  w = Math.max(Math.max(min, min * ratio), Math.min(maxW, w));
  const ht = w / ratio;
  return { x: west ? r - w : l, y: north ? b - ht : t, w, h: ht };
}

let drag: { id: number; mode: string; x: number; y: number; start: Rect; kx: number; ky: number } | null = null;

function onCropPointerDown(ev: PointerEvent): void {
  const handleEl = ((ev.target as Element).closest('[data-handle]') as HTMLElement | null);
  const boxEl = ((ev.target as Element).closest('#crop-box') as HTMLElement | null);
  if (!boxEl || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  ev.preventDefault();
  boxEl.focus({ preventScroll: true });
  const stageRect = $('stage').getBoundingClientRect();
  drag = {
    id: ev.pointerId,
    mode: handleEl ? (handleEl.dataset.handle as string) : 'move',
    x: ev.clientX,
    y: ev.clientY,
    // The crop frame is shown for one picture only, and always with its rectangle.
    start: { ...(state.crop.rect as Rect) },
    kx: (current() as Entry).w / stageRect.width,
    ky: (current() as Entry).h / stageRect.height,
  };
  try { $('crop-layer').setPointerCapture(ev.pointerId); } catch { /* capture is a nicety */ }
}

function onCropPointerMove(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.id) return;
  ev.preventDefault();
  const dx = (ev.clientX - drag.x) * drag.kx;
  const dy = (ev.clientY - drag.y) * drag.ky;
  if (drag.mode === 'move') setCropRect({ ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy });
  else setCropRect(resizeFrom(drag.start, drag.mode, dx, dy));
}

function onCropPointerUp(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.id) return;
  drag = null;
  try { $('crop-layer').releasePointerCapture(ev.pointerId); } catch { /* already released */ }
  choicesChanged();
}

let cropAnnounceTimer = 0;
function onCropKey(ev: KeyboardEvent): void {
  const keys: Record<string, [number, number] | undefined> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const move = keys[ev.key];
  if (!move) return;
  ev.preventDefault();
  // The crop frame takes the keys only while it is shown: one picture, with its rectangle.
  const entry = (current() as Entry);
  const r = (state.crop.rect as Rect);
  const step = Math.max(1, Math.round(Math.max(entry.w, entry.h) / 100));
  const [mx, my] = move;
  if (!ev.shiftKey) {
    setCropRect({ ...r, x: r.x + mx * step, y: r.y + my * step });
  } else {
    const ratio = RATIOS[state.crop.ratio];
    if (ratio) {
      const grow = mx > 0 || my > 0 ? 1 : -1;
      const w = Math.min(r.w + grow * step, entry.w - r.x, (entry.h - r.y) * ratio);
      setCropRect({ ...r, w: Math.max(cropMin(entry), w), h: Math.max(cropMin(entry), w) / ratio });
    } else {
      setCropRect({ ...r, w: Math.min(entry.w - r.x, r.w + mx * step), h: Math.min(entry.h - r.y, r.h + my * step) });
    }
  }
  choicesChanged();
  // Read the new size out once the keys stop, not on every press.
  clearTimeout(cropAnnounceTimer);
  cropAnnounceTimer = setTimeout(() => announce($('crop-readout').textContent), 400);
}

// ---------------------------------------------------------------------------------------
// Hide parts: the tool (1.2.0)
//
// What the Hide tool does on the picture, by item:
//  * Square and Circle: a tap or click on empty picture adds an item centred there at the
//    current size; a drag on empty picture draws one spanning the drag (a rectangle or an
//    ellipse, so a face and a number plate both fit); a drag on an item moves it.
//  * Emoji: a tap adds the current emoji at the current size, if the field holds one emoji;
//    a drag on an item moves it.
//  * Brush: a drag paints one stroke of solid colour with round ends and joins, a tap paints a
//    dot. A stroke is an item (Select, Delete, Undo) but cannot be moved or resized.
//  * Two fingers on the picture resize the selected shape or emoji about its centre.
// Every change calls choicesChanged(), which clears an old result, as a crop does.

type Pt = { x: number; y: number };
type HideGesture =
  | { type: 'move'; id: number; index: number; start: Pt; base: HideItem; moved: boolean }
  | { type: 'draw'; id: number; kind: 'rect' | 'ellipse'; start: Pt; startClient: Pt; cur: Pt; moved: boolean }
  | { type: 'tap'; id: number; at: Pt; startClient: Pt }
  | { type: 'stroke'; id: number; points: Pt[]; width: number; colour: string }
  | { type: 'pinch'; ids: number[]; index: number; base: HideItem; d0: number; changed: boolean }
  | { type: 'wait' };
let hideGesture: HideGesture | null = null;
const hidePointers: Map<number, Pt> = new Map();
let undoTag = '';
let undoAt = 0;
let hideAnnounceTimer = 0;
// What the list of hidden areas was built from, so it is rebuilt only when that changes.
let hideListKey = '';

const cloneItem = (it: HideItem): HideItem => (it.kind === 'stroke' ? { ...it, points: it.points.map((pt) => ({ ...pt })) } : { ...it });
const cloneItems = (items: HideItem[]): HideItem[] => items.map(cloneItem);
const shortSide = (entry: Entry) => Math.min(entry.w, entry.h);
const hideSizeBox = () => (state.hide.kind === 'brush' ? HIDE_BRUSH : HIDE_SIZE);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// A shape or an emoji can be moved and resized; a stroke cannot.
const isShape = (it: HideItem | undefined): it is Exclude<HideItem, { kind: 'stroke' }> => !!it && it.kind !== 'stroke';

function itemCentre(it: Exclude<HideItem, { kind: 'stroke' }>): Pt {
  return it.kind === 'emoji' ? { x: it.cx, y: it.cy } : { x: it.x + it.w / 2, y: it.y + it.h / 2 };
}

function moveItemTo(it: Exclude<HideItem, { kind: 'stroke' }>, centre: Pt): void {
  const entry = current();
  const c = entry ? { x: clamp(centre.x, 0, entry.w), y: clamp(centre.y, 0, entry.h) } : centre;
  if (it.kind === 'emoji') {
    it.cx = c.x;
    it.cy = c.y;
  } else {
    it.x = c.x - it.w / 2;
    it.y = c.y - it.h / 2;
  }
}

// The size of a shape in pixels: its longer side. An emoji's is its em size.
function itemPx(it: Exclude<HideItem, { kind: 'stroke' }>): number {
  return it.kind === 'emoji' ? it.size : Math.max(it.w, it.h);
}

// Resizes about the centre, keeping the shape's proportions.
function setItemPx(it: Exclude<HideItem, { kind: 'stroke' }>, px: number): void {
  const c = itemCentre(it);
  if (it.kind === 'emoji') {
    it.size = px;
    return;
  }
  const k = px / Math.max(1, Math.max(it.w, it.h));
  it.w *= k;
  it.h *= k;
  it.x = c.x - it.w / 2;
  it.y = c.y - it.h / 2;
}

function sizeLimitsPx(entry: Entry) {
  const short = shortSide(entry);
  return { min: Math.max(1, (short * HIDE_SIZE.min) / 100), max: (short * HIDE_SIZE.max) / 100 };
}

function pctOfShort(entry: Entry, px: number): number {
  return (px / shortSide(entry)) * 100;
}

// What the list and the readout call each item: Square 1, Circle 1, Emoji 🙂, Brush stroke 1.
// An emoji used twice is numbered from the second.
function hideLabels(items: HideItem[]): string[] {
  const seen: Record<string, number> = {};
  return items.map((it) => {
    const key = it.kind === 'emoji' ? `emoji ${it.emoji}` : it.kind;
    seen[key] = (seen[key] || 0) + 1;
    const n = seen[key];
    if (it.kind === 'emoji') return `Emoji ${it.emoji}${n > 1 ? ` ${n}` : ''}`;
    return `${HIDE_KIND_NAME[it.kind]} ${n}`;
  });
}

function hideUndoPush(tag = ''): void {
  const now = Date.now();
  // A run of one kind of change (a key held down, the slider dragged) is one step back.
  if (tag && tag === undoTag && now - undoAt < 700) {
    undoAt = now;
    return;
  }
  undoTag = tag;
  undoAt = now;
  const stack = state.hide.undo;
  stack.push({ items: cloneItems(state.hide.items), selected: state.hide.selected });
  if (stack.length > HIDE_UNDO_LIMIT) stack.shift();
}

// A change to the hidden parts is done: show it and clear any old result.
function hideChanged(): void {
  refreshHideUi();
  choicesChanged();
}

function hideAnnounceLater(): void {
  clearTimeout(hideAnnounceTimer);
  hideAnnounceTimer = setTimeout(() => announce($('hide-readout').textContent), 400);
}

function hideSelect(index: number): void {
  const entry = current();
  const h = state.hide;
  h.selected = index >= 0 && index < h.items.length ? index : -1;
  const it = h.items[h.selected];
  if (entry && isShape(it)) h.size = clamp(Math.round(pctOfShort(entry, itemPx(it))), HIDE_SIZE.min, HIDE_SIZE.max);
  refreshHideUi();
}

function hideAdd(item: HideItem): void {
  hideUndoPush();
  state.hide.items.push(item);
  state.hide.selected = state.hide.items.length - 1;
  state.hide.draft = null;
  hideChanged();
}

function newShape(kind: 'rect' | 'ellipse', centre: Pt, px: number): HideItem {
  return { kind, x: centre.x - px / 2, y: centre.y - px / 2, w: px, h: px, colour: state.hide.colour };
}

// What a canvas draws for a text, as a count and a sum of its pixels (0 for nothing).
function glyphSignature(text: string): string {
  const side = 48;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 'none';
  ctx.font = `${side * 0.7}px ${HIDE_EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';
  ctx.fillText(text, side / 2, side / 2);
  const data = ctx.getImageData(0, 0, side, side).data;
  releaseCanvas(canvas);
  let count = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    count += 1;
    sum = (sum * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11) >>> 0;
  }
  return `${count}:${sum}`;
}

// Code points that no emoji has been given. A device with no picture for an emoji draws either
// nothing or the same empty box that it draws for these.
const EMOJI_UNASSIGNED = ['\u{1FAFF}', '\u{1FFFD}'];
const emojiDrawn: Map<string, boolean> = new Map();

// Whether this device draws a picture for the emoji. An emoji that is newer than its font draws
// nothing (or a box), and a part that draws nothing would hide nothing, so such an emoji is
// refused when it is typed, not left for the file to show.
function emojiDraws(text: string): boolean {
  const known = emojiDrawn.get(text);
  if (known !== undefined) return known;
  let ok = true;
  try {
    const sig = glyphSignature(text);
    ok = sig !== 'none' && !sig.startsWith('0:') && !EMOJI_UNASSIGNED.some((u) => glyphSignature(u) === sig);
  } catch {
    ok = false;
  }
  emojiDrawn.set(text, ok);
  return ok;
}

// The emoji in the field, or null with the message shown: the field and the quick picks
// both end up here.
function currentEmoji(): string | null {
  const text = $('hide-emoji').value.trim();
  const isEmoji = isOneEmoji(text);
  const ok = isEmoji && emojiDraws(text);
  $('hide-emoji-error').hidden = ok;
  $('hide-emoji-error').textContent = isEmoji ? EMOJI_NOT_DRAWN : EMOJI_MESSAGE;
  $('hide-emoji').setAttribute('aria-invalid', String(!ok));
  if (ok) state.hide.emoji = text;
  return ok ? text : null;
}

// The item the current kind makes at a point, or null (and the message) for an emoji that is
// not valid.
function itemAt(centre: Pt): HideItem | null {
  const entry = current();
  if (!entry) return null;
  const h = state.hide;
  const px = (h.size / 100) * shortSide(entry);
  if (h.kind === 'emoji') {
    const emoji = currentEmoji();
    if (!emoji) {
      announce($('hide-emoji-error').textContent);
      return null;
    }
    return { kind: 'emoji', cx: centre.x, cy: centre.y, size: px, emoji };
  }
  if (h.kind === 'brush') return null;
  return newShape(h.kind, centre, px);
}

function hideAddCentre(): void {
  const entry = current();
  if (!entry || state.hide.kind === 'brush') return;
  const item = itemAt({ x: entry.w / 2, y: entry.h / 2 });
  if (!item) return;
  hideAdd(item);
  const label = hideLabels(state.hide.items)[state.hide.selected];
  announce(`${label} added in the centre. Use the arrow keys to move it.`);
  $('hide-layer').focus({ preventScroll: true });
}

// A control that had the focus can end up disabled or gone (Undo with nothing left to undo,
// Remove all, a deleted row). The focus then goes to the hide layer, which always works, so a
// keyboard or screen reader person keeps their place instead of starting from the top of the page.
function hideKeepFocus(): void {
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected && !(now as HTMLButtonElement).disabled) return;
  $('hide-layer').focus({ preventScroll: true });
}

function hideDelete(index: number): void {
  const h = state.hide;
  if (index < 0 || index >= h.items.length) return;
  hideUndoPush();
  const label = hideLabels(h.items)[index];
  h.items.splice(index, 1);
  h.selected = h.items.length ? Math.min(index, h.items.length - 1) : -1;
  hideChanged();
  announce(`${label} deleted.`);
}

function hideClearAll(): void {
  const h = state.hide;
  if (!h.items.length) return;
  hideUndoPush();
  h.items = [];
  h.selected = -1;
  hideChanged();
  announce('All hidden parts removed.');
  hideKeepFocus();
}

function hideUndo(): void {
  const h = state.hide;
  const step = h.undo.pop();
  if (!step) return;
  undoTag = '';
  h.items = step.items;
  h.selected = step.selected;
  hideChanged();
  announce('Undone.');
  hideKeepFocus();
}

// Draws the hidden parts on the overlay, with what the pointer is drawing now, and puts the
// dashed outline round the selected item. The outline is only on the page, never in a file.
function redrawHide(): void {
  const entry = current();
  const canvas = $('hide-canvas');
  const ctx = canvas.getContext('2d');
  if (!entry || !ctx || !canvas.width || !canvas.height) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const h = state.hide;
  drawHideItems(ctx, h.draft ? [...h.items, h.draft] : h.items, { x: 0, y: 0 }, canvas.width / entry.w, canvas.height / entry.h);
  const outline = $('hide-outline');
  const it = h.items[h.selected];
  if (!isShape(it) || h.tool !== 'hide' || !state.edit.on) {
    outline.hidden = true;
    return;
  }
  const b = hideItemBounds(it);
  outline.hidden = false;
  outline.style.left = `${(b.x0 / entry.w) * 100}%`;
  outline.style.top = `${(b.y0 / entry.h) * 100}%`;
  outline.style.width = `${((b.x1 - b.x0) / entry.w) * 100}%`;
  outline.style.height = `${((b.y1 - b.y0) / entry.h) * 100}%`;
  outline.classList.toggle('is-round', it.kind === 'ellipse');
}

// Brings every control of the Hide tool in line with the hide state.
function refreshHideUi(): void {
  const entry = current();
  const hs = state.hide;
  for (const btn of (document.querySelectorAll('#hide-kinds [data-kind]') as NodeListOf<HTMLElement>)) btn.setAttribute('aria-pressed', String(btn.dataset.kind === hs.kind));
  $('hide-colour-field').hidden = hs.kind === 'emoji';
  $('hide-emoji-field').hidden = hs.kind !== 'emoji';
  for (const btn of (document.querySelectorAll('#hide-swatches [data-colour]') as NodeListOf<HTMLElement>)) btn.setAttribute('aria-pressed', String(btn.dataset.colour === hs.colour));
  $('hide-colour-shown').textContent = `Colour: ${HIDE_COLOURS[hs.colour] || hs.colour}.`;
  const box = hideSizeBox();
  const slider = $('hide-size');
  slider.min = String(box.min);
  slider.max = String(box.max);
  slider.step = String(box.step);
  const value = hs.kind === 'brush' ? hs.brush : hs.size;
  slider.value = String(value);
  const shown = Number.isInteger(value) ? String(value) : value.toFixed(1);
  $('hide-size-readout').textContent = entry ? `${shown} per cent of the shorter side, ${fmtInt((value / 100) * shortSide(entry))} pixels` : '';
  slider.setAttribute('aria-valuetext', $('hide-size-readout').textContent);
  ($('hide-add') as HTMLButtonElement).disabled = !entry || hs.kind === 'brush';
  $('hide-undo').disabled = !hs.undo.length;
  $('hide-clear').disabled = !hs.items.length;
  $('hide-list-title').textContent = `Hidden areas (${hs.items.length})`;

  const labels = hideLabels(hs.items);
  const key = labels.join('\n');
  const list = $('hide-list');
  if (key !== hideListKey) {
    hideListKey = key;
    list.replaceChildren(...labels.map((label, i) => h('li', { class: 'ms-hide-item', dataset: { index: String(i) } },
      h('span', { class: 'ms-hide-item-name', text: label }),
      h('button', { type: 'button', class: 'btn btn-secondary ms-btn-small', dataset: { act: 'select', index: String(i) }, 'aria-label': `Select ${label}` }, 'Select'),
      h('button', { type: 'button', class: 'btn btn-secondary ms-btn-small', dataset: { act: 'delete', index: String(i) }, 'aria-label': `Delete ${label}` }, 'Delete'))));
  }
  [...list.children].forEach((li, i) => {
    if (i === hs.selected) li.setAttribute('aria-current', 'true');
    else li.removeAttribute('aria-current');
  });

  // The readout the layer is described by, and what a screen reader hears after the keys stop.
  const it = hs.items[hs.selected];
  let readout = hs.items.length ? `${plural(hs.items.length, 'hidden area', 'hidden areas')}. None selected.` : 'Nothing hidden yet.';
  if (entry && it) {
    if (isShape(it)) {
      const c = itemCentre(it);
      readout = `${labels[hs.selected]} selected: ${fmtInt(pctOfShort(entry, itemPx(it)))} per cent of the shorter side, ${fmtInt(itemPx(it))} pixels, centred ${fmtInt(c.x)} from the left and ${fmtInt(c.y)} from the top.`;
    } else {
      readout = `${labels[hs.selected]} selected. A brush stroke cannot be moved or resized; delete it to remove it.`;
    }
  }
  $('hide-readout').textContent = readout;
  redrawHide();
}

// The point of a pointer event in picture pixels, and how many picture pixels a screen pixel
// is worth on this screen.
function picturePoint(ev: { clientX: number; clientY: number }): { pt: Pt; k: number } | null {
  const entry = current();
  if (!entry) return null;
  const r = $('stage').getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const k = entry.w / r.width;
  return { pt: { x: clamp(((ev.clientX - r.left) / r.width) * entry.w, 0, entry.w), y: clamp(((ev.clientY - r.top) / r.height) * entry.h, 0, entry.h) }, k };
}

// The topmost shape or emoji under a point. A finger is wider than a pixel, so every item gets
// a little slack (about 8 screen pixels). Strokes are not found: they cannot be moved.
function hideHit(pt: Pt, slack: number): number {
  const items = state.hide.items;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (!isShape(it)) continue;
    const b = hideItemBounds(it);
    if (it.kind === 'ellipse') {
      const rx = (b.x1 - b.x0) / 2 + slack;
      const ry = (b.y1 - b.y0) / 2 + slack;
      const c = itemCentre(it);
      if (((pt.x - c.x) / rx) ** 2 + ((pt.y - c.y) / ry) ** 2 <= 1) return i;
    } else {
      // An emoji is found within the box it is drawn in, a little tighter than the box the crop test uses.
      const shrink = it.kind === 'emoji' ? (it.size * (EMOJI_REACH - 0.55)) : 0;
      if (pt.x >= b.x0 + shrink - slack && pt.x <= b.x1 - shrink + slack && pt.y >= b.y0 + shrink - slack && pt.y <= b.y1 - shrink + slack) return i;
    }
  }
  return -1;
}

function onHidePointerDown(ev: PointerEvent): void {
  const entry = current();
  if (!entry || state.hide.tool !== 'hide' || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  ev.preventDefault();
  const layer = $('hide-layer');
  layer.focus({ preventScroll: true });
  try { layer.setPointerCapture(ev.pointerId); } catch { /* capture is a nicety */ }
  hidePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  const h = state.hide;
  if (hidePointers.size >= 2) {
    // A second finger turns whatever the first began into a pinch on the selected item, or
    // into nothing: a half-drawn shape or stroke is dropped.
    if (hideGesture && hideGesture.type === 'pinch') return;
    // A part that was already dragged stays where it is, so the old result must go now: the
    // pinch that replaces the drag may change nothing more.
    if (hideGesture && hideGesture.type === 'move' && hideGesture.moved) hideChanged();
    h.draft = null;
    const it = h.items[h.selected];
    const [a, b] = [...hidePointers.keys()];
    const pa = hidePointers.get(a) as Pt;
    const pb = hidePointers.get(b) as Pt;
    if (isShape(it)) hideGesture = { type: 'pinch', ids: [a, b], index: h.selected, base: cloneItem(it), d0: Math.max(1, Math.hypot(pa.x - pb.x, pa.y - pb.y)), changed: false };
    else hideGesture = { type: 'wait' };
    redrawHide();
    return;
  }
  const at = picturePoint(ev);
  if (!at) return;
  if (h.kind === 'brush') {
    const width = (h.brush / 100) * shortSide(entry);
    hideGesture = { type: 'stroke', id: ev.pointerId, points: [at.pt], width, colour: h.colour };
    h.draft = { kind: 'stroke', points: [at.pt], width, colour: h.colour };
    redrawHide();
    return;
  }
  const hit = hideHit(at.pt, 8 * at.k);
  if (hit >= 0) {
    hideSelect(hit);
    hideGesture = { type: 'move', id: ev.pointerId, index: hit, start: at.pt, base: cloneItem(h.items[hit]), moved: false };
    return;
  }
  if (h.kind === 'emoji') {
    hideGesture = { type: 'tap', id: ev.pointerId, at: at.pt, startClient: { x: ev.clientX, y: ev.clientY } };
    return;
  }
  hideGesture = { type: 'draw', id: ev.pointerId, kind: h.kind, start: at.pt, startClient: { x: ev.clientX, y: ev.clientY }, cur: at.pt, moved: false };
}

function onHidePointerMove(ev: PointerEvent): void {
  const mine = hidePointers.get(ev.pointerId);
  const g = hideGesture;
  const entry = current();
  if (!mine || !g || !entry) return;
  mine.x = ev.clientX;
  mine.y = ev.clientY;
  if (g.type === 'wait') return;
  ev.preventDefault();
  const h = state.hide;
  if (g.type === 'pinch') {
    const pa = hidePointers.get(g.ids[0]);
    const pb = hidePointers.get(g.ids[1]);
    const it = h.items[g.index];
    if (!pa || !pb || !isShape(it) || !isShape(g.base)) return;
    const lim = sizeLimitsPx(entry);
    const px = clamp(itemPx(g.base) * (Math.hypot(pa.x - pb.x, pa.y - pb.y) / g.d0), lim.min, Math.max(lim.max, itemPx(g.base)));
    if (!g.changed) {
      hideUndoPush();
      g.changed = true;
    }
    const next = cloneItem(g.base);
    if (isShape(next)) {
      setItemPx(next, px);
      h.items[g.index] = next;
      h.size = clamp(Math.round(pctOfShort(entry, px)), HIDE_SIZE.min, HIDE_SIZE.max);
    }
    refreshHideUi();
    return;
  }
  if (g.id !== ev.pointerId) return;
  const at = picturePoint(ev);
  if (!at) return;
  if (g.type === 'stroke') {
    const last = g.points[g.points.length - 1];
    // About one screen pixel apart is plenty for a smooth line.
    if (Math.hypot(at.pt.x - last.x, at.pt.y - last.y) >= at.k && g.points.length < 20000) {
      g.points.push(at.pt);
      redrawHide();
    }
  } else if (g.type === 'move') {
    // A touch that moves a few pixels is still a tap that selects.
    if (!g.moved && Math.hypot(at.pt.x - g.start.x, at.pt.y - g.start.y) < 4 * at.k) return;
    if (!g.moved) {
      g.moved = true;
      hideUndoPush();
    }
    const base = cloneItem(g.base);
    if (isShape(base)) {
      const c = itemCentre(base);
      moveItemTo(base, { x: c.x + (at.pt.x - g.start.x), y: c.y + (at.pt.y - g.start.y) });
      h.items[g.index] = base;
    }
    refreshHideUi();
  } else if (g.type === 'draw') {
    g.cur = at.pt;
    if (!g.moved && Math.hypot(ev.clientX - g.startClient.x, ev.clientY - g.startClient.y) < 8) return;
    g.moved = true;
    const x = Math.min(g.start.x, at.pt.x);
    const y = Math.min(g.start.y, at.pt.y);
    h.draft = { kind: g.kind, x, y, w: Math.abs(at.pt.x - g.start.x), h: Math.abs(at.pt.y - g.start.y), colour: h.colour };
    redrawHide();
  }
}

function onHidePointerUp(ev: PointerEvent): void {
  if (!hidePointers.has(ev.pointerId)) return;
  hidePointers.delete(ev.pointerId);
  try { $('hide-layer').releasePointerCapture(ev.pointerId); } catch { /* already released */ }
  const g = hideGesture;
  const entry = current();
  if (!g || !entry) return;
  const h = state.hide;
  const cancelled = ev.type === 'pointercancel';
  if (g.type === 'wait') {
    if (!hidePointers.size) hideGesture = null;
    return;
  }
  if (g.type === 'pinch') {
    if (!g.ids.includes(ev.pointerId)) return;
    // The finger left on the picture does nothing more until it too is lifted.
    hideGesture = hidePointers.size ? { type: 'wait' } : null;
    if (g.changed) {
      hideChanged();
      hideAnnounceLater();
    }
    return;
  }
  if (g.id !== ev.pointerId) return;
  hideGesture = null;
  h.draft = null;
  if (cancelled) {
    // The system took the touch away (a swipe from the edge, a call). A drag that had moved a
    // part puts it back, with its undo step, so the part is where the old result has it.
    if (g.type === 'move' && g.moved) {
      h.items[g.index] = g.base;
      h.undo.pop();
      undoTag = '';
      refreshHideUi();
    } else {
      redrawHide();
    }
    return;
  }
  const at = picturePoint(ev);
  if (g.type === 'move') {
    if (g.moved) {
      hideChanged();
      hideAnnounceLater();
    }
  } else if (g.type === 'stroke') {
    hideAdd({ kind: 'stroke', points: g.points, width: g.width, colour: g.colour });
    hideAnnounceLater();
  } else if (g.type === 'tap') {
    // A drag that began on empty picture is not a tap: it adds nothing (a person who missed the
    // emoji they meant to move does not get a new one).
    const dragged = Math.hypot(ev.clientX - g.startClient.x, ev.clientY - g.startClient.y) >= 8;
    const item = dragged ? null : itemAt(g.at);
    if (item) {
      hideAdd(item);
      hideAnnounceLater();
    } else {
      refreshHideUi();
    }
  } else if (g.type === 'draw') {
    const span = { w: Math.abs(g.cur.x - g.start.x), h: Math.abs(g.cur.y - g.start.y) };
    // A drag of a few pixels or less is a tap: an item of the current size, centred there.
    if (g.moved && span.w >= 2 && span.h >= 2) {
      hideAdd({ kind: g.kind, x: Math.min(g.start.x, g.cur.x), y: Math.min(g.start.y, g.cur.y), w: span.w, h: span.h, colour: h.colour });
      h.size = clamp(Math.round(pctOfShort(entry, Math.max(span.w, span.h))), HIDE_SIZE.min, HIDE_SIZE.max);
      refreshHideUi();
    } else {
      const item = itemAt(at ? at.pt : g.start);
      if (item) hideAdd(item);
    }
    hideAnnounceLater();
  }
}

// The keys on the hide layer: the arrows move the selected shape or emoji by 1 per cent of
// the long side, Shift with the arrows resizes it by the same step, Delete removes it. The
// new place or size is read out once the keys stop, as the crop frame does.
function onHideKey(ev: KeyboardEvent): void {
  const entry = current();
  const h = state.hide;
  if (!entry || h.tool !== 'hide') return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    if (h.selected < 0) return;
    ev.preventDefault();
    hideDelete(h.selected);
    return;
  }
  const keys: Record<string, [number, number] | undefined> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const move = keys[ev.key];
  if (!move) return;
  ev.preventDefault();
  const it = h.items[h.selected];
  if (!isShape(it)) return;
  const step = Math.max(1, Math.round(Math.max(entry.w, entry.h) / 100));
  const [mx, my] = move;
  hideUndoPush(`key:${h.selected}:${ev.shiftKey ? 'size' : 'move'}`);
  if (!ev.shiftKey) {
    const c = itemCentre(it);
    moveItemTo(it, { x: c.x + mx * step, y: c.y + my * step });
  } else {
    const lim = sizeLimitsPx(entry);
    const grow = mx > 0 || my > 0 ? 1 : -1;
    const px = clamp(itemPx(it) + grow * step, lim.min, Math.max(lim.max, itemPx(it)));
    setItemPx(it, px);
    h.size = clamp(Math.round(pctOfShort(entry, px)), HIDE_SIZE.min, HIDE_SIZE.max);
  }
  hideChanged();
  hideAnnounceLater();
}

// A new colour is for the next part and for the selected shape or stroke, as Size is: a person
// who adds a square and then presses White expects that square to turn white. An emoji has
// its own colours, so it is left as it is.
function hideSetColour(colour: string): void {
  const h = state.hide;
  h.colour = colour;
  const it = h.items[h.selected];
  if (it && it.kind !== 'emoji' && it.colour !== colour) {
    hideUndoPush(`colour:${h.selected}`);
    it.colour = colour;
    hideChanged();
    hideAnnounceLater();
  } else {
    refreshHideUi();
  }
}

function wireHideTool(): void {
  $('edit-toggle').addEventListener('change', (ev) => setEditOn((ev.target as HTMLInputElement).checked));
  $('edit-tools').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('[data-tool]') as HTMLElement | null);
    if (btn) setTool(btn.dataset.tool === 'hide' ? 'hide' : 'crop');
  });
  $('hide-kinds').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('[data-kind]') as HTMLElement | null);
    if (!btn) return;
    state.hide.kind = (['rect', 'ellipse', 'emoji', 'brush'].includes(btn.dataset.kind as string) ? btn.dataset.kind : 'rect') as HideKind;
    refreshHideUi();
  });
  $('hide-swatches').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('[data-colour]') as HTMLElement | null);
    const colour = btn ? cleanColour(btn.dataset.colour) : null;
    if (!colour) return;
    hideSetColour(colour);
  });
  $('hide-colour-input').addEventListener('input', (ev) => {
    const colour = cleanColour((ev.target as HTMLInputElement).value);
    if (!colour) return;
    hideSetColour(colour);
  });
  $('hide-emoji').addEventListener('input', () => {
    currentEmoji();
  });
  $('hide-emoji-picks').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('[data-emoji]') as HTMLElement | null);
    if (!btn) return;
    $('hide-emoji').value = btn.dataset.emoji as string;
    currentEmoji();
  });
  $('hide-size').addEventListener('input', () => {
    const entry = current();
    const h = state.hide;
    const v = Number($('hide-size').value);
    if (!entry || !Number.isFinite(v)) return;
    if (h.kind === 'brush') {
      h.brush = v;
      refreshHideUi();
      return;
    }
    h.size = v;
    const it = h.items[h.selected];
    if (isShape(it)) {
      hideUndoPush(`slider:${h.selected}`);
      setItemPx(it, (v / 100) * shortSide(entry));
      hideChanged();
    } else {
      refreshHideUi();
    }
  });
  $('hide-add').addEventListener('click', hideAddCentre);
  $('hide-undo').addEventListener('click', hideUndo);
  $('hide-clear').addEventListener('click', hideClearAll);
  $('hide-list').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('button[data-act]') as HTMLButtonElement | null);
    if (!btn) return;
    const index = Number(btn.dataset.index);
    if (btn.dataset.act === 'select') {
      hideSelect(index);
      // The arrow keys act on the hide layer, so the focus goes there, as after Add in the centre.
      announce($('hide-readout').textContent);
      $('hide-layer').focus({ preventScroll: true });
    } else {
      hideDelete(index);
      // The row is gone; the focus goes to the same place in the list, or to Add in the centre.
      const next = $('hide-list').querySelector(`button[data-act="select"][data-index="${Math.min(index, state.hide.items.length - 1)}"]`) as HTMLElement | null;
      if (next) next.focus();
      else {
        // Add in the centre is off for the brush, so it is tried, not assumed.
        const add = $('hide-add');
        if (add.disabled) $('hide-layer').focus({ preventScroll: true });
        else add.focus();
      }
    }
  });
  const layer = $('hide-layer');
  layer.addEventListener('pointerdown', onHidePointerDown);
  layer.addEventListener('pointermove', onHidePointerMove);
  layer.addEventListener('pointerup', onHidePointerUp);
  layer.addEventListener('pointercancel', onHidePointerUp);
  layer.addEventListener('keydown', onHideKey);
}

// ---------------------------------------------------------------------------------------
// Starting again

function resetAll() {
  state.loadToken += 1;
  clearResults();
  for (const e of state.entries) if (e.bitmap) e.bitmap.close();
  state.entries = [];
  state.rows = [];
  state.selected = new Set();
  resetEditState();
  $('meta-groups').replaceChildren();
  $('select-count').textContent = '';
  $('workspace').hidden = true;
  $('pick-card').classList.remove('is-loaded');
  $('go-stale').hidden = true;
  $('go-nothing').hidden = true;
  setColourNote(false);
  if (!state.busy) $('go-btn').textContent = goLabel();
  $('choose-btn').textContent = 'Choose pictures';
  for (const btn of (document.querySelectorAll('#crop-ratios [data-ratio]') as NodeListOf<HTMLElement>)) btn.setAttribute('aria-pressed', String(btn.dataset.ratio === 'free'));
}

// ---------------------------------------------------------------------------------------
// Take a photo (1.1.0)
//
// The button is made here, not written in the page, for the same reason as the Share
// block: in the Android app it is marked data-app and opens the app's own camera through
// window.MSAndroid.takePhoto; everywhere else it is marked data-web-only, so an app whose
// WebView is too old for the bridge still hides it. On the website it is offered only on
// phones and tablets (a coarse pointer and no hover), where the capture input opens the
// camera app; laptops and desktops, touch screens or not, get no button. Inside the app the
// capture input is never clicked, so it can never reach a camera from there.

function appCamera() {
  const a = window.MSAndroid;
  return a && typeof a.takePhoto === 'function' ? a : null;
}

function setUpCamera() {
  const app = appCamera();
  if (!app && !matchMedia('(pointer: coarse) and (hover: none)').matches) return;
  const btn = h('button', { type: 'button', class: 'btn btn-secondary', id: 'camera-btn', dataset: app ? { app: '' } : { webOnly: '' } }, CAMERA_BUTTON);
  $('pick-actions').append(btn);

  if (!app) {
    const input = $('camera-input');
    btn.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      // A file input always has a file list.
      const files = [...(input.files as FileList)];
      input.value = '';
      loadFiles(files);
    });
    return;
  }

  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    let ok = false;
    try {
      ok = (await app.takePhoto()) === true;
    } catch {
      ok = false;
    }
    btn.disabled = false;
    // Closed, refused or failed: the page is as it was, with the focus back on the button.
    // A photo on its way moves the focus to its result when it arrives.
    if (!ok) btn.focus();
  });
  window.addEventListener('msandroid:photo', (ev) => {
    const file = ev.detail && ev.detail.file;
    if (!(file instanceof File)) return;
    loadFiles([file], { camera: true });
  });
}

// ---------------------------------------------------------------------------------------
// Wiring

function gateOpen() {
  return !!document.querySelector('.sb-gate-overlay');
}

function init() {
  canEncodeWebp().then((ok) => { webpKnown = ok; });

  const input = $('file-input');
  $('choose-btn').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const files = [...(input.files as FileList)];
    input.value = '';
    loadFiles(files);
  });

  // Dropping anywhere on the page loads the pictures, so a near miss never makes the
  // browser leave the page to show the file instead.
  const zone = $('drop-zone');
  let depth = 0;
  const hasFiles = (ev: DragEvent) => [...(ev.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (ev) => {
    if (!hasFiles(ev)) return;
    depth += 1;
    zone.classList.add('is-over');
  });
  window.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (!depth) zone.classList.remove('is-over');
  });
  window.addEventListener('dragover', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault();
    // hasFiles() found files in it, so the transfer is there.
    (ev.dataTransfer as DataTransfer).dropEffect = gateOpen() ? 'none' : 'copy';
  });
  window.addEventListener('drop', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault();
    depth = 0;
    zone.classList.remove('is-over');
    if (gateOpen() || state.busy) return;
    loadFiles((ev.dataTransfer as DataTransfer).files);
  });

  $('reset-btn').addEventListener('click', () => {
    resetAll();
    // Starting again also brings the size and format back to their defaults.
    (document.querySelector('input[name="resize"][value="none"]') as HTMLInputElement).checked = true;
    $('format-select').value = 'same';
    $('background-input').value = '#ffffff';
    showPickErrors([]);
    announce('Cleared. Choose pictures to start again.');
    $('choose-btn').focus();
  });

  $('meta-groups').addEventListener('change', (ev) => {
    const all = ((ev.target as Element).closest('.ms-tier-check') as HTMLInputElement | null);
    if (all) {
      // A half-ticked box becomes ticked when pressed, so a press ticks the whole tier.
      for (const r of state.rows) {
        if (r.tier !== all.dataset.tier) continue;
        if (all.checked) state.selected.add(r.id);
        else state.selected.delete(r.id);
      }
      syncSelectionUi();
      choicesChanged();
      announce($('select-count').textContent);
      return;
    }
    const box = ((ev.target as Element).closest('.ms-check') as HTMLInputElement | null);
    if (!box) return;
    // renderItem gives every tick box the id of its detail.
    if (box.checked) state.selected.add(box.dataset.id as string);
    else state.selected.delete(box.dataset.id as string);
    syncSelectionUi();
    choicesChanged();
  });
  $('meta-groups').addEventListener('click', (ev) => {
    const toggle = ((ev.target as Element).closest('.ms-tier-toggle') as HTMLButtonElement | null);
    if (!toggle) return;
    setTierOpen(toggle.dataset.tier, toggle.getAttribute('aria-expanded') !== 'true');
  });

  wireHideTool();
  $('crop-toggle').addEventListener('change', (ev) => setCropOn((ev.target as HTMLInputElement).checked));
  $('crop-ratios').addEventListener('click', (ev) => {
    const btn = ((ev.target as Element).closest('[data-ratio]') as HTMLElement | null);
    if (!btn) return;
    applyRatio(btn.dataset.ratio as string);
    choicesChanged();
  });
  const layer = $('crop-layer');
  layer.addEventListener('pointerdown', onCropPointerDown);
  layer.addEventListener('pointermove', onCropPointerMove);
  layer.addEventListener('pointerup', onCropPointerUp);
  layer.addEventListener('pointercancel', onCropPointerUp);
  $('crop-box').addEventListener('keydown', onCropKey);

  // The file name sits in this card too, but a new name changes no picture: it only
  // renames the file to save (below), so it never clears the new file.
  const editCard = $('edit-card');
  const isName = (ev: Event) => (ev.target as Element).id === 'name-input';
  editCard.addEventListener('change', (ev) => {
    if (!isName(ev)) choicesChanged();
  });
  editCard.addEventListener('input', (ev) => {
    if (isName(ev)) return;
    // Typing in a size field picks its option, so the number typed is the one used.
    const field = (ev.target as Element).closest('.ms-radio-row')?.querySelector('input[type="radio"]');
    if (field && (ev.target as HTMLInputElement | HTMLSelectElement).type === 'text') (field as HTMLInputElement).checked = true;
    choicesChanged();
  });

  $('name-input').addEventListener('input', () => {
    renameResults();
    refreshDerived();
  });
  $('go-btn').addEventListener('click', run);
  setUpCamera();

  if (typeof ResizeObserver === 'function') new ResizeObserver(() => layoutStage()).observe($('preview-wrap'));
  window.addEventListener('resize', layoutStage);
}

init();
