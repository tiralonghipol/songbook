// Tests for the song check (build-index.mjs): it must accept good songs and reject each kind of mistake.
// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const SCRIPT = resolve("build-index.mjs");

// Runs the check on a throwaway songbook made of the given files
function check(files) {
  const dir = mkdtempSync(join(tmpdir(), "songbook-"));
  mkdirSync(join(dir, "songs"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "songs", name), text);
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout + r.stderr };
}
const song = (body, head = "{title: Test Song}\n{artist: Test Artist}\n{tags: english}") => `${head}\n\n${body}\n`;
const fails = (files, message) => { const r = check(files); assert.equal(r.ok, false, r.out); assert.match(r.out, message); };
const passes = files => { const r = check(files); assert.equal(r.ok, true, r.out); };

test("a good song passes", () => passes({ "a.cho": song(
  "{start_of_verse: Verse 1}\n[G]Hello [C]there, I'm [D]fine\n{end_of_verse}\n\n{start_of_chorus}\n[C]La la [G]la\n{end_of_chorus}\n\n{chorus}\n{c: Palm mute}\n[G] [C] x2") }));

test("missing title", () => fails({ "a.cho": "{artist: X}\n[G]Hi\n" }, /missing \{title/));
test("unclosed section", () => fails({ "a.cho": song("{start_of_chorus}\n[G]Hi") }, /never closed/));
test("a label written as a chord", () => fails({ "a.cho": song("[Chorus] x2") }, /\[Chorus\] is not a chord/));
test("letters from another alphabet", () => fails({ "a.cho": song("[G]Сhest") }, /non-Latin letter/));

test("a section repeated word for word", () => fails({ "a.cho": song(
  "{start_of_chorus}\n[G]Same words here\n{end_of_chorus}\n\n{start_of_chorus}\n[C]Same words here\n{end_of_chorus}") }, /repeats .* word for word/));

test("a word doubled by copy-paste", () => fails({ "a.cho": song("[G]Your lipsticklipstick stains") }, /looks doubled/));
test("ad-libs aren't doubled words", () => passes({ "a.cho": song("[G]nananana oooooooo hey hey") }));

test("missing apostrophes in English", () => fails({ "a.cho": song("[G]I dont know, Ive been") }, /"dont" → "don't"/));
test("Norwegian songs skip the apostrophe check", () =>
  passes({ "a.cho": song("[G]im dont æ e her", "{title: N}\n{artist: X}\n{tags: norwegian}") }));

test("songs in Italian, Spanish and French", () => passes({
  "a.cho": song("[G]Ti amo, l'amore", "{title: A}\n{artist: X}\n{tags: italian}"),
  "b.cho": song("[G]Te quiero, im dont", "{title: B}\n{artist: Y}\n{tags: spanish}"),
  "c.cho": song("[G]Je veux d'l'amour", "{title: C}\n{artist: Z}\n{tags: french}"),
})); // the English apostrophe check skips them
test("a song with no language tag", () => fails({ "a.cho": song("[G]Hi", "{title: A}\n{artist: X}") }, /exactly one language tag/));
test("a misspelled language tag", () => fails({ "a.cho": song("[G]Hi", "{title: A}\n{artist: X}\n{tags: francais}") }, /exactly one language tag/));
test("two language tags", () => fails({ "a.cho": song("[G]Hi", "{title: A}\n{artist: X}\n{tags: english, french}") }, /it has english, french/));

test("one artist spelled two ways", () => fails({
  "a.cho": song("[G]One", "{title: A}\n{artist: Sum 41}\n{tags: english}"),
  "b.cho": song("[G]Two", "{title: B}\n{artist: Sum41}\n{tags: english}"),
}, /artist spelled two ways/));

test("the same song twice", () => fails({
  "a.cho": song("[G]One", "{title: In Too Deep}\n{artist: Sum 41}\n{tags: english}"),
  "b.cho": song("[G]Two", "{title: In too deep!}\n{artist: Sum 41}\n{tags: english}"),
}, /looks like the same song/));

test("same title by different artists is fine", () => passes({
  "a.cho": song("[G]One", "{title: Perfect}\n{artist: Simple Plan}\n{tags: english}"),
  "b.cho": song("[G]Two", "{title: Perfect}\n{artist: Ed Sheeran}\n{tags: english}"),
}));
