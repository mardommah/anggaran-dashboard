import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const root = join(process.cwd(), 'dist');
async function files(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => {
    const full = join(path, entry.name);
    return entry.isDirectory() ? files(full) : Promise.resolve([full]);
  }))).flat();
}
const assets = (await files(root))
  .filter(path => !path.endsWith('/sw.js'))
  .map(path => '/' + relative(root, path).split(sep).join('/'));
const hash = createHash('sha256');
for (const asset of assets.sort()) {
  hash.update(asset);
  hash.update(await readFile(join(root, asset.slice(1))));
}
const version = hash.digest('hex').slice(0, 12);
const source = `const CACHE='anggaran-shell-${version}';
const PRECACHE=${JSON.stringify(assets)};
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PRECACHE)));self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('anggaran-shell-')&&key!==CACHE).map(key=>caches.delete(key)))));self.clients.claim()});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;const request=event.request;if(request.mode==='navigate'){event.respondWith(fetch(request).catch(()=>caches.match('/index.html')));return}event.respondWith(caches.match(request).then(cached=>cached||fetch(request)))});
`;
await writeFile(join(root, 'sw.js'), source);
