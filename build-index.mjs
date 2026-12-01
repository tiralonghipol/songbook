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
// Contractions that are never real words on their own ("cant", "wont", "ill", "its", "were" are, so they're not here)
const MISSING_APOSTROPHE = Object.fromEntries(
  ("dont:don't doesnt:doesn't didnt:didn't isnt:isn't arent:aren't wasnt:wasn't werent:weren't hasnt:hasn't " +
   "havent:haven't couldnt:couldn't wouldnt:wouldn't shouldnt:shouldn't aint:ain't im:I'm ive:I've youre:you're " +
   "youve:you've youll:you'll theyre:they're theyve:they've thats:that's whats:what's whos:who's whyd:why'd " +
   "yall:y'all everythings:everything's couldve:could've wouldve:would've shouldve:should've").split(" ").map(p => p.split(":")));
// Languages a song can be tagged with (same list as index.html, scripts/spelling.py and the request form)
const LANGUAGES = ["english", "norwegian", "italian", "spanish", "french"];
const songs = files.map(file => {
  const text = readFileSync(`${dir}/${file}`, "utf8");
  // Every song is tagged with exactly one language, e.g. {tags: french}
  const tags = [...text.matchAll(/^\{\s*tags?\s*:([^}]*)\}/gim)].flatMap(m => m[1].split(",").map(t => t.trim().toLowerCase()));
  const langs = tags.filter(t => LANGUAGES.includes(t));
  if (langs.length !== 1) errors.push(`${file}: needs exactly one language tag (${LANGUAGES.join(", ")}), e.g. {tags: english}` +
    (langs.length ? ` — it has ${langs.join(", ")}` : ""));
  // The English-only checks (missing apostrophes) run on English songs
  const english = langs[0] === "english";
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
    // Clear typos in the lyrics (directives and chords aside)
    if (/^\s*\{/.test(line)) return;
    const words = line.replace(/\[[^\]]*\]/g, "").match(/[\p{L}'’]+/gu) || [];
    for (const w of words) {
      // a word glued to a copy of itself by copy-paste: "lipsticklipstick", "AlmostAlmost"
      const glued = w.match(/^([\p{L}'’]{3,})\1$/iu);
      if (glued && new Set(glued[1].toLowerCase()).size >= 3) errors.push(`${file}:${i + 1}: "${w}" looks doubled by copy-paste — "${glued[1]}"?`);
      // English contraction written without its apostrophe: "dont", "Ive"
      const fix = english && MISSING_APOSTROPHE[w.toLowerCase()];
      if (fix) errors.push(`${file}:${i + 1}: "${w}" → "${/^[A-Z]/.test(w) || fix.startsWith("I'") ? fix[0].toUpperCase() + fix.slice(1) : fix}"`);
    }
  });
  return { file, text, added: addedDate(`${dir}/${file}`) };
});

// ---- Spelling consistency across songs -------------------------------------------------
// The same artist must be spelled the same way everywhere ("Sum 41" vs "Sum41" vs "sum 41"), and a
// song must not be in the songbook twice under different file names.
// Artists that really are different but look alike can be listed here:
const DIFFERENT_ARTISTS = [];   // e.g. [["Hannes", "Hanne"]]
const meta = (text, key) => (text.match(new RegExp(`^\\{\\s*${key}\\s*:\\s*(.*?)\\s*\\}\\s*$`, "m")) || [])[1] || "";
const simple = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/^the\s+/, "").replace(/[^a-z0-9æøå]/g, "");
function similarity(a, b) {            // 1 - Levenshtein distance / longer length
  if (a === b) return 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
}
const allowed = (a, b) => DIFFERENT_ARTISTS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const artists = new Map();             // exact spelling -> first file using it
for (const { file, text } of songs) { const a = meta(text, "artist"); if (a && !artists.has(a)) artists.set(a, file); }
const names = [...artists.keys()];
for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
  const [a, b] = [names[i], names[j]], [sa, sb] = [simple(a), simple(b)];
  if (allowed(a, b) || !sa || !sb) continue;
  if (sa === sb || (Math.min(sa.length, sb.length) >= 4 && similarity(sa, sb) >= 0.85))
    errors.push(`artist spelled two ways: "${a}" (${artists.get(a)}) and "${b}" (${artists.get(b)}) — use one spelling`);
}
for (let i = 0; i < songs.length; i++) for (let j = i + 1; j < songs.length; j++) {
  const [x, y] = [songs[i], songs[j]];
  const sameArtist = simple(meta(x.text, "artist")) === simple(meta(y.text, "artist"));
  const tx = simple(meta(x.text, "title") || meta(x.text, "t")), ty = simple(meta(y.text, "title") || meta(y.text, "t"));
  if (sameArtist && tx && ty && (tx === ty || similarity(tx, ty) >= 0.9))
    errors.push(`${y.file}: looks like the same song as ${x.file} — keep one`);
}

if (errors.length) {
  console.error(`Found ${errors.length} problem(s):\n  ` + errors.join("\n  "));
  process.exit(1);
}
writeFileSync(`${dir}/index.json`, JSON.stringify(songs));
console.log(`Indexed ${songs.length} songs`);
