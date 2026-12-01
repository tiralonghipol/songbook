// Tests for scripts/chordsheet.mjs (pasted chord sheet → ChordPro). Sample text is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { convert, isChordLine, issueField } from "../scripts/chordsheet.mjs";

const SHEET = `Capo: 2

[Intro]
G   D   Em   C   x2

[Verse 1]
G                D
Paper boats on a rainy street
Em               C
Drifting down to the sea

[Chorus]
C       G
Sing it loud, sing it slow
   D          Em
Everybody let go

[Solo]
e|-----0-----|
B|---1---1---|
`;

test("chords land on the syllable they sit above", () => {
  const out = convert(SHEET);
  assert.match(out, /^\[G\]Paper boats on a \[D\]rainy street$/m);
  assert.match(out, /^\[Em\]Drifting down to \[C\]the sea$/m);
  assert.match(out, /^\[C\]Sing it \[G\]loud, sing it slow$/m);
  assert.match(out, /^Eve\[D\]rybody let \[Em\]go$/m);           // chord over the middle of a word
});

test("sections, chord-only lines, capo and tabs", () => {
  const out = convert(SHEET);
  assert.match(out, /^\{capo: 2\}$/m);
  assert.match(out, /^\{start_of_verse: Intro\}\n\[G\] \[D\] \[Em\] \[C\] x2\n\{end_of_verse\}$/m);
  assert.match(out, /^\{start_of_verse: Verse 1\}$/m);
  assert.match(out, /^\{start_of_chorus: Chorus\}$/m);
  assert.match(out, /^\{start_of_tab\}\ne\|-----0-----\|\nB\|---1---1---\|\n\{end_of_tab\}$/m);
  assert.equal((out.match(/\{start_of_/g) || []).length - (out.match(/\{start_of_tab/g) || []).length,
               (out.match(/\{end_of_/g) || []).length - (out.match(/\{end_of_tab/g) || []).length);
});

test("the words are exactly what was pasted", () => {
  const words = s => s.replace(/\[[^\]]*\]/g, "").replace(/\{[^}]*\}/g, " ").replace(/\b(x2|e\|.*|B\|.*)\b/g, " ").split(/\s+/).filter(w => /[a-z]/i.test(w));
  const pasted = SHEET.split("\n").filter(l => !isChordLine(l) && !/^\s*(\[|capo|[eB]\|)/i.test(l)).join(" ");
  assert.deepEqual(words(convert(SHEET)), words(pasted));
});

test("plain lyrics are not a chord sheet", () => {
  assert.equal(convert("Paper boats on a rainy street\nDrifting down to the sea\n"), "");
  assert.equal(isChordLine("A day in the life"), false);           // "A" alone is a word here
  assert.equal(isChordLine("Am  F  C  G"), true);
  assert.equal(isChordLine("| C | G/B | Am7 | Fmaj7 |  (x2)"), true);
});

test("reads one field of a GitHub issue form", () => {
  const body = "### Song title\n\nPaper Boats\n\n### Chord sheet\n\n```text\nG   D\nHello there\n```\n\n### Notes\n\n_No response_";
  assert.equal(issueField(body, "Chord sheet"), "G   D\nHello there");
  assert.equal(issueField(body, "Notes"), "");
  assert.equal(issueField(body, "Missing"), "");
});

test("--field takes the first of several form fields that has text (📋 Paste a song uses \"Song\")", async () => {
  const { spawnSync } = await import("node:child_process");
  const body = "### Song\n\n```text\nPaper Boats - The Harbour Lights\n\nG        D\nWe folded paper boats\nEm          C\nAnd sent them down the stream\n```\n\n### Notes (optional)\n\n_No response_";
  const out = spawnSync("node", ["scripts/chordsheet.mjs", "--field", "Chord sheet|Song"], { input: body, encoding: "utf8" }).stdout;
  assert.match(out, /\[G\]We folded\[D\] paper boats/);
  assert.match(out, /Paper Boats - The Harbour Lights/);                 // the title line is left for the bot to use
});
