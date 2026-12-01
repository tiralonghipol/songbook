// Tests for the review's language check (scripts/spelling.py): a song whose lyrics are in another language
// than its tag gets a warning, and a correctly tagged song doesn't. The lyrics here are made up.
// Needs Python with pyspellchecker (pip install pyspellchecker); skipped where that isn't installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const python = process.env.PYTHON || "python3";
const ready = spawnSync(python, ["-c", "import spellchecker"]).status === 0;

const ENGLISH = `I walked along the river in the morning light
Every window in the quiet town was shining bright
We were singing songs about the summer and the sea
And the night was long but you were there with me`;
const FRENCH = `Je marche le long de la rivière ce matin
Toutes les fenêtres de la ville brillent encore
Nous chantons des chansons sur la mer et le soleil
La nuit est longue mais tu restes avec moi`;
const song = (title, tag, words) => `{title: ${title}}\n{artist: Test}\n{tags: ${tag}}\n\n{start_of_verse: Verse 1}\n` +
  words.split("\n").map(l => "[G]" + l).join("\n") + "\n{end_of_verse}\n";

// Runs the review on a throwaway repo where one commit adds the given songs
function review(files) {
  const dir = mkdtempSync(join(tmpdir(), "songbook-review-"));
  const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir });
  for (const d of ["songs", "scripts", ".github"]) mkdirSync(join(dir, d));
  copyFileSync(resolve("scripts/spelling.py"), join(dir, "scripts/spelling.py"));
  copyFileSync(resolve(".github/spelling-words.txt"), join(dir, ".github/spelling-words.txt"));
  writeFileSync(join(dir, "songs/.keep"), "");
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "base");
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "songs", name), text);
  git("add", "-A"); git("commit", "-qm", "songs");
  const r = spawnSync(python, ["scripts/spelling.py", "HEAD~1", "out.md"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return readFileSync(join(dir, "out.md"), "utf8");
}

test("French lyrics tagged english get a language warning", { skip: !ready && "pyspellchecker not installed" }, () => {
  const out = review({ "a.cho": song("A", "english", FRENCH) });
  assert.match(out, /`a\.cho` is tagged `english`.*look \*\*French\*\*.*Should it be `french`\?/);
  assert.doesNotMatch(out, /`a\.cho` line/, "no word list until the tag is fixed");
});

test("English lyrics tagged norwegian get a language warning", { skip: !ready && "pyspellchecker not installed" }, () =>
  assert.match(review({ "a.cho": song("A", "norwegian", ENGLISH) }), /tagged `norwegian`, but the lyrics look \*\*English\*\*/));

test("correct tags get no warning", { skip: !ready && "pyspellchecker not installed" }, () =>
  assert.doesNotMatch(review({ "a.cho": song("A", "english", ENGLISH), "b.cho": song("B", "french", FRENCH) }), /Language/));
