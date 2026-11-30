// Checks every songs/*.cho (or .chordpro / .crd / .pro) and bundles them into
// songs/index.json, which the page loads in one request.
// Run by the Build & deploy workflow; run it yourself with `node build-index.mjs`.
// Exits with an error (failing the build) if a song is broken.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = "songs";
const files = readdirSync(dir).filter(f => /\.(cho|chordpro|crd|pro)$/i.test(f)).sort();
const errors = [];
const songs = files.map(file => {
  const text = readFileSync(`${dir}/${file}`, "utf8");
  if (!/^\{\s*(title|t)\s*:\s*\S/m.test(text)) errors.push(`${file}: missing {title: ...}`);
  // every {start_of_x} needs a matching {end_of_x} before the next section starts
  let open = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const m = line.trim().match(/^\{\s*(start_of_|end_of_|so|eo)(\w+?)\s*(?::.*)?\}$/i);
    if (!m) return;
    const kind = { c: "chorus", v: "verse", b: "bridge", t: "tab" }[m[2].toLowerCase()] || m[2].toLowerCase();
    const isStart = /^(start_of_|so)$/i.test(m[1]);
    if (isStart) { if (open) errors.push(`${file}:${i + 1}: {start_of_${kind}} before {end_of_${open}}`); open = kind; }
    else { if (open !== kind) errors.push(`${file}:${i + 1}: {end_of_${kind}} without a matching start`); open = null; }
  });
  if (open) errors.push(`${file}: {start_of_${open}} is never closed`);
  return { file, text };
});

if (errors.length) {
  console.error(`Found ${errors.length} problem(s):\n  ` + errors.join("\n  "));
  process.exit(1);
}
writeFileSync(`${dir}/index.json`, JSON.stringify(songs));
console.log(`Indexed ${songs.length} songs`);
