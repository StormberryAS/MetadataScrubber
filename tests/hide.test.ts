// Hide parts (1.2.0): the parts that need no page, run as they ship (src/hide.js). The drawing,
// the pointer handling and the check after the save are tested in the browser (tests/e2e.ts).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PICTURE_HOLDING_ID, cleanColour, hideItemBounds, hideItemTouches, holdsPicture, isOneEmoji } from '#src/hide.js';
import type { HideItem } from '#src/hide.js';

describe('the ids that can hold a picture', () => {
  // Every id the engine can give to something that holds a picture of its own.
  const holders = [
    'exif:thumbnail', 'irb:thumbnail', 'jpeg:jfif-thumbnail', 'heic:thumbnail', 'heic:extra-image', 'heic:aux-image',
    'jpeg:trailing:gain-map', 'jpeg:trailing:gain-map:colour', 'jpeg:trailing:preview', 'jpeg:trailing:mpf-image', 'jpeg:trailing:picture',
    'jpeg:trailing:motion-video', 'jpeg:trailing:padding', 'jpeg:trailing:unknown', 'jpeg:trailing:samsung',
    'heic:gain-map', 'xmp:gainmap', 'xmp:gainmap-copy', 'jpeg:mpf', 'jpeg:mpf:embedded', 'jpeg:mpf:extra', 'jpeg:mpf:ids', 'jpeg:mpf:layout',
    'jpeg:c2pa', 'png:c2pa', 'webp:c2pa', 'heic:c2pa',
    'png:trailing', 'webp:trailing', 'png:iend-data', 'jpeg:stray', 'exif:extra-copies', 'xmp:extra-copies', 'irb:embedded', 'heic:item:12', 'xmp:extended',
  ];
  const harmless = ['exif:make', 'exif:orientation', 'exif:datetimeoriginal', 'icc:profile', 'png:text', 'xmp:creator', 'iptc:caption', 'jpeg:comment', 'exif:gps'];
  test('each of them is found', () => {
    for (const id of holders) assert.ok(holdsPicture(id), id);
  });
  test('ordinary details are not', () => {
    for (const id of harmless) assert.ok(!holdsPicture(id), id);
  });
  test('the constant carries no flag that would make a match depend on earlier calls', () => {
    assert.equal(PICTURE_HOLDING_ID.global, false);
    assert.equal(PICTURE_HOLDING_ID.sticky, false);
  });
});

describe('one emoji', () => {
  const accepted: [string, string][] = [
    ['a face', '\u{1F642}'],
    ['a heart with its emoji selector', '❤️'],
    ['a star', '⭐'],
    ['a thumbs up with a skin tone', '\u{1F44D}\u{1F3FD}'],
    ['a flag of two regional indicators', '\u{1F1F3}\u{1F1F4}'],
    ['a family joined by zero width joiners', '\u{1F468}‍\u{1F469}‍\u{1F467}'],
    ['a rainbow flag', '\u{1F3F3}️‍\u{1F308}'],
    ['the flag of Scotland (tag characters)', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}'],
    ['a keycap', '1️⃣'],
  ];
  const refused: [string, string][] = [
    ['nothing', ''],
    ['letters', 'ab'],
    ['one letter', 'a'],
    ['a digit', '1'],
    ['two emoji', '\u{1F642}\u{1F642}'],
    ['an emoji and a letter', '\u{1F642}a'],
    ['two flags', '\u{1F1F3}\u{1F1F4}\u{1F1F8}\u{1F1EA}'],
    ['one regional indicator', '\u{1F1F3}'],
    ['a space', ' '],
  ];
  for (const fallback of [false, true]) {
    describe(fallback ? 'without Intl.Segmenter' : 'with Intl.Segmenter', () => {
      const run = <T>(fn: () => T): T => {
        const saved = Intl.Segmenter;
        if (fallback) (Intl as { Segmenter?: unknown }).Segmenter = undefined;
        try {
          return fn();
        } finally {
          (Intl as { Segmenter?: unknown }).Segmenter = saved;
        }
      };
      for (const [name, text] of accepted) test(`accepts ${name}`, () => assert.ok(run(() => isOneEmoji(text)), JSON.stringify(text)));
      for (const [name, text] of refused) test(`refuses ${name}`, () => assert.ok(!run(() => isOneEmoji(text)), JSON.stringify(text)));
    });
  }
});

describe('where a hidden part lies', () => {
  const region = { x: 100, y: 100, w: 200, h: 200 };
  const rect = (x: number, y: number, w: number, h: number): HideItem => ({ kind: 'rect', x, y, w, h, colour: '#000000' });
  test('a shape wholly outside the region does not touch it', () => {
    assert.ok(!hideItemTouches(rect(0, 0, 100, 100), region));
    assert.ok(!hideItemTouches(rect(300, 150, 40, 40), region));
  });
  test('a shape that overlaps by a pixel touches it', () => {
    assert.ok(hideItemTouches(rect(0, 0, 101, 101), region));
    assert.ok(hideItemTouches(rect(299, 299, 40, 40), region));
  });
  test('a stroke is as wide as its brush: its round end reaches in', () => {
    const stroke = (x: number): HideItem => ({ kind: 'stroke', width: 20, colour: '#000000', points: [{ x, y: 200 }, { x, y: 220 }] });
    assert.ok(!hideItemTouches(stroke(85), region));
    assert.ok(hideItemTouches(stroke(95), region));
  });
  test('an emoji reaches further than half its size, so a miss never leaves one unhidden unannounced', () => {
    const emoji = (cx: number): HideItem => ({ kind: 'emoji', cx, cy: 200, size: 100, emoji: '\u{1F642}' });
    const b = hideItemBounds(emoji(0));
    assert.ok(b.x1 > 50, 'the box is wider than half the size');
    assert.ok(hideItemTouches(emoji(40), region));
    assert.ok(!hideItemTouches(emoji(-100), region));
  });
});

describe('colours', () => {
  test('only #rrggbb is accepted, in lower case', () => {
    assert.equal(cleanColour('#D62828'), '#d62828');
    for (const bad of ['red', '#fff', '#ff000080', 'rgb(0,0,0)', '', null, undefined, 5]) assert.equal(cleanColour(bad), null, String(bad));
  });
});
