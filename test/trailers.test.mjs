import test from 'node:test';
import assert from 'node:assert/strict';
import { openSync, closeSync, readSync, readFileSync, statSync } from 'node:fs';
import { TRAILERS, screeningMarkup } from '../lib/trailers.mjs';
import { translate } from '../lib/i18n.mjs';

const asset = name => new URL('../assets/' + name, import.meta.url);
const seconds = stamp => stamp.split(':').reduce((s,v) => 60*s + Number(v), 0);

test('one on-demand player opens on the current festival before both first-edition reels', () => {
  const markup = screeningMarkup();
  assert.deepEqual(TRAILERS.map(t => t.key), ['trailer','first-teaser','first-closing']);
  assert.equal((markup.match(/<video\b/g) || []).length, 1);
  assert.doesNotMatch(markup, /\.mp4/);
  assert.deepEqual(Array.from(markup.matchAll(/aria-pressed="(\w+)"/g), m => m[1]), ['true','false','false']);
  for (const {key,title,duration} of TRAILERS) {
    assert.ok(markup.includes(key + '.webp') && markup.includes(title) && markup.includes(duration));
    assert.doesNotMatch(translate(title), /\p{Script=Han}/u);
    assert.equal(readFileSync(asset(key + '.webp')).toString('ascii',8,12), 'WEBP');
    const file = asset(key + '.mp4');
    assert.ok(statSync(file).size < 100 * 1024 * 1024);
    const header = Buffer.alloc(128);
    const handle = openSync(file, 'r');
    try { readSync(handle, header, 0, header.length, 0); } finally { closeSync(handle); }
    assert.equal(header.toString('ascii', 4, 8), 'ftyp');
    assert.ok(header.includes('moov'), 'Put the MP4 index first so playback can begin while loading');
  }
});

test('each film has matching, ordered Chinese and English visual descriptions', () => {
  for (const {key,duration} of TRAILERS) {
    const timelines = ['', '-en'].map(suffix => {
      const text = readFileSync(asset(key + suffix + '.vtt'), 'utf8').trim().replaceAll('\r','');
      const [header,...cues] = text.split('\n\n');
      assert.equal(header, 'WEBVTT');
      assert.ok(cues.length > 0);
      let previous = 0;
      return cues.map(cue => {
        const [interval,...words] = cue.split('\n');
        const [start,end] = interval.split(' --> ').map(seconds);
        assert.ok(start >= previous && end > start && end < seconds(duration) + 1);
        assert.ok(words.join('').trim().length > 0);
        previous = end;
        return interval;
      });
    });
    assert.deepEqual(timelines[0], timelines[1], key);
  }
});
