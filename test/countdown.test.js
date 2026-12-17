'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function sliceBetween(startMark, endMark) {
  const start = html.indexOf(startMark);
  const end = html.indexOf(endMark);
  assert.ok(start !== -1 && end > start, 'missing ' + startMark);
  return html.slice(start, end);
}

function load(code) {
  const sandbox = {};
  vm.runInNewContext(code, sandbox);
  return sandbox;
}

const parse = load(sliceBetween('/* ==== PARSE (also unit-tested) ==== */', '/* ==== END PARSE ==== */'));
const warn = load(sliceBetween('/* ==== WARN CUES ==== */', '/* ==== END WARN CUES ==== */'));

test('red pulse covers the second the countdown hits 60s', function () {
  assert.strictEqual(warn.WARN_MINUTE_MS, 60000);
  assert.strictEqual(warn.WARN_PULSE_MS, 1000);
  assert.strictEqual(warn.warningClass(60000), 'warn-minute');
  assert.strictEqual(warn.warningClass(59001), 'warn-minute');
  assert.strictEqual(warn.warningClass(59000), '');
  assert.strictEqual(warn.warningClass(60001), '');
});

test('yellow pulse covers the second the countdown hits 20s', function () {
  assert.strictEqual(warn.WARN_TWENTY_MS, 20000);
  assert.strictEqual(warn.warningClass(20000), 'warn-twenty');
  assert.strictEqual(warn.warningClass(19001), 'warn-twenty');
  assert.strictEqual(warn.warningClass(19000), '');
  assert.strictEqual(warn.warningClass(20001), '');
});

test('warning pulses do not replace the send flash or the open countdown', function () {
  assert.strictEqual(warn.warningClass(250), '');
  assert.strictEqual(warn.warningClass(0), '');
  assert.strictEqual(warn.warningClass(-100), '');
  assert.strictEqual(warn.warningClass(1500), '');
  assert.strictEqual(warn.warningClass(30000), '');
  assert.strictEqual(warn.warningClass(90000), '');
});

test('tick wires both warning classes without dropping the GO flash', function () {
  assert.match(html, /warningClass\(r\)/);
  assert.match(html, /warn-minute/);
  assert.match(html, /warn-twenty/);
  assert.match(html, /setRootClass\('flash'\)/);
  assert.match(html, /classList\.remove\('flash', 'now-state', 'warn-minute', 'warn-twenty'\)/);
});

test('hash prefill wins over the query string', function () {
  const src = parse.getPrefillSource('#land=21:00:00:000&dur=1:02:03', '?land=23:00:00:000&dur=0:47:13');
  assert.strictEqual(src.land, '21:00:00:000');
  assert.strictEqual(src.dur, '1:02:03');
  const fallback = parse.getPrefillSource('#note', '?send=22:12:47:000');
  assert.strictEqual(fallback.send, '22:12:47:000');
});

test('?land=...&b=... fills landing time and base36 travel', function () {
  const travel = 47 * 60 + 13;
  const params = parse.parseQueryString('?land=23%3A00%3A00%3A000&b=' + travel.toString(36) + '&lbl=Nuke');
  const land = parse.landingSpecFromParams(params);
  assert.strictEqual(land.ok, true);
  assert.strictEqual(parse.formatTimeInput(land), '23:00:00:000');
  assert.strictEqual(parse.durationFromParams(params), '0:47:13');
  assert.strictEqual(params.lbl, 'Nuke');
});

test('?a=...&b=... fills landing epoch and base36 travel', function () {
  const epoch = Date.UTC(2026, 11, 7, 23, 0, 0) / 1000;
  const travel = 47 * 60 + 13;
  const params = parse.parseQueryString('?a=' + epoch.toString(36) + '&b=' + travel.toString(36));
  const land = parse.landingSpecFromParams(params);
  assert.strictEqual(land.ok, true);
  assert.strictEqual(parse.formatTimeInput(land), 'on 07.12.2026 at 23:00:00:000');
  assert.strictEqual(parse.durationFromParams(params), '0:47:13');
  assert.strictEqual(parse.prefillHasKeys(params), true);
});
