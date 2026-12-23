import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const app = join(root, 'extension');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const manifest = json(join(app, 'manifest.json'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.version, json(join(root, 'package.json')).version);
assert.deepEqual(manifest.permissions, ['storage', 'contextMenus', 'alarms', 'declarativeNetRequest']);
assert(!manifest.host_permissions && !manifest.optional_host_permissions);
const files = ['network-ads.mjs','ubol.mjs','ubol-catalog.json',manifest.action.default_popup, manifest.background.service_worker,
  manifest.options_page, ...Object.values(manifest.icons),
  ...manifest.content_scripts.flatMap(group => [...group.css, ...group.js])];

for (const name of readdirSync(app)) {
  if (name.endsWith('.html')) {
    // Only the user-opened policy link is external. Still check all script and asset URLs.
    const html = read(join(app, name));
    const policy = '<a href="https://github.com/NeiLianSheng/FeedSieve/blob/main/docs/PRIVACY.md" target="_blank" rel="noopener noreferrer">';
    const links = (name==='options.html' ? html.replace(policy,'') : html).matchAll(/(?:src|href)="([^"#?]+)/g);
    for (const [, link] of links) files.push(link);
  }
  if (name.endsWith('.js') || name.endsWith('.mjs')) {
    execFileSync(process.execPath, ['--check', join(app, name)]);
  }
}
files.push('local/tokenizer.mjs', 'local/NOTICE.txt', 'local/Apache-2.0.txt',
  'local/ORT-License.txt', 'local/ORT-Notices.txt');
for (const file of files) assert(statSync(join(app, file)).isFile(), file);

const hashes = json(join(root, 'scripts/assets.json'));
for (let i = 0; i < 62; i++) assert(hashes['rows-' + i + '.bin']);
for (const [file, expected] of Object.entries(hashes)) {
  const data = readFileSync(join(app, 'local', file));
  assert.equal(createHash('sha256').update(data).digest('hex'), expected, file);
}

for (const dir of [root, join(root, 'docs')]) {
  for (const name of readdirSync(dir).filter(file => file.endsWith('.md'))) {
    const doc = join(dir, name);
    const links = read(doc).matchAll(/\]\(([^)]+)\)|(?:href|src)="([^"]+)"/g);
    for (const [, md, html] of links) {
      const target = (md || html).split('#')[0];
      if (!target || /^https:\/\//.test(target)) continue;
      assert(statSync(resolve(dirname(doc), target)), name + ' -> ' + target);
    }
  }
}
console.log('PASS manifest, scripts, local links and', Object.keys(hashes).length, 'asset hashes');
