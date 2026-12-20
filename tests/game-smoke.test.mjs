import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

test('the game document contains a runnable inline game script', () => {
  assert.equal(scripts.length, 1, 'expected one self-contained game script');
  assert.ok(scripts[0][1].trim().length > 1000, 'game script should not be empty');
  assert.doesNotThrow(() => new Script(scripts[0][1]), 'inline JavaScript must parse');
});

test('mobile viewport and safe-area support remain present', () => {
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);
  assert.match(html, /env\(safe-area-inset-top/);
  assert.match(html, /env\(safe-area-inset-bottom/);
});

test('the game loop caps frame delta and uses animation frames', () => {
  assert.match(html, /function frame\(ms\)[\s\S]{0,180}clamp\(\(ms-prev\)\/1000,0,\.22\)/);
  assert.match(html, /requestAnimationFrame\(frame\)/);
});

test('touch controls clean up interrupted pointer gestures', () => {
  assert.match(html, /onpointercancel=el\.onlostpointercapture=e=>endStick\(e,false\)/);
  assert.match(html, /window\.addEventListener\('blur',\(\)=>\{held=\{\};resetStick\(\)\}\)/);
});

test('an app switch pauses an active rescue run', () => {
  assert.match(html, /document\.addEventListener\('visibilitychange',[\s\S]{0,100}if\(document\.hidden&&state==='run'\)pause\(\)/);
});

test('special vault copy matches its one-choice high-quality reward', () => {
  assert.match(html, /从最多三项高品质强化中选择一项/);
  assert.doesNotMatch(html, /获得全部可用强化各一次/);
  assert.match(html, /slice\(0,Math\.min\(3,pool\.length\)\)/);
  assert.match(html, /选择一项高品质强化/);
});
