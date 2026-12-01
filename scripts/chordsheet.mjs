// Converts a pasted chord sheet (chords on their own line above the lyrics, as on Ultimate Guitar
// and most chord sites) into ChordPro, keeping every chord exactly where it sits above the words.
//
//   node scripts/chordsheet.mjs < sheet.txt > song.cho
//   node scripts/chordsheet.mjs --field "Chord sheet" < issue-body.md > song.cho
//   node scripts/chordsheet.mjs --field "Chord sheet|Song" < issue-body.md > song.cho
//
// With --field, the input is a GitHub issue-form body and only that field is converted
// ("A|B": the first of those fields that has text, for forms that name it differently).
// Prints nothing when the text doesn't look like a chord sheet (e.g. plain lyrics), so callers can
// tell the two apart. Lyrics are never added or changed: the words are exactly what was pasted.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Same chord pattern as index.html / build-index.mjs
const IS_CHORD = /^(N\.?C\.?|[A-G][#b]?(?:maj|min|sus|dim|aug|add|m|M|°|\+|\d|\(|\)|#|b|\/|[A-G])*\*?)$/;
const EXTRA = /^(\||\|\||\/|-+|%|\(?x\s*\d+\)?|\(?\d+x\)?|\.\.\.?|\*)$/i;   // bars, repeats, dashes
const HEADER = /^\s*\[([^\]]+)\]\s*$/;
const TAB = /^\s*[eBGDAEbgda]\s*[|:]/;

export function isChordLine(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  const chords = tokens.filter(t => IS_CHORD.test(t.replace(/^\(|\)$/g, "")));
  return chords.length > 0 && tokens.every(t => IS_CHORD.test(t.replace(/^\(|\)$/g, "")) || EXTRA.test(t));
}

function sectionType(label) {
  const l = label.toLowerCase();
  if (/pre-?chorus|post-?chorus/.test(l)) return "verse";
  if (/chorus|refr/.test(l)) return "chorus";
  if (/bridge|mellomspill/.test(l)) return "bridge";
  return "verse";
}

// Put each chord of `chordLine` into `lyric` at the same column
function merge(chordLine, lyric) {
  const chords = [...chordLine.matchAll(/\S+/g)].map(m => ({ col: m.index, chord: m[0] }));
  let out = lyric.padEnd(Math.max(lyric.length, ...chords.map(c => c.col)), " ");
  for (const { col, chord } of chords.reverse()) {
    const c = chord.replace(/^\(|\)$/g, "");
    const mark = IS_CHORD.test(c) ? `[${c}]` : (EXTRA.test(chord) ? "" : chord);
    out = out.slice(0, col) + mark + out.slice(col);
  }
  return out.replace(/\s+$/, "");
}

function chordOnly(chordLine) {
  return chordLine.trim().split(/\s+/).map(t => {
    const c = t.replace(/^\(|\)$/g, "");
    return IS_CHORD.test(c) ? `[${c}]` : t;
  }).join(" ");
}

export function convert(text) {
  const lines = text.replace(/\r/g, "").replace(/\t/g, "    ").split("\n").map(l => l.replace(/\s+$/, ""));
  if (lines.filter(isChordLine).length < 2) return "";          // not a chord sheet
  const out = [], meta = [];
  let open = null, inTab = false;
  const close = () => { if (open) out.push(`{end_of_${open}}`, ""); open = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const capo = line.match(/^\s*capo\s*[:\-]?\s*(\d+)/i);
    if (capo) { meta.push(`{capo: ${capo[1]}}`); continue; }
    const key = line.match(/^\s*key\s*[:\-]\s*([A-G][#b]?m?)\s*$/i);
    if (key) { meta.push(`{key: ${key[1]}}`); continue; }
    if (TAB.test(line)) {
      if (!inTab) { out.push("{start_of_tab}"); inTab = true; }
      out.push(line.trim()); continue;
    }
    if (inTab) { out.push("{end_of_tab}"); inTab = false; }
    const h = line.match(HEADER);
    if (h && !IS_CHORD.test(h[1].trim())) {
      close();
      const label = h[1].trim();
      open = sectionType(label);
      out.push(`{start_of_${open}: ${label}}`);
      continue;
    }
    if (!line.trim()) { if (out.length && out.at(-1) !== "") out.push(""); continue; }
    if (isChordLine(line)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !HEADER.test(next) && !TAB.test(next)) {
        out.push(merge(line, next)); i++;                        // chords over the line below
      } else {
        out.push(chordOnly(line));                               // intro, solo, chords on their own
      }
      continue;
    }
    out.push(line.trim() ? line.replace(/^\s+/, "") : "");       // a lyric line with no chords
  }
  if (inTab) out.push("{end_of_tab}");
  close();
  // blank lines just inside a section's end are noise
  const body = out.join("\n").replace(/\n+(\{end_of_\w+\})/g, "\n$1").replace(/\n{3,}/g, "\n\n").trim();
  return (meta.length ? [...new Set(meta)].join("\n") + "\n\n" : "") + body + "\n";
}

// The text of one field of a GitHub issue-form body ("### Label" … next "### ")
export function issueField(body, label) {
  const m = body.replace(/\r/g, "").match(new RegExp(`^###\\s+${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\n([\\s\\S]*?)(?=^###\\s|(?![\\s\\S]))`, "m"));
  if (!m) return "";
  let v = m[1].trim();
  if (v === "_No response_") return "";
  const fenced = v.match(/^```[\w-]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : v;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let text = readFileSync(0, "utf8");
  const f = process.argv.indexOf("--field");
  if (f > 0) text = process.argv[f + 1].split("|").map(label => issueField(text, label)).find(Boolean) || "";
  process.stdout.write(convert(text));
}
