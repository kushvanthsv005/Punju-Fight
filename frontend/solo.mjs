// Convert the production client to a fully local, unranked training edition.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const notices = readdirSync("../docs/licenses")
  .map((f) => f + "\n" + readFileSync("../docs/licenses/" + f, "utf8"))
  .join("\n")
  .replaceAll("--", "–");
const bytes = (p) => readFileSync("dist/" + p);
const mime = {
  jpg: "image/jpeg",
  webp: "image/webp",
  mp3: "audio/mpeg",
  svg: "image/svg+xml",
  woff: "font/woff",
  woff2: "font/woff2",
};
const inline = (p) =>
  "data:" + mime[p.split(".").pop()] + ";base64," + bytes(p).toString("base64");
const asset = (ext) =>
  "assets/" + readdirSync("dist/assets").find((p) => p.endsWith(ext));
const css = bytes(asset(".css"))
  .toString()
  .replace(
    /url\((["']?)\/([^)"']+)\1\)/g,
    (_, q, p) => "url(" + inline(p) + ")",
  );
const js = bytes(asset(".js"))
  .toString()
  .replaceAll("/mark.svg", inline("mark.svg"))
  .replaceAll("/cheer.mp3", inline("cheer.mp3"))
  .replaceAll("/cheer2.mpeg", inline("cheer2.mpeg"))
  .replaceAll("/battle-rooster.mpeg", inline("battle-rooster.mpeg"))
  .replaceAll("/village.webp", inline("village.webp"))
  .replaceAll("</script", "<\\/script");
const birds = Object.fromEntries(
  Array.from({ length: 20 }, (_, i) => ["r" + i, inline("r" + i + ".webp")]),
);
writeFileSync(
  "Punju-Fight-Solo.html",
  `<!doctype html><html lang="en" data-solo="true"><!--
${notices}
--><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PUNJU FIGHT | Offline training</title><style>body{margin:0}${css}</style><div id="root"></div><script>window.venueArt=${JSON.stringify(Array.from({ length: 8 }, (_, i) => inline("venue" + i + ".jpg")))};window.portraits=${JSON.stringify(birds)}</script><script type="module">${js}</script></html>`,
);
