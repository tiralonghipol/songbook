// Bundles every songs/*.cho (or .chordpro / .crd / .pro) into songs/index.json,
// which the page loads in one request. Run by the GitHub Action on each push;
// run it yourself with `node build-index.mjs` to preview locally.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = "songs";
const files = readdirSync(dir).filter(f => /\.(cho|chordpro|crd|pro)$/i.test(f)).sort();
const songs = files.map(file => ({ file, text: readFileSync(`${dir}/${file}`, "utf8") }));
writeFileSync(`${dir}/index.json`, JSON.stringify(songs));
console.log(`Indexed ${songs.length} songs`);
