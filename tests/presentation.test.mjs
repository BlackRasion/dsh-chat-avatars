import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';


const root = new URL('../', import.meta.url);
for (const path of ['README.md', 'AGENTS.md', 'docs/product.md']) {
  test('local links in ' + path, () => {
    const file = new URL(path, root);
    for (const [, href] of readFileSync(file, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
      const url = new URL(href, file);
      if (url.protocol === 'file:') assert.ok(existsSync(url), href);
    }
  });
}
test('thinking preview uses a continuous contour and respects reduced motion', () => {
  const css = readFileSync(new URL('src/motion.css', root), 'utf8')
  assert.doesNotMatch(css, /dotted|•••/)
  assert.match(css, /prefers-reduced-motion:no-preference/)
})

test('published DSH card metadata and its local resources resolve', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root)))
  const icon = readFileSync(new URL(pkg.icon, root),'utf8')
  assert.match(icon, /^<svg /)
  assert.ok(Buffer.byteLength(icon) <= 32*1024)
  assert.doesNotMatch(icon, /<script|<image|href\s*=/i)
  for (const lang of ['en','zh']) {
    const ref = import.meta.resolve(pkg.name + '/locale/' + lang + '.json')
    const {meta} = JSON.parse(readFileSync(new URL(ref)))
    assert.ok(meta.title && meta.description)
    assert.match(meta.detail,/^docs\/guide(\.zh)?\.md$/)
    assert.ok(readFileSync(new URL(meta.detail, root),'utf8').includes(meta.title))
  }
})
