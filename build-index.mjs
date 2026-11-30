// Checks every songs/*.cho (or .chordpro / .crd / .pro) and bundles them into
// songs/index.json, which the page loads in one request.
// Run by the Build & deploy workflow; run it yourself with `node build-index.mjs`.
// Exits with an error (failing the build) if a song is broken.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// When a song was added: the date of the commit that first added its file (following renames).
// Songs not committed yet (e.g. while editing locally) get the current time.
function addedDate(path) {
  try {
    const out = execFileSync("git", ["log", "--follow", "--diff-filter=A", "--format=%aI", "--", path],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").pop();
    if (out) return out;
  } catch {}
  return new Date().toISOString();
}

const dir = "songs";
// Same chord pattern as index.html
const IS_CHORD = /^(N\.?C\.?|[A-G][#b]?(?:maj|min|sus|dim|aug|add|m|M|°|\+|\d|\(|\)|#|b|\/|[A-G])*\*?)$/;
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
  // A section is written in full only once; a word-for-word repeat must be a reference instead
  // ({chorus}, {chorus: Label} or {c: Label}), so readers can jump back to the highlighted original.
  const seen = new Map();
  let sec = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const d = line.trim().match(/^\{\s*(start_of_|end_of_|so|eo)(\w+?)\s*(?::\s*(.*?))?\s*\}$/i);
    if (d && /^(start_of_|so)$/i.test(d[1]) && !/^t(ab)?$/i.test(d[2])) { sec = { line: i + 1, label: d[3] || d[2], words: [] }; return; }
    if (d) {
      if (sec && sec.words.length) {
        const key = sec.words.join("\n");
        if (seen.has(key)) errors.push(`${file}:${sec.line}: "${sec.label}" repeats "${seen.get(key)}" word for word — use {chorus} or {c: ${seen.get(key)}} instead`);
        else seen.set(key, sec.label);
      }
      sec = null; return;
    }
    if (!sec || /^\{/.test(line.trim())) return;
    const w = line.replace(/\[[^\]]*\]/g, " ").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
    if (w && !/^(x\d+\s*)+$/.test(w)) sec.words.push(w);
  });
  // Bracket text must be a chord ("Am7", "E/G#", "N.C."); labels like [Chorus] belong in {c: …}
  text.split(/\r?\n/).forEach((line, i) => {
    for (const [, inner] of line.matchAll(/\[([^\]]*)\]/g))
      if (!IS_CHORD.test(inner.trim())) errors.push(`${file}:${i + 1}: [${inner}] is not a chord (use {c: ${inner}} for notes)`);
    // Look-alike letters from other alphabets (e.g. a Cyrillic "С") break search
    const odd = line.match(/[\u0370-\u03FF\u0400-\u04FF]/);
    if (odd) errors.push(`${file}:${i + 1}: non-Latin letter "${odd[0]}" (U+${odd[0].codePointAt(0).toString(16).toUpperCase()})`);
  });
  return { file, text, added: addedDate(`${dir}/${file}`) };
});

if (errors.length) {
  console.error(`Found ${errors.length} problem(s):\n  ` + errors.join("\n  "));
  process.exit(1);
}
writeFileSync(`${dir}/index.json`, JSON.stringify(songs));
console.log(`Indexed ${songs.length} songs`);
