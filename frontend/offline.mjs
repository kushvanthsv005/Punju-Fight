import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map(
    (f) =>
      (f.parentPath || f.path).replaceAll("\\", "/").slice(4) + "/" + f.name,
  );
const hash = createHash("sha256");
for (const f of files) hash.update(readFileSync("dist" + f));
const version = "punju-" + hash.digest("hex").slice(0, 12);
writeFileSync(
  "dist/sw.js",
  `
const key='${version}',urls=${JSON.stringify([...files, "/"])}
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(urls))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('punju-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin===location.origin && e.request.method==='GET' && urls.includes(u.pathname))e.respondWith(caches.open(key).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)))
})
`,
);
