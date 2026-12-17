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

test('above 60 seconds stays the normal countdown', function () {
  assert.strictEqual(warn.WARN_MINUTE_MS, 60000);
  assert.strictEqual(warn.warningClass(60001), '');
  assert.strictEqual(warn.warningClass(90000), '');
});

test('60 seconds through just after 20 seconds stays solid yellow', function () {
  assert.strictEqual(warn.warningClass(60000), 'phase-yellow');
  assert.strictEqual(warn.warningClass(40000), 'phase-yellow');
  assert.strictEqual(warn.warningClass(20001), 'phase-yellow');
});

test('20 seconds down to launch stays solid deep red', function () {
  assert.strictEqual(warn.WARN_TWENTY_MS, 20000);
  assert.strictEqual(warn.warningClass(20000), 'phase-red');
  assert.strictEqual(warn.warningClass(10000), 'phase-red');
  assert.strictEqual(warn.warningClass(1500), 'phase-red');
  assert.strictEqual(warn.warningClass(250), 'phase-red');
});

test('steady phases stop at launch and do not cover late time', function () {
  assert.strictEqual(warn.warningClass(0), '');
  assert.strictEqual(warn.warningClass(-100), '');
  assert.ok(!warn.WARN_PULSE_MS, 'phases are continuous, not a one-second pulse');
});

test('tick paints GO before the steady red phase', function () {
  const tick = html.slice(html.indexOf('function tick'), html.indexOf('function pushLog'));
  const flashAt = tick.indexOf("setRootClass('flash')");
  const warnAt = tick.indexOf('warningClass(r)');
  assert.ok(flashAt !== -1 && warnAt !== -1 && flashAt < warnAt);
  assert.match(html, /phase-yellow/);
  assert.match(html, /phase-red/);
  assert.match(html, /#7a0000/);
  assert.match(html, /#ff2020/);
  assert.match(html, /classList\.remove\('flash', 'now-state', 'phase-yellow', 'phase-red'\)/);
  assert.doesNotMatch(html, /twc-warn-pulse/);
  assert.doesNotMatch(html, /warn-minute|warn-twenty|WARN_PULSE_MS/);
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
