/*! app.js is compiled from ts/app.ts by tools/build-ts.sh, which leaves out every comment but
    this one: the explanations are in the source. Edit the TypeScript, never the .js: the build
    refuses to overwrite a hand edit, and its check mode fails on one. */
import { GROUPS, TIERS, buildExif, detectFormat, insertExif, inspect, privacyWord, scrub } from './src/scrub-core.js?v=ede06fae';
import { EMOJI_REACH, cleanColour, hideItemBounds, hideItemTouches, holdsPicture, isOneEmoji } from './src/hide.js?v=2b34555f';
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp', heic: 'heic' };
const FORMAT_NAME = { jpeg: 'JPEG', png: 'PNG', webp: 'WebP', heic: 'HEIC' };
const TIER_ORDER = ['red', 'amber', 'green'];
const TIER_RANK = { red: 0, amber: 1, green: 2 };
const TIER_WORD = { red: 'Red', amber: 'Amber', green: 'Green' };
const GROUP_RANK = Object.fromEntries(GROUPS.map((g, i) => [g.id, i]));
const GROUP_LABEL = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]));
const DEFAULT_TIERS = new Set(['red']);
const GAIN_MAP_ID = 'jpeg:trailing:gain-map';
const HEIC_GAIN_MAP_ID = 'heic:gain-map';
const GAIN_MAP_IDS = new Set([GAIN_MAP_ID, HEIC_GAIN_MAP_ID]);
const GAIN_MAP_OWN = new Set([GAIN_MAP_ID, HEIC_GAIN_MAP_ID, 'xmp:gainmap', 'exif:apple-hdr']);
const COLOUR_LOSS_IDS = new Set(['icc:profile', 'png:colour', `${GAIN_MAP_ID}:colour`, ...GAIN_MAP_OWN]);
const COLOUR_NOTE_TEXT = 'Colours may look a little duller and bright areas less vivid on HDR screens.';
const PRIVACY = {
    public: { tier: 'amber', text: 'Safe to share publicly: location, serial numbers, names, captions and the hidden preview are gone. Dates and device details may remain; check them under Amber.' },
    minimal: { tier: 'green', text: 'Only technical data left: rotation, colour, size and exposure.' },
    clean: { tier: 'green', text: 'No metadata left at all.' },
    custom: { tier: 'red', text: 'Your own selection. Check the list of what remains.' },
};
const CUSTOM_WARNING = 'Not recommended for public sharing.';
const GAIN_MAP_KEPT_NOTE = 'The HDR gain map stays, so the photo keeps its brightness on HDR screens. Tick HDR gain map under Amber for a minimal file.';
const SHARE_WARNING_TEXT = 'Once it is online, you cannot take it back. Your device will open the app you choose.';
const SHARE_FAILED = 'The file could not be shared. Save it and share it from your device instead.';
const COPY_DONE = 'Copied. The image is on your clipboard without its file details. Once you paste it online, you cannot take it back.';
const COPY_DONE_APP = 'Copied. You can paste it for the next 2 minutes.';
const COPY_EXPIRED_APP = 'The copy has expired. Tap Copy image again to paste it.';
const COPY_FAILED = 'The image could not be copied. Save it instead.';
const CAMERA_BUTTON = 'Take a photo';
const CAMERA_NOTE = 'Taken in MetadataScrubber: made without a location or device details.';
const CAMERA_DONE = 'Photo taken. No metadata in it. It is ready to save or share.';
const CAMERA_IDLE = 'This photo is already your new file, below. To make another version, edit, resize or change the format first.';
const RATIOS = { free: null, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '1.91:1': 1.91 };
const RESAVE_QUALITY = { jpeg: 0.92, webp: 0.9 };
const SIZE_QUALITY = 0.85;
const CLOSE_ENOUGH = 0.97;
const QUALITY_STEPS = [0.8, 0.75, 0.7];
const FLOOR_EDGE = 1280;
const TARGET_SHARE = 0.95;
const MIN_EDGE = 16;
const PREVIEW_LONG_EDGE = 1600;
const THUMB_EDGE = 72;
const SAFE_CANVAS_AREA = 16777216;
const ROTATION_ID = /^exif:orientation(?::\d+)?$/;
const HEIC_NO_PREVIEW = 'Preview is not available for HEIC in this browser. Removing metadata still works; editing, resizing and changing format do not.';
const OTHER_NO_PREVIEW = 'This browser could not open the picture itself, so there is no preview. Removing metadata still works; editing, resizing and changing format do not.';
const DAMAGED_NO_PREVIEW = 'This picture looks damaged or only partly saved, so this browser cannot show it. Removing metadata still works; editing, resizing and changing format do not.';
const RESAVE_LINE = 'Cropping, hiding parts, resizing or changing format re-saves the picture.';
const HIDE_SIZE = { min: 2, max: 100, start: 20, step: 1 };
const HIDE_BRUSH = { min: 0.5, max: 20, start: 4, step: 0.5 };
const HIDE_COLOURS = { '#000000': 'Black', '#ffffff': 'White', '#808080': 'Grey' };
const HIDE_EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Twemoji Mozilla", sans-serif';
const HIDE_KIND_NAME = { rect: 'Square', ellipse: 'Circle', emoji: 'Emoji', stroke: 'Brush stroke' };
const EMOJI_MESSAGE = 'Type or paste one emoji.';
const EMOJI_NOT_DRAWN = 'This device has no picture for that emoji. Choose another one.';
const HIDE_UNDO_LIMIT = 60;
const PROBE_SAMPLES = 2500;
const PROBE_ERODE = 2;
const PROBE_FAR = 96;
const PROBE_TOLERANCE = {
    png: { solid: 2, emoji: 2 },
    jpeg: { solid: 20, emoji: 32 },
    webp: { solid: 20, emoji: 32 },
};
const PROBE_FAR_SHARE = 0.01;
const EMOJI_BLANK_MIN_PX = 4;
const EMOJI_CHECK_MIN_PX = 24;
const HIDE_EMOJI_BLANK = 'An emoji in the picture could not be drawn on this device, so the new file is not offered. Delete that emoji or choose another one.';
const HIDE_CHECK_FAILED = 'The hidden parts could not be confirmed in the new file, so it is not offered. Try again, or choose PNG.';
const ORIENT_TEST_TIFF = new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
const $ = ((id) => document.getElementById(id));
function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
        if (value === undefined || value === null || value === false)
            continue;
        if (key === 'class')
            node.className = value;
        else if (key === 'text')
            node.textContent = value;
        else if (key === 'dataset')
            Object.assign(node.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function')
            node.addEventListener(key.slice(2), value);
        else
            node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const kid of kids.flat(Infinity)) {
        if (kid === null || kid === undefined || kid === false)
            continue;
        node.append(kid instanceof Node ? kid : String(kid));
    }
    return node;
}
const intFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const fmtInt = (n) => intFormat.format(Math.round(n));
const fmtDims = (w, h) => `${fmtInt(w)} × ${fmtInt(h)} pixels`;
function fmtBytes(n) {
    if (n < 1000)
        return `${fmtInt(n)} bytes`;
    const unit = n < 1e6 ? ['KB', 1e3] : ['MB', 1e6];
    const v = n / unit[1];
    const digits = v < 10 ? 1 : 0;
    return `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(v)} ${unit[0]}`;
}
const plural = (n, one, many) => `${fmtInt(n)} ${n === 1 ? one : many}`;
function listText(words) {
    if (words.length <= 1)
        return words.join('');
    return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
function parseNumber(text) {
    let t = String(text || '').trim()
        .replace(/[\s\u00a0\u202f]/g, '')
        .replace(/\u2212/g, '-')
        .replace(/(%|[a-z]+)$/i, '');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t))
        t = t.replace(/,/g, '');
    else
        t = t.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t))
        return NaN;
    return parseFloat(t);
}
function announce(text) {
    const node = $('announcer');
    node.textContent = '';
    setTimeout(() => { node.textContent = text; }, 60);
}
const canvasBlob = (canvas, type, quality) => new Promise((resolve) => {
    try {
        canvas.toBlob(resolve, type, quality);
    }
    catch {
        resolve(null);
    }
});
function releaseCanvas(canvas) {
    canvas.width = 0;
    canvas.height = 0;
}
let webpSupport = null;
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
const orientationTests = {};
function decodeAppliesRotation(format) {
    if (!(format in orientationTests)) {
        orientationTests[format] = (async () => {
            try {
                const c = document.createElement('canvas');
                c.width = 2;
                c.height = 1;
                const ctx = c.getContext('2d');
                ctx.fillStyle = '#808080';
                ctx.fillRect(0, 0, 2, 1);
                const blob = await canvasBlob(c, MIME[format], 0.9);
                releaseCanvas(c);
                if (!blob || blob.type !== MIME[format])
                    return null;
                const tagged = insertExif(new Uint8Array(await blob.arrayBuffer()), format, ORIENT_TEST_TIFF);
                const bmp = await createImageBitmap(new Blob([tagged], { type: MIME[format] }));
                const turned = bmp.width === 1 && bmp.height === 2;
                bmp.close();
                return turned;
            }
            catch {
                return null;
            }
        })();
    }
    return orientationTests[format];
}
function newHideState() {
    return {
        tool: 'crop',
        kind: 'rect',
        colour: '#000000',
        emoji: '🙂',
        size: HIDE_SIZE.start,
        brush: HIDE_BRUSH.start,
        items: [],
        selected: -1,
        undo: [],
        draft: null,
    };
}
const state = {
    entries: [],
    rows: [],
    selected: new Set(),
    crop: { on: false, ratio: 'free', rect: null },
    edit: { on: false },
    hide: newHideState(),
    results: [],
    urls: [],
    busy: false,
    loadToken: 0,
    choiceVersion: 0,
};
const single = () => state.entries.length === 1;
const current = () => (single() ? state.entries[0] : null);
const goLabel = () => (state.entries.length > 1 ? 'Prepare pictures' : 'Prepare picture');
async function loadFiles(fileList, { camera = false } = {}) {
    const files = [...fileList].filter((f) => f && typeof f.arrayBuffer === 'function');
    if (!files.length)
        return;
    resetAll();
    const token = ++state.loadToken;
    const errors = [];
    const entries = [];
    announce(files.length === 1 ? 'Reading the picture.' : `Reading ${files.length} pictures.`);
    for (const file of files) {
        let bytes;
        try {
            bytes = new Uint8Array(await file.arrayBuffer());
        }
        catch {
            errors.push(`"${file.name}" could not be opened.`);
            continue;
        }
        if (token !== state.loadToken)
            return;
        const format = detectFormat(bytes);
        if (!format) {
            errors.push(`"${file.name}" is not a JPEG, PNG, WebP or HEIC picture, so it cannot be cleaned here.`);
            continue;
        }
        let info;
        try {
            info = await inspect(bytes);
        }
        catch {
            errors.push(`"${file.name}" could not be read. It may be damaged or only partly saved.`);
            continue;
        }
        if (token !== state.loadToken)
            return;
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
            if (entry.bitmap)
                entry.bitmap.close();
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
    if (matchMedia('(max-width: 879px)').matches)
        $('workspace').scrollIntoView({ behavior: 'instant', block: 'start' });
    const ticked = state.selected.size;
    const found = state.rows.length;
    const what = entries.length === 1 ? 'Picture loaded.' : `${entries.length} pictures loaded.`;
    const tickedText = ticked
        ? `${fmtInt(ticked)} of them ${ticked === 1 ? 'is' : 'are'} red and ticked for removal.`
        : state.rows.some((row) => row.tier === 'red')
            ? 'Nothing is ticked: the red details belong to the HDR gain map, which is kept.'
            : 'None of them is red, so nothing is ticked.';
    announce(found
        ? `${what} ${plural(found, 'metadata detail', 'metadata details')} found. ${tickedText}`
        : `${what} No metadata found.`);
}
function cameraClean(entry) {
    const info = entry.info;
    return entry.format === 'jpeg' && info.format === 'jpeg' && info.items.length === 0 && info.warnings.length === 0 && !info.normalise;
}
function showCameraResult(entry) {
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
async function prepareEntry(entry, keepBitmap) {
    const { info } = entry;
    const o = info.orientation || 1;
    const sideways = o >= 5;
    let bitmap = null;
    try {
        bitmap = await createImageBitmap(entry.file);
    }
    catch {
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
    }
    else {
        let turned = await decodeAppliesRotation(entry.format);
        const square = info.width === info.height;
        if (sideways && !square && info.width && info.height) {
            turned = bitmap.width === info.height && bitmap.height === info.width;
        }
        else if (turned === null) {
            turned = false;
        }
        entry.turned = turned;
    }
    entry.w = entry.turned || !sideways ? bitmap.width : bitmap.height;
    entry.h = entry.turned || !sideways ? bitmap.height : bitmap.width;
    if (keepBitmap) {
        entry.bitmap = bitmap;
    }
    else {
        entry.thumb = drawThumb(entry, bitmap);
        bitmap.close();
    }
}
async function getBitmap(entry) {
    if (entry.bitmap)
        return { bitmap: entry.bitmap, owned: false };
    const bitmap = await createImageBitmap(entry.file);
    return { bitmap, owned: true };
}
function orientMatrix(o, w, h) {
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
function drawRegion(ctx, entry, bitmap, region, tw, th) {
    const sx = tw / region.w;
    const sy = th / region.h;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(sx, 0, 0, sy, -region.x * sx, -region.y * sy);
    const o = entry.info.orientation || 1;
    if (!entry.turned && o !== 1)
        ctx.transform(...orientMatrix(o, bitmap.width, bitmap.height));
    ctx.drawImage(bitmap, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function fullRegion(entry) {
    return { x: 0, y: 0, w: entry.w, h: entry.h };
}
function fitSize(w, h, longEdge) {
    const s = Math.min(1, longEdge / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}
function drawThumb(entry, bitmap) {
    const size = fitSize(entry.w, entry.h, THUMB_EDGE * 2);
    const canvas = h('canvas', { class: 'ms-thumb', width: size.w, height: size.h, 'aria-hidden': 'true' });
    const ctx = canvas.getContext('2d');
    if (ctx)
        drawRegion(ctx, entry, bitmap, fullRegion(entry), size.w, size.h);
    return canvas;
}
function mergeRows(entries) {
    const rows = new Map();
    for (const entry of entries) {
        for (const item of entry.info.items) {
            let row = rows.get(item.id);
            if (!row) {
                row = { id: item.id, group: item.group, tier: item.tier, label: item.label, value: item.value, source: item.source, note: item.note, count: 0, values: new Set() };
                rows.set(item.id, row);
            }
            row.count += 1;
            row.values.add(item.value);
            if (TIER_RANK[item.tier] < TIER_RANK[row.tier])
                row.tier = item.tier;
        }
    }
    return [...rows.values()];
}
function defaultIds() {
    const hdr = hdrKept();
    return new Set(state.rows.filter((row) => DEFAULT_TIERS.has(row.tier)
        && !(hdr && GAIN_MAP_OWN.has(row.id))).map((row) => row.id));
}
function hdrKept() {
    return state.rows.some((row) => GAIN_MAP_IDS.has(row.id) && row.tier === 'amber');
}
function showPickErrors(errors) {
    const box = $('pick-errors');
    box.replaceChildren();
    if (!errors.length) {
        box.hidden = true;
        return;
    }
    box.hidden = false;
    if (errors.length === 1)
        box.append(h('p', { text: errors[0] }));
    else
        box.append(h('ul', { class: 'ms-plain-list' }, errors.map((e) => h('li', { text: e }))));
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
function looksDamaged(entry) {
    return entry.info.warnings.some((w) => /cut short|damaged|ends without/i.test(w)) || entry.info.items.some((it) => /:damaged$/.test(it.id));
}
function fileFacts(entry) {
    return `${FORMAT_NAME[entry.format]}, ${fmtDims(entry.w, entry.h)}, ${fmtBytes(entry.bytes.length)}`;
}
function renderPreview() {
    const stage = $('stage');
    const missing = $('preview-missing');
    const list = $('file-list');
    const entry = current();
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
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, size.w, size.h);
            drawRegion(ctx, entry, entry.bitmap, fullRegion(entry), size.w, size.h);
            canvas.classList.toggle('is-pixelated', size.w < 400 && size.h < 400);
            $('hide-canvas').width = size.w;
            $('hide-canvas').height = size.h;
            layoutStage();
        }
        else {
            stage.hidden = true;
            missing.hidden = false;
            missing.textContent = entry.format === 'heic' ? HEIC_NO_PREVIEW : looksDamaged(entry) ? DAMAGED_NO_PREVIEW : OTHER_NO_PREVIEW;
        }
        $('edit-toggle').closest('label').hidden = !entry.bitmap;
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
        return h('li', { class: 'ms-file' }, thumb, h('div', { class: 'ms-file-text' }, h('p', { class: 'ms-file-name' }, h('span', { class: 'ms-file-number', text: `Picture ${i + 1}: ` }), e.file.name), h('p', { class: 'ms-file-meta', text: `${fileFacts(e)}. ${e.info.items.length ? `${plural(e.info.items.length, 'detail', 'details')}, ${fmtInt(reds)} red.` : 'No metadata.'}` })));
    }));
    $('edit-toggle').closest('label').hidden = true;
    $('edit-multi').hidden = false;
    syncEditUi();
}
function layoutStage() {
    const entry = current();
    const stage = $('stage');
    if (!entry || !entry.bitmap || stage.hidden)
        return;
    const avail = $('preview-wrap').clientWidth || 300;
    const maxH = Math.max(220, Math.round(window.innerHeight * 0.62));
    const s = Math.min(avail / entry.w, maxH / entry.h);
    const w = Math.max(1, Math.floor(entry.w * s));
    const ht = Math.max(1, Math.floor(entry.h * s));
    stage.style.width = `${w}px`;
    stage.style.height = `${ht}px`;
}
function tierBadge(tier) {
    return h('span', { class: 'tier-badge', dataset: { tier }, text: TIER_WORD[tier] });
}
function renderGroups(items, { idPrefix }) {
    const frag = document.createDocumentFragment();
    for (const group of GROUPS) {
        const inGroup = items
            .filter((it) => it.group === group.id)
            .map((it, n) => ({ it, n }))
            .sort((a, b) => (TIER_RANK[a.it.tier] - TIER_RANK[b.it.tier]) || (a.n - b.n))
            .map((x) => x.it);
        if (!inGroup.length)
            continue;
        const titleId = `${idPrefix}-g-${group.id}`;
        const block = h('section', { class: 'ms-group', 'aria-labelledby': titleId }, h('h4', { class: 'ms-group-title', id: titleId, text: group.label }), h('p', { class: 'ms-group-desc', text: group.description }), h('ul', { class: 'ms-items' }, inGroup.map((it, n) => renderItem(it, { pick: false, id: `${idPrefix}-${group.id}-${n}` }))));
        frag.append(block);
    }
    return frag;
}
function renderTiers(items) {
    const frag = document.createDocumentFragment();
    for (const tier of TIER_ORDER) {
        const inTier = items
            .map((it, n) => ({ it, n }))
            .filter((x) => x.it.tier === tier)
            .sort((a, b) => ((GROUP_RANK[a.it.group] ?? 99) - (GROUP_RANK[b.it.group] ?? 99)) || (a.n - b.n))
            .map((x) => x.it);
        if (!inTier.length)
            continue;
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
        }, h('span', { class: 'visually-hidden', text: `${TIER_WORD[tier]} details` }), chevron());
        const block = h('section', { class: 'ms-tier', id: base, role: 'group', dataset: { tier }, 'aria-labelledby': `${base}-name` }, h('div', { class: 'ms-tier-head' }, all, h('div', { class: 'ms-tier-text' }, h('h3', { class: 'ms-tier-title', id: `${base}-title`, 'aria-labelledby': `${base}-name` }, h('label', { for: `${base}-all`, class: 'ms-tier-label' }, tierBadge(tier)), ' ', h('span', { class: 'ms-tier-name', text: `${TIERS[tier].label}.` })), h('span', { class: 'visually-hidden', id: `${base}-name`, 'aria-hidden': 'true', text: `${TIER_WORD[tier]}: ${TIERS[tier].label}.` }), h('span', { class: 'visually-hidden', id: `${base}-every`, text: `Every ${tier} detail.` }), h('p', { class: 'ms-tier-desc', id: `${base}-desc`, text: TIERS[tier].description }), h('p', { class: 'ms-tier-count', id: `${base}-count` })), toggle), h('ul', { class: 'ms-items ms-tier-items', id: `${base}-list`, hidden: !open }, inTier.map((it, n) => renderItem(it, { pick: true, id: `m-${tier}-${n}`, showGroup: mixed }))));
        frag.append(block);
    }
    return frag;
}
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
function setTierOpen(tier, open) {
    const toggle = $(`m-tier-${tier}-toggle`);
    const list = $(`m-tier-${tier}-list`);
    if (!toggle || !list)
        return;
    toggle.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
}
function itemValue(it) {
    if (!it.values || state.entries.length < 2)
        return it.value;
    const where = it.count === state.entries.length ? 'in every picture' : `in ${fmtInt(it.count)} of ${fmtInt(state.entries.length)} pictures`;
    return it.values.size > 1 ? `Differs between pictures, ${where}` : `${it.value} (${where})`;
}
function renderItem(it, { pick, id, showGroup = false }) {
    const value = itemValue(it) || 'Present, but its value cannot be read.';
    const valueEl = value ? h('span', { class: 'ms-item-value', id: `${id}-v`, text: value }) : null;
    const noteEl = it.note ? h('span', { class: 'ms-item-note', id: `${id}-n`, text: it.note }) : null;
    const meta = h('span', { class: 'ms-item-meta', id: `${id}-m` }, showGroup ? h('span', { class: 'ms-group-word', text: GROUP_LABEL[it.group] || it.group }) : null, showGroup ? ' ' : null, tierBadge(it.tier), ' ', h('span', { class: 'ms-source', text: it.source }), h('span', { class: 'visually-hidden', text: `, ${TIERS[it.tier].label}.` }));
    const top = h('span', { class: 'ms-item-top' }, pick ? h('span', { class: 'visually-hidden', id: `${id}-r`, text: 'Remove' }) : null, h('span', { class: 'ms-item-label', id: `${id}-l`, text: it.label }), meta);
    const body = h('span', { class: 'ms-item-body' }, top, valueEl, noteEl);
    if (!pick)
        return h('li', { class: 'ms-item ms-item-static', dataset: { tier: it.tier, id: it.id } }, body);
    const box = h('input', {
        type: 'checkbox', class: 'ms-check', id: `${id}-c`,
        'aria-labelledby': `${id}-r ${id}-l`,
        'aria-describedby': [valueEl && `${id}-v`, noteEl && `${id}-n`, `${id}-m`].filter(Boolean).join(' '),
        dataset: { id: it.id },
    });
    box.checked = state.selected.has(it.id);
    return h('li', { class: 'ms-item-li' }, h('label', { class: `ms-item${box.checked ? ' is-ticked' : ''}`, for: `${id}-c`, dataset: { tier: it.tier } }, box, body));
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
    const warnings = [];
    state.entries.forEach((e, i) => {
        for (const w of e.info.warnings)
            warnings.push(single() ? w : `Picture ${i + 1}: ${w}`);
    });
    const list = $('meta-warnings');
    list.hidden = !warnings.length;
    list.replaceChildren(...warnings.map((w) => h('li', { class: 'ms-note', dataset: { tier: 'amber' }, text: w })));
    syncSelectionUi();
}
function syncSelectionUi() {
    for (const box of document.querySelectorAll('#meta-groups .ms-check')) {
        box.checked = state.selected.has(box.dataset.id);
        box.closest('.ms-item').classList.toggle('is-ticked', box.checked);
    }
    for (const all of document.querySelectorAll('#meta-groups .ms-tier-check')) {
        const tier = all.dataset.tier;
        const rows = state.rows.filter((r) => r.tier === tier);
        const n = rows.filter((r) => state.selected.has(r.id)).length;
        all.checked = rows.length > 0 && n === rows.length;
        all.indeterminate = n > 0 && n < rows.length;
        const count = $(`m-tier-${tier}-count`);
        if (count)
            count.textContent = `${plural(rows.length, 'detail', 'details')}, ${fmtInt(n)} ticked`;
    }
    const total = state.rows.length;
    const ticked = state.rows.filter((r) => state.selected.has(r.id)).length;
    $('select-count').textContent = `${fmtInt(ticked)} of ${plural(total, 'detail', 'details')} ticked for removal.`;
}
function renderEditAvailability() {
    const decodable = state.entries.some((e) => e.decodable);
    const note = $('edit-unavailable');
    const controls = [...document.querySelectorAll('#resize-set input, #resize-set select, #format-select, #background-input')];
    for (const c of controls)
        c.disabled = !decodable;
    $('resize-set').hidden = !decodable;
    $('format-field').hidden = !decodable;
    if (!decodable) {
        note.hidden = false;
        const heic = state.entries.every((e) => e.format === 'heic');
        if (heic && single())
            note.textContent = 'This browser cannot open HEIC pictures, so the size and format cannot be changed here. Removing metadata still works.';
        else if (single())
            note.textContent = 'This browser cannot open this picture, so it can only have its metadata removed. Editing, resizing and changing format do not work here.';
        else
            note.textContent = 'This browser cannot open these pictures, so they can only have their metadata removed. Editing, resizing and changing format do not work here.';
        document.querySelector('input[name="resize"][value="none"]').checked = true;
        $('format-select').value = 'same';
    }
    else {
        note.hidden = true;
    }
}
async function updateFormatOptions() {
    const select = $('format-select');
    const webp = await canEncodeWebp();
    const option = select.querySelector('option[value="webp"]');
    if (!webp && option) {
        if (select.value === 'webp')
            select.value = 'same';
        option.remove();
    }
    const same = select.querySelector('option[value="same"]');
    const entry = current();
    same.textContent = entry ? `Same as the original (${FORMAT_NAME[entry.format]})` : 'Same as each original';
}
function readOptions() {
    const mode = document.querySelector('input[name="resize"]:checked')?.value || 'none';
    const resize = { mode };
    let error = null;
    let field = null;
    if (mode === 'percent') {
        const v = parseNumber($('resize-percent').value);
        if (!(v >= 1 && v <= 100)) {
            error = 'Enter a percentage from 1 to 100.';
            field = 'resize-percent';
        }
        resize.value = v;
    }
    else if (mode === 'edge') {
        const v = Math.round(parseNumber($('resize-edge').value));
        if (!(v >= MIN_EDGE)) {
            error = `Enter a number of pixels, ${MIN_EDGE} or more.`;
            field = 'resize-edge';
        }
        resize.value = v;
    }
    else if (mode === 'size') {
        const text = $('resize-size').value;
        const typed = /kb\s*$/i.test(text) ? 1000 : /mb\s*$/i.test(text) ? 1000000 : 0;
        const v = parseNumber(text);
        const bytes = Math.round(v * (typed || Number($('resize-unit').value)));
        if (!(bytes >= 5000)) {
            error = 'Enter a file size of at least 5 KB.';
            field = 'resize-size';
        }
        resize.bytes = bytes;
    }
    const format = $('format-select').value;
    const background = $('background-input').value || '#ffffff';
    const editing = single() && state.edit.on;
    const cropOn = editing && state.crop.on && !!state.crop.rect;
    return {
        resize, format, background, cropOn, error, field,
        selected: new Set(state.selected),
        cropRect: cropOn ? { ...state.crop.rect } : null,
        hide: editing ? cloneItems(state.hide.items) : [],
    };
}
function cropRegion(entry, opts) {
    if (!opts.cropOn || !opts.cropRect || entry !== current())
        return null;
    const r = opts.cropRect;
    const x = Math.max(0, Math.min(entry.w - 1, Math.round(r.x)));
    const y = Math.max(0, Math.min(entry.h - 1, Math.round(r.y)));
    const w = Math.max(1, Math.min(entry.w - x, Math.round(r.w)));
    const ht = Math.max(1, Math.min(entry.h - y, Math.round(r.h)));
    if (x === 0 && y === 0 && w === entry.w && ht === entry.h)
        return null;
    return { x, y, w, h: ht };
}
function planEntry(entry, opts, webpOk) {
    const info = entry.info;
    const remove = new Set(info.items.filter((it) => opts.selected.has(it.id)).map((it) => it.id));
    const rotationIds = info.items.filter((it) => ROTATION_ID.test(it.id)).map((it) => it.id);
    const warnings = [];
    const notes = [];
    let bake = (info.orientation || 1) !== 1 && rotationIds.some((id) => remove.has(id));
    const crop = cropRegion(entry, opts);
    const region = crop || fullRegion(entry);
    const hideAll = entry === current() ? opts.hide : [];
    const hide = hideAll.filter((it) => hideItemTouches(it, region));
    const hideOutside = hideAll.length - hide.length;
    let scale = 1;
    if (opts.resize.mode === 'percent' && opts.resize.value)
        scale = Math.min(1, opts.resize.value / 100);
    else if (opts.resize.mode === 'edge' && opts.resize.value)
        scale = Math.min(1, opts.resize.value / Math.max(region.w, region.h));
    const outW = Math.max(1, Math.round(region.w * scale));
    const outH = Math.max(1, Math.round(region.h * scale));
    const resized = outW < region.w || outH < region.h;
    const wanted = opts.format === 'same' ? entry.format : opts.format;
    const convert = wanted !== entry.format;
    const sizeLimit = opts.resize.mode === 'size' ? opts.resize.bytes : null;
    if (!entry.decodable) {
        if (bake) {
            for (const id of rotationIds)
                remove.delete(id);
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
function changesNothing(entry, plan) {
    if (plan.remove.size || plan.resave || (entry.info && entry.info.normalise))
        return false;
    return !plan.sizeLimit || entry.bytes.length <= plan.sizeLimit;
}
const nothingToDo = (plans) => plans.every((p, i) => changesNothing(state.entries[i], p));
function nothingMessage(plans) {
    if (state.results[0]?.camera)
        return CAMERA_IDLE;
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
    if (!hasItems)
        facts.push(many ? 'these files have no metadata' : 'this file has no metadata');
    if (fits)
        facts.push(many ? 'the pictures are already under the size limit' : 'the picture is already under the size limit');
    const choose = fits
        ? (many ? 'choose a smaller size or another format' : 'edit the picture, or choose a smaller size or another format')
        : (many ? 'choose a size or format' : 'edit the picture, or choose a size or format');
    const asks = [hasItems ? 'tick something to remove' : null, editable ? choose : null].filter(Boolean).join(', or ');
    if (!facts.length)
        return `Nothing to change yet: ${asks}.`;
    return `Nothing to change yet: ${listText(facts)}. ${asks[0].toUpperCase()}${asks.slice(1)}.`;
}
let webpKnown = true;
function refreshDerived() {
    if (!state.entries.length)
        return;
    const opts = readOptions();
    const err = $('resize-error');
    err.hidden = !opts.error;
    err.textContent = opts.error || '';
    const plans = state.entries.map((e) => planEntry(e, opts, webpKnown));
    const notes = [];
    const fromAlpha = state.entries.some((e) => e.decodable && (e.format === 'png' || e.format === 'webp'));
    $('background-field').hidden = !(fromAlpha && opts.format === 'jpeg');
    if (fromAlpha && opts.format === 'jpeg')
        notes.push('JPEG has no see-through areas, so they are filled with the colour you choose. White is the default.');
    if (opts.format === 'png' && state.entries.some((e) => e.format === 'jpeg'))
        notes.push('PNG makes a photo much larger and does not improve its quality.');
    if (opts.resize.mode === 'size' && plans.some((p) => p.decodable && p.enc === 'png'))
        notes.push('PNG is lossless, so the only way to make the file smaller is to make the picture smaller. Choose JPEG for a much smaller file.');
    if (state.entries.some((e) => e.format === 'heic' && e.decodable) && (opts.format === 'same' || opts.format === 'heic'))
        notes.push('If the picture is re-saved, it becomes a JPEG: browsers cannot save HEIC.');
    const editNotes = $('edit-notes');
    editNotes.hidden = !notes.length;
    editNotes.replaceChildren(...notes.map((n) => h('li', { class: 'ms-note', text: n })));
    const line = $('mode-line');
    const reasons = $('mode-reasons');
    const box = $('mode-box');
    const items = [];
    const anyResave = plans.some((p) => p.resave);
    if (plans.some((p) => p.bake))
        items.push('The rotation setting is being removed, so the picture is turned the right way up in its pixels and re-saved. Without this it would appear on its side.');
    if (plans.some((p) => p.crop)) {
        const p = plans.find((x) => x.crop);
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
        if (single())
            items.push(`Resized to ${fmtDims(plans[0].outW, plans[0].outH)}.`);
        else
            items.push(opts.resize.mode === 'percent' ? `Resized to ${fmtInt(opts.resize.value)} per cent.` : `Resized so the longest side is at most ${fmtInt(opts.resize.value)} pixels.`);
    }
    if (plans.some((p) => p.convert))
        items.push(`Saved as ${FORMAT_NAME[opts.format] || 'a new format'}.`);
    const keptOther = anyResave && state.entries.some((e, i) => plans[i].resave && e.info.items.some((it) => !plans[i].remove.has(it.id) && !it.id.startsWith('exif:') && it.tier !== 'green'));
    if (anyResave)
        items.push(keptOther
            ? 'Only the EXIF details you keep are written back. Other kept details, such as XMP, IPTC and PNG text, are left out, and colours are converted to sRGB, the standard web colour space.'
            : 'Only the EXIF details you keep are written back, and colours are converted to sRGB, the standard web colour space.');
    for (const p of plans)
        for (const w of p.warnings)
            if (!items.includes(w))
                items.push(w);
    if (anyResave) {
        line.textContent = RESAVE_LINE;
        box.dataset.tier = 'amber';
    }
    else if (opts.resize.mode === 'size' && plans.some((p) => p.decodable)) {
        line.textContent = 'Lossless if the file is already under the size limit. If it is not, the picture is re-saved at a smaller size, which is lossy.';
        box.dataset.tier = 'amber';
    }
    else {
        line.textContent = 'Lossless: only the metadata is touched. The picture itself is not re-saved.';
        box.dataset.tier = 'green';
    }
    const idle = nothingToDo(plans);
    if (idle) {
        line.textContent = state.results[0]?.camera
            ? CAMERA_IDLE
            : single()
                ? 'With these choices the new file would be the same as the original.'
                : 'With these choices each new file would be the same as its original.';
        delete box.dataset.tier;
    }
    if (!plans.some((p) => p.remove.size) && state.rows.length && !idle)
        items.unshift('Nothing is ticked, so the new file keeps all its metadata.');
    reasons.hidden = !items.length;
    reasons.replaceChildren(...items.map((t) => h('li', { class: 'ms-note', text: t })));
    const colourLoss = plans.some((p, i) => state.entries[i].info.items.some((it) => it.tier !== 'red' && COLOUR_LOSS_IDS.has(it.id) && p.remove.has(it.id)));
    setColourNote(colourLoss);
    const base = cleanName($('name-input').value);
    if (single()) {
        const p = plans[0];
        const items = state.entries[0].info.items;
        const gainGone = items.some((it) => GAIN_MAP_IDS.has(it.id)) && [...GAIN_MAP_OWN].some((id) => p.remove.has(id));
        const mpfRebuilt = p.remove.has('jpeg:mpf:ids') || p.remove.has('jpeg:mpf:layout');
        const withGainMap = (id) => GAIN_MAP_OWN.has(id) || id.startsWith(`${GAIN_MAP_ID}:`) || id.startsWith(`${HEIC_GAIN_MAP_ID}:`) || id.startsWith('jpeg:mpf:') || id.startsWith('jpeg:isogain:');
        const gone = (id) => p.remove.has(id) || (gainGone && withGainMap(id)) || (id === 'jpeg:mpf:extra' && mpfRebuilt);
        const remaining = items.filter((it) => !gone(it.id));
        const ext = EXT[p.resave || p.sizeLimit ? p.enc : state.entries[0].format];
        $('name-preview').textContent = `Expected name: ${base}.${privacyWord(remaining)}.${ext}. The privacy word is confirmed by reading the new file back.`;
    }
    else {
        $('name-preview').textContent = `Expected names: ${base}-1, ${base}-2 and so on, each followed by its privacy word and file type.`;
    }
    const nothing = $('go-nothing');
    if (!nothing.hidden) {
        if (idle && !opts.error)
            nothing.textContent = nothingMessage(plans);
        else
            nothing.hidden = true;
    }
    $('go-btn').disabled = state.busy;
}
function setColourNote(show) {
    const note = $('colour-note');
    const text = show ? COLOUR_NOTE_TEXT : '';
    if (note.textContent !== text)
        note.textContent = text;
    note.hidden = !show;
}
function cleanName(text) {
    let name = String(text || '')
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[.\s-]+|[.\s]+$/g, '');
    name = name.replace(/\.(jpe?g|png|webp|heic|heif)$/i, '').replace(/\.(public|minimal|clean|custom)$/i, '');
    if (name.length > 80)
        name = name.slice(0, 80).trim();
    return name || 'image';
}
class TooBig extends Error {
    constructor(w, h, fit) {
        super('canvas too large');
        this.w = w;
        this.h = h;
        this.fit = fit;
    }
}
function canvasWorks(w, h) {
    const c = document.createElement('canvas');
    try {
        c.width = w;
        c.height = h;
        if (c.width !== w || c.height !== h)
            return false;
        const ctx = c.getContext('2d');
        if (!ctx)
            return false;
        ctx.fillStyle = '#000';
        ctx.fillRect(w - 1, h - 1, 1, 1);
        return ctx.getImageData(w - 1, h - 1, 1, 1).data[3] === 255;
    }
    catch {
        return false;
    }
    finally {
        releaseCanvas(c);
    }
}
function nearestWorkable(w, h) {
    const limits = [[32767, 268435456], [16384, 268435456], [16384, 16777216], [8192, 16777216], [4096, 4194304], [2048, 4194304]];
    for (const [side, area] of limits) {
        const s = Math.min(1, side / Math.max(w, h), Math.sqrt(area / (w * h))) * 0.999;
        const tw = Math.max(1, Math.floor(w * s));
        const th = Math.max(1, Math.floor(h * s));
        if (canvasWorks(tw, th))
            return { w: tw, h: th };
    }
    return null;
}
function makeCanvas(w, h, readBack = false) {
    if (w * h > SAFE_CANVAS_AREA || w > 16384 || h > 16384) {
        if (!canvasWorks(w, h))
            throw new TooBig(w, h, nearestWorkable(w, h));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: readBack }) || canvas.getContext('2d');
    if (!ctx || canvas.width !== w || canvas.height !== h)
        throw new TooBig(w, h, nearestWorkable(w, h));
    return { canvas, ctx };
}
function drawHideItems(ctx, items, region, sx, sy) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    for (const item of items) {
        if (item.kind === 'emoji') {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.font = `${Math.max(1, item.size * ((sx + sy) / 2))}px ${HIDE_EMOJI_FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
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
                ctx.beginPath();
                ctx.arc(item.points[0].x, item.points[0].y, item.width / 2, 0, Math.PI * 2);
                ctx.fill();
            }
            else if (item.points.length > 1) {
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.lineWidth = item.width;
                ctx.beginPath();
                ctx.moveTo(item.points[0].x, item.points[0].y);
                for (const pt of item.points.slice(1))
                    ctx.lineTo(pt.x, pt.y);
                ctx.stroke();
            }
        }
        else if (item.kind === 'rect') {
            ctx.fillRect(item.x, item.y, item.w, item.h);
        }
        else {
            ctx.beginPath();
            ctx.ellipse(item.x + item.w / 2, item.y + item.h / 2, Math.abs(item.w) / 2, Math.abs(item.h) / 2, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}
function hideProbe(ctx, items, region, tw, th, lossy) {
    const sx = tw / region.w;
    const sy = th / region.h;
    const probed = [];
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
        if (!mctx)
            throw new Error('This browser could not check the hidden parts.');
        const white = item.kind === 'emoji' ? item : { ...item, colour: '#ffffff' };
        drawHideItems(mctx, [white], { x: region.x + x0 / sx, y: region.y + y0 / sy }, sx, sy);
        const covered = mctx.getImageData(0, 0, w, ht).data;
        const drawn = ctx.getImageData(x0, y0, w, ht).data;
        releaseCanvas(mask);
        let drewAnything = false;
        const full = new Uint8Array(w * ht);
        for (let i = 3, p = 0; i < covered.length; i += 4, p++) {
            if (covered[i])
                drewAnything = true;
            if (covered[i] === 255 && drawn[i] === 255)
                full[p] = 1;
        }
        const emojiPx = item.kind === 'emoji' ? item.size * ((sx + sy) / 2) : 0;
        if (!drewAnything && emojiPx >= EMOJI_BLANK_MIN_PX)
            throw new Error(HIDE_EMOJI_BLANK);
        if (lossy && item.kind === 'emoji' && emojiPx < EMOJI_CHECK_MIN_PX) {
            skipped += 1;
            continue;
        }
        const clip = { l: rx0 <= 0, t: ry0 <= 0, r: rx1 >= tw, b: ry1 >= th };
        const keep = lossy ? erodeCovered(full, w, ht, clip) : full;
        let count = 0;
        for (let p = 0; p < keep.length; p++)
            count += keep[p];
        if (!count) {
            skipped += 1;
            continue;
        }
        const stride = Math.ceil(count / PROBE_SAMPLES);
        const at = [];
        const rgb = [];
        let seen = 0;
        for (let p = 0; p < keep.length; p++) {
            if (!keep[p])
                continue;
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
function erodeCovered(full, w, h, clip) {
    for (let radius = PROBE_ERODE; radius >= 1; radius--) {
        const across = erodeLines(full, w, h, radius, clip.l, clip.r, true);
        const out = erodeLines(across, w, h, radius, clip.t, clip.b, false);
        if (out.includes(1))
            return out;
    }
    return new Uint8Array(w * h);
}
function erodeLines(src, w, h, radius, padStart, padEnd, alongRows) {
    const out = new Uint8Array(w * h);
    const lines = alongRows ? h : w;
    const len = alongRows ? w : h;
    const step = alongRows ? 1 : w;
    const first = (line) => (alongRows ? line * w : line);
    const zeros = new Int32Array(len + 2 * radius + 1);
    for (let line = 0; line < lines; line++) {
        const base = first(line);
        for (let i = 0; i < len + 2 * radius; i++) {
            const pos = i - radius;
            let isZero;
            if (pos < 0)
                isZero = padStart ? 0 : 1;
            else if (pos >= len)
                isZero = padEnd ? 0 : 1;
            else
                isZero = src[base + pos * step] ? 0 : 1;
            zeros[i + 1] = zeros[i] + isZero;
        }
        for (let pos = 0; pos < len; pos++) {
            if (zeros[pos + 2 * radius + 1] - zeros[pos] === 0)
                out[base + pos * step] = 1;
        }
    }
    return out;
}
async function checkHidden(blob, probe, width, height, format) {
    const bad = { ok: false, checked: 0, skipped: probe.skipped, worst: Infinity, over: 1 };
    let bmp;
    try {
        bmp = await createImageBitmap(blob);
    }
    catch {
        return bad;
    }
    try {
        if (bmp.width !== width || bmp.height !== height)
            return bad;
        const limits = PROBE_TOLERANCE[format] ?? PROBE_TOLERANCE.png;
        let worst = 0;
        let pass = true;
        let over = 0;
        for (const item of probe.items) {
            const c = document.createElement('canvas');
            c.width = item.w;
            c.height = item.h;
            const cctx = c.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
            if (!cctx)
                return bad;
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
                    if (d > most)
                        most = d;
                }
                if (most > PROBE_FAR)
                    far += 1;
            }
            const mean = Math.max(...sum.map((v) => v / item.at.length));
            worst = Math.max(worst, mean);
            over = Math.max(over, far / item.at.length);
            if (mean > (item.emoji ? limits.emoji : limits.solid) || far / item.at.length > PROBE_FAR_SHARE)
                pass = false;
        }
        return { ok: pass, checked: probe.items.length, skipped: probe.skipped, worst, over };
    }
    finally {
        bmp.close();
    }
}
function makeEncoder(entry, plan, bitmap, opts) {
    const kept = entry.info.items.filter((it) => !plan.remove.has(it.id)).map((it) => it.id);
    const sourceIds = new Set(entry.info.items.map((it) => it.id));
    const exif = buildExif(entry.bytes, kept);
    const fill = plan.enc === 'jpeg' ? opts.background : null;
    const region = plan.region;
    const cache = new Map();
    return async (scale, quality) => {
        const tw = Math.max(1, Math.round(region.w * scale));
        const th = Math.max(1, Math.round(region.h * scale));
        const key = `${tw}x${th}@${quality}`;
        if (cache.has(key))
            return cache.get(key);
        const { canvas, ctx } = makeCanvas(tw, th, plan.hide.length > 0);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fillRect(0, 0, tw, th);
        }
        drawRegion(ctx, entry, bitmap, region, tw, th);
        let probe;
        if (plan.hide.length) {
            drawHideItems(ctx, plan.hide, region, tw / region.w, th / region.h);
            probe = hideProbe(ctx, plan.hide, region, tw, th, plan.enc !== 'png');
        }
        const blob = await canvasBlob(canvas, MIME[plan.enc], quality);
        releaseCanvas(canvas);
        if (!blob || blob.type !== MIME[plan.enc]) {
            if (!blob)
                throw new TooBig(tw, th, nearestWorkable(tw, th));
            throw new Error(`This browser could not save a ${FORMAT_NAME[plan.enc]} file.`);
        }
        let bytes = new Uint8Array(await blob.arrayBuffer());
        if (exif)
            bytes = insertExif(bytes, plan.enc, exif);
        const after = await inspect(bytes);
        const extra = after.items.filter((it) => plan.remove.has(it.id) || !sourceIds.has(it.id)).map((it) => it.id);
        if (extra.length)
            bytes = (await scrub(bytes, extra)).bytes;
        const result = { bytes, width: tw, height: th, quality: plan.enc === 'png' ? null : quality, scale, probe };
        cache.set(key, result);
        return result;
    };
}
async function searchScale(encode, quality, lo, hi, target, tries) {
    let fit = null;
    let miss = null;
    let smallest = null;
    let s = hi;
    for (let i = 0; i < tries; i++) {
        const r = await encode(s, quality);
        if (!smallest || r.bytes.length < smallest.bytes.length)
            smallest = r;
        if (r.bytes.length <= target) {
            if (!fit || s > fit.scale)
                fit = r;
            if (s >= hi || r.bytes.length >= target * CLOSE_ENOUGH)
                break;
        }
        else {
            if (!miss || s < miss.scale)
                miss = r;
            if (s <= lo)
                break;
        }
        let next = s * Math.sqrt(target / r.bytes.length) * (r.bytes.length > target ? 0.97 : 1);
        if (fit && miss && !(next > fit.scale && next < miss.scale))
            next = (fit.scale + miss.scale) / 2;
        next = Math.min(hi, Math.max(lo, next));
        if (miss && next >= miss.scale)
            next = Math.max(lo, miss.scale * 0.85);
        if (fit && next <= fit.scale)
            break;
        if (Math.abs(next - s) < 1e-4)
            break;
        s = next;
    }
    return { fit, smallest: smallest };
}
async function fitToSize(encode, plan, maxBytes) {
    const target = Math.floor(maxBytes * TARGET_SHARE);
    const long = Math.max(plan.region.w, plan.region.h);
    const tiny = Math.min(1, MIN_EDGE / long);
    if (plan.enc === 'png') {
        const { fit, smallest } = await searchScale(encode, undefined, tiny, 1, target, 9);
        return fit ? { ...fit, fitted: true } : { ...smallest, fitted: false };
    }
    const floor = Math.min(1, FLOOR_EDGE / long);
    let { fit, smallest } = await searchScale(encode, SIZE_QUALITY, floor, 1, target, 7);
    if (fit)
        return { ...fit, fitted: true };
    for (const q of QUALITY_STEPS) {
        const r = await encode(floor, q);
        if (r.bytes.length < smallest.bytes.length)
            smallest = r;
        if (r.bytes.length <= target)
            return { ...r, fitted: true };
    }
    const last = await searchScale(encode, QUALITY_STEPS[QUALITY_STEPS.length - 1], tiny, floor, target, 7);
    if (last.fit)
        return { ...last.fit, fitted: true };
    return { ...(last.smallest.bytes.length < smallest.bytes.length ? last.smallest : smallest), fitted: false };
}
async function processEntry(entry, opts, webpOk) {
    const plan = planEntry(entry, opts, webpOk);
    const notes = [...plan.notes];
    const warnings = [...plan.warnings];
    let out = null;
    let probe;
    if (!plan.resave) {
        const res = await scrub(entry.bytes, plan.remove);
        warnings.push(...res.warnings);
        const over = plan.sizeLimit && res.bytes.length > plan.sizeLimit;
        if (!over || !plan.decodable) {
            if (plan.sizeLimit && !over)
                notes.push('The file is already under the size limit, so the picture was not re-saved.');
            if (over)
                warnings.push(`The file is still over the size limit (${fmtBytes(res.bytes.length)}).`);
            out = { bytes: res.bytes, format: entry.format, width: plan.region.w, height: plan.region.h, quality: null, lossless: true };
        }
        else {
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
                if (!r.fitted)
                    warnings.push(`This picture could not be brought under ${fmtBytes(plan.sizeLimit)}. The smallest version is shown.`);
                if (plan.enc === 'png' && r.scale < 1)
                    notes.push('PNG can only be made smaller by making the picture smaller.');
            }
            else {
                r = await encode(plan.scale, RESAVE_QUALITY[plan.enc]);
            }
            out = { bytes: r.bytes, format: plan.enc, width: r.width, height: r.height, quality: r.quality, lossless: false };
            probe = r.probe;
            if (plan.bake)
                notes.push('The picture was turned the right way up in its pixels, because its rotation setting was removed.');
        }
        finally {
            if (owned)
                bitmap.close();
        }
    }
    const readback = await inspect(out.bytes);
    let hideCheck;
    if (plan.hide.length) {
        const holders = readback.items.filter((it) => holdsPicture(it.id));
        if (holders.length)
            throw new Error(`The new file holds a picture inside it (${listText([...new Set(holders.map((it) => it.label))])}), so it is not offered. Try again, or choose PNG.`);
        if (!probe || out.lossless)
            throw new Error(HIDE_CHECK_FAILED);
        const seen = await checkHidden(new Blob([out.bytes], { type: MIME[out.format] }), probe, out.width, out.height, out.format);
        if (!seen.ok)
            throw new Error(HIDE_CHECK_FAILED);
        hideCheck = { checked: seen.checked, skipped: seen.skipped, worst: seen.worst, over: seen.over };
        if (seen.checked)
            notes.push(`Hidden parts checked in the new file: ${fmtInt(seen.checked)} of ${fmtInt(seen.checked)} match what you drew.`);
        if (seen.skipped)
            notes.push(`${plural(seen.skipped, 'hidden part is', 'hidden parts are')} too small in the new file to be checked.`);
    }
    if (!out.lossless) {
        const present = new Set(readback.items.map((it) => it.id));
        const lost = entry.info.items.filter((it) => !plan.remove.has(it.id) && !present.has(it.id));
        const named = (it) => (it.label.includes(`(${it.source})`) ? it.label : `${it.label} (${it.source})`);
        if (lost.length)
            notes.push(`You kept these, but re-saving the picture left them out: ${listText([...new Set(lost.map(named))])}.`);
    }
    return { ...out, readback, word: privacyWord(readback.items), notes, warnings, hideCheck };
}
async function run() {
    if (state.busy || !state.entries.length)
        return;
    const opts = readOptions();
    if (opts.error) {
        $('resize-error').hidden = false;
        $('resize-error').textContent = opts.error;
        if (opts.field)
            $(opts.field).focus();
        announce(opts.error);
        return;
    }
    const webpOk = await canEncodeWebp();
    const nothing = $('go-nothing');
    const plans = state.entries.map((e) => planEntry(e, opts, webpOk));
    if (nothingToDo(plans)) {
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
    await new Promise((r) => setTimeout(r, 30));
    const results = [];
    for (const [index, entry] of state.entries.entries()) {
        try {
            results.push({ entry, index, ...(await processEntry(entry, opts, webpOk)) });
        }
        catch (err) {
            results.push({ entry, index, error: err });
        }
    }
    state.busy = false;
    btn.removeAttribute('aria-busy');
    btn.textContent = goLabel();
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
    if (!ok.length)
        msg = 'The new file could not be made. The reason is shown under Your new file.';
    else if (ok.length === 1 && results.length === 1)
        msg = `Done. ${names[0]} is ready to save. ${remaining ? `${plural(remaining, 'detail remains', 'details remain')} in it.` : 'No metadata remains.'}`;
    else
        msg = `Done. ${plural(ok.length, 'file is', 'files are')} ready to save${ok.length < results.length ? `, ${fmtInt(results.length - ok.length)} failed` : ''}.`;
    announce(msg);
    const section = $('results');
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function resultName(r) {
    const base = cleanName($('name-input').value);
    const n = state.entries.length > 1 ? `-${r.index + 1}` : '';
    return `${base}${n}.${r.word}.${EXT[r.format]}`;
}
function clearResults() {
    for (const url of state.urls)
        URL.revokeObjectURL(url);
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
function tierCounts(items) {
    const parts = TIER_ORDER.map((t) => ({ t, n: items.filter((it) => it.tier === t).length })).filter((x) => x.n);
    return parts.map((x) => `${fmtInt(x.n)} ${x.t}`).join(', ');
}
function renderResult(r) {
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
                    onclick: () => useWorkableSize(err.fit),
                }, `Use ${fmtDims(err.fit.w, err.fit.h)} instead`));
            }
            else {
                body.push(h('p', { text: 'Try a smaller size with Limit the longest side.' }));
            }
        }
        else {
            body.push(h('p', { text: `The new file could not be made. ${err && err.message ? err.message : ''}`.trim() }));
        }
        return h('article', { class: 'ms-result', 'aria-labelledby': headId }, h('h3', { class: 'ms-result-title', id: headId, text: many ? `Picture ${r.index + 1}: ${r.entry.file.name}` : 'Something went wrong' }), h('div', { class: 'ms-notice', dataset: { tier: 'red' }, role: 'alert' }, body));
    }
    const name = resultName(r);
    const blob = new Blob([r.bytes], { type: MIME[r.format] });
    const url = URL.createObjectURL(blob);
    state.urls.push(url);
    const info = PRIVACY[r.word];
    const hasRed = r.readback.items.some((it) => it.tier === 'red');
    const notGreen = r.readback.items.filter((it) => it.tier !== 'green');
    const kept = (id) => notGreen.some((it) => it.id === id);
    const hadDescription = r.entry.info.items.some((it) => it.id === 'xmp:gainmap');
    const keptOnlyGainMap = r.word === 'public' && [...GAIN_MAP_IDS].some(kept) && (!hadDescription || kept('xmp:gainmap'))
        && notGreen.every((it) => it.tier === 'amber' && GAIN_MAP_OWN.has(it.id));
    const facts = [`${FORMAT_NAME[r.format]}, ${fmtDims(r.width, r.height)}, ${fmtBytes(r.bytes.length)}.`];
    if (!r.camera) {
        facts.push(r.lossless
            ? 'Lossless: the picture itself was not re-saved.'
            : `Re-saved${r.quality ? ` at quality ${Math.round(r.quality * 100)} per cent` : ''}.`);
    }
    const link = h('a', { class: 'btn btn-primary ms-download', href: url, download: name, dataset: { result: String(r.index) } }, h('span', { text: 'Save ' }), h('span', { class: 'ms-download-name', text: name }));
    const notes = [...r.notes.map((t) => ({ t, tier: null })), ...r.warnings.map((t) => ({ t, tier: 'amber' }))];
    const items = r.readback.items;
    const remainsTitle = 'This is what remains in the new file';
    let readback;
    if (!items.length) {
        readback = h('p', { class: 'ms-notice', dataset: { tier: 'green' }, text: 'No metadata remains.' });
    }
    else {
        const groups = renderGroups(items, { idPrefix: `r${r.index}` });
        readback = many
            ? h('details', { class: 'ms-readback' }, h('summary', { text: `${remainsTitle}: ${plural(items.length, 'detail', 'details')} (${tierCounts(items)})` }), h('div', { class: 'ms-groups' }, groups))
            : h('div', { class: 'ms-readback' }, h('h4', { class: 'ms-readback-title', text: remainsTitle }), h('div', { class: 'ms-groups' }, groups));
    }
    if (many && !items.length)
        readback = h('p', { class: 'ms-notice', dataset: { tier: 'green' }, text: `${remainsTitle}: nothing. No metadata remains.` });
    const article = h('article', { class: 'ms-result', 'aria-labelledby': headId, dataset: r.hideCheck ? { hideChecked: String(r.hideCheck.checked), hideSkipped: String(r.hideCheck.skipped), hideWorst: r.hideCheck.worst.toFixed(2), hideOver: r.hideCheck.over.toFixed(4) } : null }, h('div', { class: 'ms-result-head' }, single() ? h('canvas', { class: 'ms-result-preview', 'aria-hidden': 'true', hidden: true }) : null, h('div', { class: 'ms-result-main' }, many ? h('p', { class: 'ms-result-from', text: `Picture ${r.index + 1}, from ${r.entry.file.name}` }) : null, h('h3', { class: 'ms-result-title', id: headId }, h('span', { class: 'ms-result-name', text: name })), h('p', { class: 'ms-result-facts', text: facts.join(' ') }), h('div', { class: 'ms-word-row', dataset: { tier: info.tier } }, h('span', { class: 'tier-badge ms-word', dataset: { tier: info.tier }, text: r.word }), h('span', { class: 'ms-word-text', text: info.text })), r.word === 'custom' && hasRed ? h('p', { class: 'ms-word-warning', text: CUSTOM_WARNING }) : null, keptOnlyGainMap ? h('p', { class: 'ms-word-note', text: GAIN_MAP_KEPT_NOTE }) : null, r.camera ? h('p', { class: 'ms-word-note ms-camera-note', text: CAMERA_NOTE }) : null, link, renderShare(r, blob))), notes.length ? h('ul', { class: 'ms-notes' }, notes.map((n) => h('li', { class: 'ms-note', dataset: n.tier ? { tier: n.tier } : null, text: n.t }))) : null, readback);
    if (single())
        drawResultPreview(article.querySelector('.ms-result-preview'), blob);
    return article;
}
async function drawResultPreview(canvas, blob) {
    try {
        const bmp = await createImageBitmap(blob);
        const size = fitSize(bmp.width, bmp.height, 480);
        canvas.width = size.w;
        canvas.height = size.h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0, size.w, size.h);
        bmp.close();
        canvas.hidden = false;
    }
    catch {
        canvas.hidden = true;
    }
}
const appCopy = { status: null, deadline: 0, timer: 0, listening: false };
function expireAppCopy() {
    clearTimeout(appCopy.timer);
    const el = appCopy.status;
    appCopy.status = null;
    if (el && el.isConnected && el.textContent === COPY_DONE_APP)
        el.textContent = COPY_EXPIRED_APP;
}
function checkAppCopy() {
    if (!appCopy.status)
        return;
    clearTimeout(appCopy.timer);
    const left = appCopy.deadline - Date.now();
    if (left <= 0)
        expireAppCopy();
    else
        appCopy.timer = setTimeout(checkAppCopy, left);
}
function startAppCopy(status, expiresIn) {
    if (!appCopy.listening) {
        appCopy.listening = true;
        window.addEventListener('msandroid:clip-expired', expireAppCopy);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible')
            checkAppCopy(); });
        window.addEventListener('pageshow', checkAppCopy);
    }
    if (appCopy.status && appCopy.status !== status)
        expireAppCopy();
    clearTimeout(appCopy.timer);
    appCopy.status = status;
    appCopy.deadline = Date.now() + expiresIn;
    appCopy.timer = setTimeout(checkAppCopy, expiresIn);
}
function androidApp() {
    const a = window.MSAndroid;
    return a && typeof a.share === 'function' && typeof a.copyImage === 'function' ? a : null;
}
function resultFile(r) {
    return new File([r.bytes], resultName(r), { type: MIME[r.format] });
}
function canShareFile(file) {
    try {
        return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) === true;
    }
    catch {
        return false;
    }
}
function canCopy(r) {
    try {
        if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof window.ClipboardItem !== 'function')
            return false;
        if (typeof ClipboardItem.supports === 'function' && !ClipboardItem.supports('image/png'))
            return false;
    }
    catch {
        return false;
    }
    return r.format !== 'heic' || r.entry.decodable;
}
async function pngWithoutDetails(blob) {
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
    if (!png)
        throw new Error('no PNG');
    return png;
}
function renderShare(r, blob) {
    const app = androidApp();
    const share = app ? true : canShareFile(resultFile(r));
    const copy = app ? (r.format !== 'heic' || r.entry.decodable) : canCopy(r);
    if (!share && !copy)
        return null;
    const id = `r${r.index}-share`;
    const status = h('p', { class: 'ms-share-status', id: `${id}-status`, role: 'status', 'aria-live': 'polite' });
    const say = (text) => { status.textContent = text; };
    let sharing = false;
    const doShare = async () => {
        if (sharing)
            return;
        sharing = true;
        try {
            const file = resultFile(r);
            if (app) {
                if (!(await app.share(file, file.name)))
                    say(SHARE_FAILED);
            }
            else {
                await navigator.share({ files: [file], title: file.name });
            }
        }
        catch (err) {
            if (!err || err.name !== 'AbortError')
                say(SHARE_FAILED);
        }
        finally {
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
            if (copying)
                return;
            copying = true;
            say('');
            try {
                if (app) {
                    const copied = await app.copyImage(await pngWithoutDetails(blob));
                    if (copied) {
                        say(COPY_DONE_APP);
                        startAppCopy(status, Number.isFinite(copied.expiresIn) ? copied.expiresIn : 120000);
                    }
                    else {
                        say(COPY_FAILED);
                    }
                }
                else {
                    const png = pngWithoutDetails(blob);
                    png.catch(() => { });
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
                    say(COPY_DONE);
                }
            }
            catch {
                say(COPY_FAILED);
            }
            finally {
                copying = false;
            }
        },
    }, 'Copy image') : null;
    return h('div', { class: 'ms-share', dataset: app ? { app: '' } : { webOnly: '' } }, h('div', { class: 'ms-share-row' }, copyBtn, shareBtn), note, status);
}
function renameResults() {
    for (const link of document.querySelectorAll('#results-list .ms-download')) {
        const r = state.results.find((x) => String(x.index) === link.dataset.result);
        if (!r)
            continue;
        const name = resultName(r);
        link.download = name;
        link.querySelector('.ms-download-name').textContent = name;
        const article = link.closest('.ms-result');
        const title = article.querySelector('.ms-result-name');
        if (title)
            title.textContent = name;
    }
}
function useWorkableSize(fit) {
    document.querySelector('input[name="resize"][value="edge"]').checked = true;
    $('resize-edge').value = String(Math.max(fit.w, fit.h));
    refreshDerived();
    run();
}
function choicesChanged() {
    state.choiceVersion += 1;
    if (state.results.length) {
        clearResults();
        $('go-stale').hidden = false;
    }
    refreshDerived();
}
function resetEditState() {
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
function setEditOn(on) {
    const entry = current();
    state.edit.on = on && !!entry && !!entry.bitmap;
    syncEditUi();
    choicesChanged();
}
function setTool(tool) {
    state.hide.tool = tool;
    syncEditUi();
    refreshHideUi();
}
function syncEditUi() {
    const on = state.edit.on && !!current();
    const tool = state.hide.tool;
    $('edit-options').hidden = !on;
    $('crop-part').hidden = tool !== 'crop';
    $('hide-part').hidden = tool !== 'hide';
    $('crop-options').hidden = !state.crop.on;
    $('crop-layer').hidden = !(on && state.crop.on);
    $('crop-layer').inert = tool !== 'crop';
    $('hide-layer').hidden = !on;
    $('hide-layer').inert = tool !== 'hide';
    $('stage').dataset.tool = tool;
    for (const btn of document.querySelectorAll('#edit-tools [data-tool]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.tool === tool));
}
function cropMin(entry) {
    return Math.max(1, Math.min(MIN_EDGE, entry.w, entry.h));
}
function largestWithRatio(entry, ratio) {
    let w = entry.w;
    let ht = w / ratio;
    if (ht > entry.h) {
        ht = entry.h;
        w = ht * ratio;
    }
    return { x: (entry.w - w) / 2, y: (entry.h - ht) / 2, w, h: ht };
}
function setCropRect(rect) {
    const entry = current();
    if (!entry)
        return;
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
    if (!entry || !r)
        return;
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
function setCropOn(on) {
    const entry = current();
    state.crop.on = on && !!entry && !!entry.bitmap;
    if (state.crop.on && !state.crop.rect)
        applyRatio(state.crop.ratio);
    syncEditUi();
    choicesChanged();
}
function applyRatio(id) {
    const entry = current();
    if (!entry)
        return;
    state.crop.ratio = id in RATIOS ? id : 'free';
    for (const btn of document.querySelectorAll('#crop-ratios [data-ratio]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.ratio === state.crop.ratio));
    const ratio = RATIOS[state.crop.ratio];
    if (ratio)
        setCropRect(largestWithRatio(entry, ratio));
    else if (!state.crop.rect)
        setCropRect({ x: entry.w * 0.05, y: entry.h * 0.05, w: entry.w * 0.9, h: entry.h * 0.9 });
    else
        placeCropBox();
}
function resizeFrom(start, handle, dx, dy) {
    const entry = current();
    const ratio = RATIOS[state.crop.ratio];
    const min = cropMin(entry);
    let l = start.x;
    let t = start.y;
    let r = start.x + start.w;
    let b = start.y + start.h;
    if (!ratio) {
        if (handle.includes('w'))
            l = Math.max(0, Math.min(r - min, l + dx));
        if (handle.includes('e'))
            r = Math.min(entry.w, Math.max(l + min, r + dx));
        if (handle.includes('n'))
            t = Math.max(0, Math.min(b - min, t + dy));
        if (handle.includes('s'))
            b = Math.min(entry.h, Math.max(t + min, b + dy));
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
let drag = null;
function onCropPointerDown(ev) {
    const handleEl = ev.target.closest('[data-handle]');
    const boxEl = ev.target.closest('#crop-box');
    if (!boxEl || (ev.pointerType === 'mouse' && ev.button !== 0))
        return;
    ev.preventDefault();
    boxEl.focus({ preventScroll: true });
    const stageRect = $('stage').getBoundingClientRect();
    drag = {
        id: ev.pointerId,
        mode: handleEl ? handleEl.dataset.handle : 'move',
        x: ev.clientX,
        y: ev.clientY,
        start: { ...state.crop.rect },
        kx: current().w / stageRect.width,
        ky: current().h / stageRect.height,
    };
    try {
        $('crop-layer').setPointerCapture(ev.pointerId);
    }
    catch { }
}
function onCropPointerMove(ev) {
    if (!drag || ev.pointerId !== drag.id)
        return;
    ev.preventDefault();
    const dx = (ev.clientX - drag.x) * drag.kx;
    const dy = (ev.clientY - drag.y) * drag.ky;
    if (drag.mode === 'move')
        setCropRect({ ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy });
    else
        setCropRect(resizeFrom(drag.start, drag.mode, dx, dy));
}
function onCropPointerUp(ev) {
    if (!drag || ev.pointerId !== drag.id)
        return;
    drag = null;
    try {
        $('crop-layer').releasePointerCapture(ev.pointerId);
    }
    catch { }
    choicesChanged();
}
let cropAnnounceTimer = 0;
function onCropKey(ev) {
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = keys[ev.key];
    if (!move)
        return;
    ev.preventDefault();
    const entry = current();
    const r = state.crop.rect;
    const step = Math.max(1, Math.round(Math.max(entry.w, entry.h) / 100));
    const [mx, my] = move;
    if (!ev.shiftKey) {
        setCropRect({ ...r, x: r.x + mx * step, y: r.y + my * step });
    }
    else {
        const ratio = RATIOS[state.crop.ratio];
        if (ratio) {
            const grow = mx > 0 || my > 0 ? 1 : -1;
            const w = Math.min(r.w + grow * step, entry.w - r.x, (entry.h - r.y) * ratio);
            setCropRect({ ...r, w: Math.max(cropMin(entry), w), h: Math.max(cropMin(entry), w) / ratio });
        }
        else {
            setCropRect({ ...r, w: Math.min(entry.w - r.x, r.w + mx * step), h: Math.min(entry.h - r.y, r.h + my * step) });
        }
    }
    choicesChanged();
    clearTimeout(cropAnnounceTimer);
    cropAnnounceTimer = setTimeout(() => announce($('crop-readout').textContent), 400);
}
let hideGesture = null;
const hidePointers = new Map();
let undoTag = '';
let undoAt = 0;
let hideAnnounceTimer = 0;
let hideListKey = '';
const cloneItem = (it) => (it.kind === 'stroke' ? { ...it, points: it.points.map((pt) => ({ ...pt })) } : { ...it });
const cloneItems = (items) => items.map(cloneItem);
const shortSide = (entry) => Math.min(entry.w, entry.h);
const hideSizeBox = () => (state.hide.kind === 'brush' ? HIDE_BRUSH : HIDE_SIZE);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const isShape = (it) => !!it && it.kind !== 'stroke';
function itemCentre(it) {
    return it.kind === 'emoji' ? { x: it.cx, y: it.cy } : { x: it.x + it.w / 2, y: it.y + it.h / 2 };
}
function moveItemTo(it, centre) {
    const entry = current();
    const c = entry ? { x: clamp(centre.x, 0, entry.w), y: clamp(centre.y, 0, entry.h) } : centre;
    if (it.kind === 'emoji') {
        it.cx = c.x;
        it.cy = c.y;
    }
    else {
        it.x = c.x - it.w / 2;
        it.y = c.y - it.h / 2;
    }
}
function itemPx(it) {
    return it.kind === 'emoji' ? it.size : Math.max(it.w, it.h);
}
function setItemPx(it, px) {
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
function sizeLimitsPx(entry) {
    const short = shortSide(entry);
    return { min: Math.max(1, (short * HIDE_SIZE.min) / 100), max: (short * HIDE_SIZE.max) / 100 };
}
function pctOfShort(entry, px) {
    return (px / shortSide(entry)) * 100;
}
function hideLabels(items) {
    const seen = {};
    return items.map((it) => {
        const key = it.kind === 'emoji' ? `emoji ${it.emoji}` : it.kind;
        seen[key] = (seen[key] || 0) + 1;
        const n = seen[key];
        if (it.kind === 'emoji')
            return `Emoji ${it.emoji}${n > 1 ? ` ${n}` : ''}`;
        return `${HIDE_KIND_NAME[it.kind]} ${n}`;
    });
}
function hideUndoPush(tag = '') {
    const now = Date.now();
    if (tag && tag === undoTag && now - undoAt < 700) {
        undoAt = now;
        return;
    }
    undoTag = tag;
    undoAt = now;
    const stack = state.hide.undo;
    stack.push({ items: cloneItems(state.hide.items), selected: state.hide.selected });
    if (stack.length > HIDE_UNDO_LIMIT)
        stack.shift();
}
function hideChanged() {
    refreshHideUi();
    choicesChanged();
}
function hideAnnounceLater() {
    clearTimeout(hideAnnounceTimer);
    hideAnnounceTimer = setTimeout(() => announce($('hide-readout').textContent), 400);
}
function hideSelect(index) {
    const entry = current();
    const h = state.hide;
    h.selected = index >= 0 && index < h.items.length ? index : -1;
    const it = h.items[h.selected];
    if (entry && isShape(it))
        h.size = clamp(Math.round(pctOfShort(entry, itemPx(it))), HIDE_SIZE.min, HIDE_SIZE.max);
    refreshHideUi();
}
function hideAdd(item) {
    hideUndoPush();
    state.hide.items.push(item);
    state.hide.selected = state.hide.items.length - 1;
    state.hide.draft = null;
    hideChanged();
}
function newShape(kind, centre, px) {
    return { kind, x: centre.x - px / 2, y: centre.y - px / 2, w: px, h: px, colour: state.hide.colour };
}
function glyphSignature(text) {
    const side = 48;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx)
        return 'none';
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
        if (!data[i + 3])
            continue;
        count += 1;
        sum = (sum * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11) >>> 0;
    }
    return `${count}:${sum}`;
}
const EMOJI_UNASSIGNED = ['\u{1FAFF}', '\u{1FFFD}'];
const emojiDrawn = new Map();
function emojiDraws(text) {
    const known = emojiDrawn.get(text);
    if (known !== undefined)
        return known;
    let ok = true;
    try {
        const sig = glyphSignature(text);
        ok = sig !== 'none' && !sig.startsWith('0:') && !EMOJI_UNASSIGNED.some((u) => glyphSignature(u) === sig);
    }
    catch {
        ok = false;
    }
    emojiDrawn.set(text, ok);
    return ok;
}
function currentEmoji() {
    const text = $('hide-emoji').value.trim();
    const isEmoji = isOneEmoji(text);
    const ok = isEmoji && emojiDraws(text);
    $('hide-emoji-error').hidden = ok;
    $('hide-emoji-error').textContent = isEmoji ? EMOJI_NOT_DRAWN : EMOJI_MESSAGE;
    $('hide-emoji').setAttribute('aria-invalid', String(!ok));
    if (ok)
        state.hide.emoji = text;
    return ok ? text : null;
}
function itemAt(centre) {
    const entry = current();
    if (!entry)
        return null;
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
    if (h.kind === 'brush')
        return null;
    return newShape(h.kind, centre, px);
}
function hideAddCentre() {
    const entry = current();
    if (!entry || state.hide.kind === 'brush')
        return;
    const item = itemAt({ x: entry.w / 2, y: entry.h / 2 });
    if (!item)
        return;
    hideAdd(item);
    const label = hideLabels(state.hide.items)[state.hide.selected];
    announce(`${label} added in the centre. Use the arrow keys to move it.`);
    $('hide-layer').focus({ preventScroll: true });
}
function hideKeepFocus() {
    const now = document.activeElement;
    if (now && now !== document.body && now.isConnected && !now.disabled)
        return;
    $('hide-layer').focus({ preventScroll: true });
}
function hideDelete(index) {
    const h = state.hide;
    if (index < 0 || index >= h.items.length)
        return;
    hideUndoPush();
    const label = hideLabels(h.items)[index];
    h.items.splice(index, 1);
    h.selected = h.items.length ? Math.min(index, h.items.length - 1) : -1;
    hideChanged();
    announce(`${label} deleted.`);
}
function hideClearAll() {
    const h = state.hide;
    if (!h.items.length)
        return;
    hideUndoPush();
    h.items = [];
    h.selected = -1;
    hideChanged();
    announce('All hidden parts removed.');
    hideKeepFocus();
}
function hideUndo() {
    const h = state.hide;
    const step = h.undo.pop();
    if (!step)
        return;
    undoTag = '';
    h.items = step.items;
    h.selected = step.selected;
    hideChanged();
    announce('Undone.');
    hideKeepFocus();
}
function redrawHide() {
    const entry = current();
    const canvas = $('hide-canvas');
    const ctx = canvas.getContext('2d');
    if (!entry || !ctx || !canvas.width || !canvas.height)
        return;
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
function refreshHideUi() {
    const entry = current();
    const hs = state.hide;
    for (const btn of document.querySelectorAll('#hide-kinds [data-kind]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.kind === hs.kind));
    $('hide-colour-field').hidden = hs.kind === 'emoji';
    $('hide-emoji-field').hidden = hs.kind !== 'emoji';
    for (const btn of document.querySelectorAll('#hide-swatches [data-colour]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.colour === hs.colour));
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
    $('hide-add').disabled = !entry || hs.kind === 'brush';
    $('hide-undo').disabled = !hs.undo.length;
    $('hide-clear').disabled = !hs.items.length;
    $('hide-list-title').textContent = `Hidden areas (${hs.items.length})`;
    const labels = hideLabels(hs.items);
    const key = labels.join('\n');
    const list = $('hide-list');
    if (key !== hideListKey) {
        hideListKey = key;
        list.replaceChildren(...labels.map((label, i) => h('li', { class: 'ms-hide-item', dataset: { index: String(i) } }, h('span', { class: 'ms-hide-item-name', text: label }), h('button', { type: 'button', class: 'btn btn-secondary ms-btn-small', dataset: { act: 'select', index: String(i) }, 'aria-label': `Select ${label}` }, 'Select'), h('button', { type: 'button', class: 'btn btn-secondary ms-btn-small', dataset: { act: 'delete', index: String(i) }, 'aria-label': `Delete ${label}` }, 'Delete'))));
    }
    [...list.children].forEach((li, i) => {
        if (i === hs.selected)
            li.setAttribute('aria-current', 'true');
        else
            li.removeAttribute('aria-current');
    });
    const it = hs.items[hs.selected];
    let readout = hs.items.length ? `${plural(hs.items.length, 'hidden area', 'hidden areas')}. None selected.` : 'Nothing hidden yet.';
    if (entry && it) {
        if (isShape(it)) {
            const c = itemCentre(it);
            readout = `${labels[hs.selected]} selected: ${fmtInt(pctOfShort(entry, itemPx(it)))} per cent of the shorter side, ${fmtInt(itemPx(it))} pixels, centred ${fmtInt(c.x)} from the left and ${fmtInt(c.y)} from the top.`;
        }
        else {
            readout = `${labels[hs.selected]} selected. A brush stroke cannot be moved or resized; delete it to remove it.`;
        }
    }
    $('hide-readout').textContent = readout;
    redrawHide();
}
function picturePoint(ev) {
    const entry = current();
    if (!entry)
        return null;
    const r = $('stage').getBoundingClientRect();
    if (!r.width || !r.height)
        return null;
    const k = entry.w / r.width;
    return { pt: { x: clamp(((ev.clientX - r.left) / r.width) * entry.w, 0, entry.w), y: clamp(((ev.clientY - r.top) / r.height) * entry.h, 0, entry.h) }, k };
}
function hideHit(pt, slack) {
    const items = state.hide.items;
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        if (!isShape(it))
            continue;
        const b = hideItemBounds(it);
        if (it.kind === 'ellipse') {
            const rx = (b.x1 - b.x0) / 2 + slack;
            const ry = (b.y1 - b.y0) / 2 + slack;
            const c = itemCentre(it);
            if (((pt.x - c.x) / rx) ** 2 + ((pt.y - c.y) / ry) ** 2 <= 1)
                return i;
        }
        else {
            const shrink = it.kind === 'emoji' ? (it.size * (EMOJI_REACH - 0.55)) : 0;
            if (pt.x >= b.x0 + shrink - slack && pt.x <= b.x1 - shrink + slack && pt.y >= b.y0 + shrink - slack && pt.y <= b.y1 - shrink + slack)
                return i;
        }
    }
    return -1;
}
function onHidePointerDown(ev) {
    const entry = current();
    if (!entry || state.hide.tool !== 'hide' || (ev.pointerType === 'mouse' && ev.button !== 0))
        return;
    ev.preventDefault();
    const layer = $('hide-layer');
    layer.focus({ preventScroll: true });
    try {
        layer.setPointerCapture(ev.pointerId);
    }
    catch { }
    hidePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const h = state.hide;
    if (hidePointers.size >= 2) {
        if (hideGesture && hideGesture.type === 'pinch')
            return;
        if (hideGesture && hideGesture.type === 'move' && hideGesture.moved)
            hideChanged();
        h.draft = null;
        const it = h.items[h.selected];
        const [a, b] = [...hidePointers.keys()];
        const pa = hidePointers.get(a);
        const pb = hidePointers.get(b);
        if (isShape(it))
            hideGesture = { type: 'pinch', ids: [a, b], index: h.selected, base: cloneItem(it), d0: Math.max(1, Math.hypot(pa.x - pb.x, pa.y - pb.y)), changed: false };
        else
            hideGesture = { type: 'wait' };
        redrawHide();
        return;
    }
    const at = picturePoint(ev);
    if (!at)
        return;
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
function onHidePointerMove(ev) {
    const mine = hidePointers.get(ev.pointerId);
    const g = hideGesture;
    const entry = current();
    if (!mine || !g || !entry)
        return;
    mine.x = ev.clientX;
    mine.y = ev.clientY;
    if (g.type === 'wait')
        return;
    ev.preventDefault();
    const h = state.hide;
    if (g.type === 'pinch') {
        const pa = hidePointers.get(g.ids[0]);
        const pb = hidePointers.get(g.ids[1]);
        const it = h.items[g.index];
        if (!pa || !pb || !isShape(it) || !isShape(g.base))
            return;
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
    if (g.id !== ev.pointerId)
        return;
    const at = picturePoint(ev);
    if (!at)
        return;
    if (g.type === 'stroke') {
        const last = g.points[g.points.length - 1];
        if (Math.hypot(at.pt.x - last.x, at.pt.y - last.y) >= at.k && g.points.length < 20000) {
            g.points.push(at.pt);
            redrawHide();
        }
    }
    else if (g.type === 'move') {
        if (!g.moved && Math.hypot(at.pt.x - g.start.x, at.pt.y - g.start.y) < 4 * at.k)
            return;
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
    }
    else if (g.type === 'draw') {
        g.cur = at.pt;
        if (!g.moved && Math.hypot(ev.clientX - g.startClient.x, ev.clientY - g.startClient.y) < 8)
            return;
        g.moved = true;
        const x = Math.min(g.start.x, at.pt.x);
        const y = Math.min(g.start.y, at.pt.y);
        h.draft = { kind: g.kind, x, y, w: Math.abs(at.pt.x - g.start.x), h: Math.abs(at.pt.y - g.start.y), colour: h.colour };
        redrawHide();
    }
}
function onHidePointerUp(ev) {
    if (!hidePointers.has(ev.pointerId))
        return;
    hidePointers.delete(ev.pointerId);
    try {
        $('hide-layer').releasePointerCapture(ev.pointerId);
    }
    catch { }
    const g = hideGesture;
    const entry = current();
    if (!g || !entry)
        return;
    const h = state.hide;
    const cancelled = ev.type === 'pointercancel';
    if (g.type === 'wait') {
        if (!hidePointers.size)
            hideGesture = null;
        return;
    }
    if (g.type === 'pinch') {
        if (!g.ids.includes(ev.pointerId))
            return;
        hideGesture = hidePointers.size ? { type: 'wait' } : null;
        if (g.changed) {
            hideChanged();
            hideAnnounceLater();
        }
        return;
    }
    if (g.id !== ev.pointerId)
        return;
    hideGesture = null;
    h.draft = null;
    if (cancelled) {
        if (g.type === 'move' && g.moved) {
            h.items[g.index] = g.base;
            h.undo.pop();
            undoTag = '';
            refreshHideUi();
        }
        else {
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
    }
    else if (g.type === 'stroke') {
        hideAdd({ kind: 'stroke', points: g.points, width: g.width, colour: g.colour });
        hideAnnounceLater();
    }
    else if (g.type === 'tap') {
        const dragged = Math.hypot(ev.clientX - g.startClient.x, ev.clientY - g.startClient.y) >= 8;
        const item = dragged ? null : itemAt(g.at);
        if (item) {
            hideAdd(item);
            hideAnnounceLater();
        }
        else {
            refreshHideUi();
        }
    }
    else if (g.type === 'draw') {
        const span = { w: Math.abs(g.cur.x - g.start.x), h: Math.abs(g.cur.y - g.start.y) };
        if (g.moved && span.w >= 2 && span.h >= 2) {
            hideAdd({ kind: g.kind, x: Math.min(g.start.x, g.cur.x), y: Math.min(g.start.y, g.cur.y), w: span.w, h: span.h, colour: h.colour });
            h.size = clamp(Math.round(pctOfShort(entry, Math.max(span.w, span.h))), HIDE_SIZE.min, HIDE_SIZE.max);
            refreshHideUi();
        }
        else {
            const item = itemAt(at ? at.pt : g.start);
            if (item)
                hideAdd(item);
        }
        hideAnnounceLater();
    }
}
function onHideKey(ev) {
    const entry = current();
    const h = state.hide;
    if (!entry || h.tool !== 'hide')
        return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (h.selected < 0)
            return;
        ev.preventDefault();
        hideDelete(h.selected);
        return;
    }
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = keys[ev.key];
    if (!move)
        return;
    ev.preventDefault();
    const it = h.items[h.selected];
    if (!isShape(it))
        return;
    const step = Math.max(1, Math.round(Math.max(entry.w, entry.h) / 100));
    const [mx, my] = move;
    hideUndoPush(`key:${h.selected}:${ev.shiftKey ? 'size' : 'move'}`);
    if (!ev.shiftKey) {
        const c = itemCentre(it);
        moveItemTo(it, { x: c.x + mx * step, y: c.y + my * step });
    }
    else {
        const lim = sizeLimitsPx(entry);
        const grow = mx > 0 || my > 0 ? 1 : -1;
        const px = clamp(itemPx(it) + grow * step, lim.min, Math.max(lim.max, itemPx(it)));
        setItemPx(it, px);
        h.size = clamp(Math.round(pctOfShort(entry, px)), HIDE_SIZE.min, HIDE_SIZE.max);
    }
    hideChanged();
    hideAnnounceLater();
}
function hideSetColour(colour) {
    const h = state.hide;
    h.colour = colour;
    const it = h.items[h.selected];
    if (it && it.kind !== 'emoji' && it.colour !== colour) {
        hideUndoPush(`colour:${h.selected}`);
        it.colour = colour;
        hideChanged();
        hideAnnounceLater();
    }
    else {
        refreshHideUi();
    }
}
function wireHideTool() {
    $('edit-toggle').addEventListener('change', (ev) => setEditOn(ev.target.checked));
    $('edit-tools').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-tool]');
        if (btn)
            setTool(btn.dataset.tool === 'hide' ? 'hide' : 'crop');
    });
    $('hide-kinds').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-kind]');
        if (!btn)
            return;
        state.hide.kind = (['rect', 'ellipse', 'emoji', 'brush'].includes(btn.dataset.kind) ? btn.dataset.kind : 'rect');
        refreshHideUi();
    });
    $('hide-swatches').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-colour]');
        const colour = btn ? cleanColour(btn.dataset.colour) : null;
        if (!colour)
            return;
        hideSetColour(colour);
    });
    $('hide-colour-input').addEventListener('input', (ev) => {
        const colour = cleanColour(ev.target.value);
        if (!colour)
            return;
        hideSetColour(colour);
    });
    $('hide-emoji').addEventListener('input', () => {
        currentEmoji();
    });
    $('hide-emoji-picks').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-emoji]');
        if (!btn)
            return;
        $('hide-emoji').value = btn.dataset.emoji;
        currentEmoji();
    });
    $('hide-size').addEventListener('input', () => {
        const entry = current();
        const h = state.hide;
        const v = Number($('hide-size').value);
        if (!entry || !Number.isFinite(v))
            return;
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
        }
        else {
            refreshHideUi();
        }
    });
    $('hide-add').addEventListener('click', hideAddCentre);
    $('hide-undo').addEventListener('click', hideUndo);
    $('hide-clear').addEventListener('click', hideClearAll);
    $('hide-list').addEventListener('click', (ev) => {
        const btn = ev.target.closest('button[data-act]');
        if (!btn)
            return;
        const index = Number(btn.dataset.index);
        if (btn.dataset.act === 'select') {
            hideSelect(index);
            announce($('hide-readout').textContent);
            $('hide-layer').focus({ preventScroll: true });
        }
        else {
            hideDelete(index);
            const next = $('hide-list').querySelector(`button[data-act="select"][data-index="${Math.min(index, state.hide.items.length - 1)}"]`);
            if (next)
                next.focus();
            else {
                const add = $('hide-add');
                if (add.disabled)
                    $('hide-layer').focus({ preventScroll: true });
                else
                    add.focus();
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
function resetAll() {
    state.loadToken += 1;
    clearResults();
    for (const e of state.entries)
        if (e.bitmap)
            e.bitmap.close();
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
    if (!state.busy)
        $('go-btn').textContent = goLabel();
    $('choose-btn').textContent = 'Choose pictures';
    for (const btn of document.querySelectorAll('#crop-ratios [data-ratio]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.ratio === 'free'));
}
function appCamera() {
    const a = window.MSAndroid;
    return a && typeof a.takePhoto === 'function' ? a : null;
}
function setUpCamera() {
    const app = appCamera();
    if (!app && !matchMedia('(pointer: coarse) and (hover: none)').matches)
        return;
    const btn = h('button', { type: 'button', class: 'btn btn-secondary', id: 'camera-btn', dataset: app ? { app: '' } : { webOnly: '' } }, CAMERA_BUTTON);
    $('pick-actions').append(btn);
    if (!app) {
        const input = $('camera-input');
        btn.addEventListener('click', () => input.click());
        input.addEventListener('change', () => {
            const files = [...input.files];
            input.value = '';
            loadFiles(files);
        });
        return;
    }
    btn.addEventListener('click', async () => {
        if (btn.disabled)
            return;
        btn.disabled = true;
        let ok = false;
        try {
            ok = (await app.takePhoto()) === true;
        }
        catch {
            ok = false;
        }
        btn.disabled = false;
        if (!ok)
            btn.focus();
    });
    window.addEventListener('msandroid:photo', (ev) => {
        const file = ev.detail && ev.detail.file;
        if (!(file instanceof File))
            return;
        loadFiles([file], { camera: true });
    });
}
function gateOpen() {
    return !!document.querySelector('.sb-gate-overlay');
}
function init() {
    canEncodeWebp().then((ok) => { webpKnown = ok; });
    const input = $('file-input');
    $('choose-btn').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
        const files = [...input.files];
        input.value = '';
        loadFiles(files);
    });
    const zone = $('drop-zone');
    let depth = 0;
    const hasFiles = (ev) => [...(ev.dataTransfer?.types || [])].includes('Files');
    window.addEventListener('dragenter', (ev) => {
        if (!hasFiles(ev))
            return;
        depth += 1;
        zone.classList.add('is-over');
    });
    window.addEventListener('dragleave', () => {
        depth = Math.max(0, depth - 1);
        if (!depth)
            zone.classList.remove('is-over');
    });
    window.addEventListener('dragover', (ev) => {
        if (!hasFiles(ev))
            return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = gateOpen() ? 'none' : 'copy';
    });
    window.addEventListener('drop', (ev) => {
        if (!hasFiles(ev))
            return;
        ev.preventDefault();
        depth = 0;
        zone.classList.remove('is-over');
        if (gateOpen() || state.busy)
            return;
        loadFiles(ev.dataTransfer.files);
    });
    $('reset-btn').addEventListener('click', () => {
        resetAll();
        document.querySelector('input[name="resize"][value="none"]').checked = true;
        $('format-select').value = 'same';
        $('background-input').value = '#ffffff';
        showPickErrors([]);
        announce('Cleared. Choose pictures to start again.');
        $('choose-btn').focus();
    });
    $('meta-groups').addEventListener('change', (ev) => {
        const all = ev.target.closest('.ms-tier-check');
        if (all) {
            for (const r of state.rows) {
                if (r.tier !== all.dataset.tier)
                    continue;
                if (all.checked)
                    state.selected.add(r.id);
                else
                    state.selected.delete(r.id);
            }
            syncSelectionUi();
            choicesChanged();
            announce($('select-count').textContent);
            return;
        }
        const box = ev.target.closest('.ms-check');
        if (!box)
            return;
        if (box.checked)
            state.selected.add(box.dataset.id);
        else
            state.selected.delete(box.dataset.id);
        syncSelectionUi();
        choicesChanged();
    });
    $('meta-groups').addEventListener('click', (ev) => {
        const toggle = ev.target.closest('.ms-tier-toggle');
        if (!toggle)
            return;
        setTierOpen(toggle.dataset.tier, toggle.getAttribute('aria-expanded') !== 'true');
    });
    wireHideTool();
    $('crop-toggle').addEventListener('change', (ev) => setCropOn(ev.target.checked));
    $('crop-ratios').addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-ratio]');
        if (!btn)
            return;
        applyRatio(btn.dataset.ratio);
        choicesChanged();
    });
    const layer = $('crop-layer');
    layer.addEventListener('pointerdown', onCropPointerDown);
    layer.addEventListener('pointermove', onCropPointerMove);
    layer.addEventListener('pointerup', onCropPointerUp);
    layer.addEventListener('pointercancel', onCropPointerUp);
    $('crop-box').addEventListener('keydown', onCropKey);
    const editCard = $('edit-card');
    const isName = (ev) => ev.target.id === 'name-input';
    editCard.addEventListener('change', (ev) => {
        if (!isName(ev))
            choicesChanged();
    });
    editCard.addEventListener('input', (ev) => {
        if (isName(ev))
            return;
        const field = ev.target.closest('.ms-radio-row')?.querySelector('input[type="radio"]');
        if (field && ev.target.type === 'text')
            field.checked = true;
        choicesChanged();
    });
    $('name-input').addEventListener('input', () => {
        renameResults();
        refreshDerived();
    });
    $('go-btn').addEventListener('click', run);
    setUpCamera();
    if (typeof ResizeObserver === 'function')
        new ResizeObserver(() => layoutStage()).observe($('preview-wrap'));
    window.addEventListener('resize', layoutStage);
}
init();
