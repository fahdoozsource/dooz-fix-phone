import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') && entry.name !== 'googlee174a4bc68f7692d.html' ? [path] : [];
  });
}
const pages = htmlFiles(publicDir);
const widget = readFileSync(join(publicDir, 'zimil-widget.js'), 'utf8');
const css = readFileSync(join(publicDir, 'zimil-widget.css'), 'utf8');

test('zimil widget is loaded on every site HTML page', () => {
  assert.ok(pages.length >= 20, 'expected the main, privacy, shield and guide pages');
  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    const name = relative(publicDir, page);
    assert.match(html, /<script src="\/zimil-widget\.js" defer><\/script>/, name + ' is missing the widget script');
    assert.match(html, /<link rel="stylesheet" href="\/zimil-widget\.css">/, name + ' is missing the widget styles');
  }
});

test('zimil launcher is a small fixed circular bubble with touch dragging enabled', () => {
  assert.match(css, /#zimilBtn\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /#zimilBtn\s*\{[^}]*border-radius:\s*50%/s);
  assert.match(css, /#zimilBtn\s*\{[^}]*width:\s*56px/s);
  assert.match(css, /#zimilBtn\s*\{[^}]*touch-action:\s*none/s);
});

test('zimil bubble supports pointer dragging, keyboard movement and saved position', () => {
  for (const eventName of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    assert.ok(widget.includes("'" + eventName + "'"), 'missing ' + eventName);
  }
  assert.ok(widget.includes('ArrowLeft') && widget.includes('ArrowRight'));
  assert.ok(widget.includes('localStorage.setItem'));
  assert.ok(widget.includes('localStorage.getItem'));
  assert.ok(widget.includes("fetch('/api/zimil-chat'"));
  assert.ok(widget.includes('input.maxLength = MAX'));
});

test('zimil styles are external so the Shield CSP keeps working', () => {
  assert.doesNotMatch(widget, /createElement\(['"]style['"]\)/);
  assert.match(css, /#zimilPanel/);
});
