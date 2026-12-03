# Songbook

A guitar songbook for reading on a phone, with chords above the lyrics, key and capo changes, and autoscroll.
It runs on phones, tablets and desktop. On a phone, use **Add to Home Screen** and it opens like an app.

**Live:** https://tiralonghipol.github.io/songbook/

## Run it

```bash
node build-index.mjs   # checks every song and writes songs/index.json
python3 -m http.server # http://localhost:8000 (also reachable from your phone on the same Wi-Fi)
```

The app has no dependencies and no install step: it's a single file, `index.html`. (`npm` is only for the tests.)

## Deploy

Every pull request is built once by [.github/workflows/deploy.yml](.github/workflows/deploy.yml). The build fails if a song
is missing its title, has an unclosed section, has a non-chord in `[brackets]` (notes go in `{c: …}`), or contains
look-alike letters from another alphabet. Pushes to `main` are published to GitHub Pages.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

`main` is protected by the "Protect main" ruleset. Every change goes through a pull request and needs a review from
the owner ([CODEOWNERS](.github/CODEOWNERS)). Songs can't be edited on the site itself: new songs come in
through **🎵 Request** and changes through **✎** on a song, and a bot turns each request into a pull request.

## Tests

Every pull request (and every publish) runs them as part of the **Build & deploy** check; a failing test blocks
the merge. A report with screenshots is attached to the run when something fails.

- **Chord-sheet converter** ([tests/chordsheet.test.mjs](tests/chordsheet.test.mjs)): chords land on the right syllable,
  sections/capo/tabs, words unchanged, plain lyrics not mistaken for a sheet.
- **Song check** ([tests/checks.test.mjs](tests/checks.test.mjs)): `build-index.mjs` accepts good songs and rejects
  each kind of mistake: labels written as chords, repeated sections, doubled words, missing apostrophes, an artist
  spelled two ways, duplicate songs…
- **Language check** ([tests/spelling.test.mjs](tests/spelling.test.mjs)): the review warns when lyrics don't match
  the language tag, and stays quiet when they do.
- **App** ([tests/app/](tests/app)): the built site in Chrome at phone size: song list, search, sorting, tags,
  Request/✎ links, key and capo, chorus links, lyrics only, pull request previews, old/broken links, every song
  opening without errors or sideways scrolling, two columns on wide screens, and working offline.

Run them locally:

```bash
npm install && npx playwright install chromium
node build-index.mjs && sh scripts/assemble-site.sh
npm test
```

## Song requests

Anyone with a GitHub account can ask for a song. **🎵 Request** in the app opens GitHub's form picker; **Request "…"**,
shown when a search finds nothing, opens the request form with that title filled in. Two forms add songs:

- **🎵 Song request** ([song-request.yml](.github/ISSUE_TEMPLATE/song-request.yml)): title, artist, language, and
  optionally lyrics, a chord sheet and a link.
- **📋 Paste a song** ([paste-song.yml](.github/ISSUE_TEMPLATE/paste-song.yml)): one box for the whole song copied in one
  go. The bot finds the title and artist wherever they are (issue title, top or bottom of the paste, "Artist: …"
  lines), or, if the paste doesn't name them, identifies the song from a line of its lyrics and says so in the pull
  request; it asks when unsure. It also works out the language, key and capo, checks the spelling of the names, and
  leaves lines like "Chords by…" or "Tuning" out of the song.

The **Song bot** ([.github/workflows/song-bot.yml](.github/workflows/song-bot.yml)) then runs
[Claude Code Action](https://github.com/anthropics/claude-code-action), which researches the chords, writes the
ChordPro file, checks it with `build-index.mjs` and opens a pull request that closes the issue. The owner reviews it and merges as usual.

- Requests from the owner start right away. Requests from anyone else start only after the owner adds the
  **`approved`** label, which guards against spam and text in an issue written to steer the bot.
- Lyrics only come from people, never from the web. If the request had none, the pull request has the chords for each
  section and a "lyrics needed" note. To add the lyrics, comment on the pull request with `/lyrics` on the first line
  and the lyrics below it. The Song bot then places the chords over them in the
  songbook's style and pushes the update to the same pull request.
- For a song that's already in the songbook, open an issue with the **🎤 Add lyrics** form, or any issue starting with
  `/lyrics` (title = song), or comment `/lyrics` on an existing issue. The bot finds the song and checks whether it
  already has lyrics. If it doesn't, it adds them in a new pull request. If it does, it says so and changes nothing.
- Only the owner and collaborators can trigger the lyrics bot.
- One-time setup: add a repository secret (Settings → Secrets and variables → Actions):
  either `CLAUDE_CODE_OAUTH_TOKEN` (run `claude setup-token` with a Claude Pro/Max account) or `ANTHROPIC_API_KEY`.
  The labels the bot uses are listed in [.github/labels.yml](.github/labels.yml) and created by the **Labels** workflow
  when that file changes (or run it by hand from Actions).
- All the bots follow one set of house rules, [.github/SONG_STYLE.md](.github/SONG_STYLE.md) (format, chord placement,
  repeats, where lyrics may come from, checks). Change a rule there and every bot picks it up.
- One workflow handles requests, changes and `/lyrics`, so each new issue or comment shows up once per event in
  Actions; the matching job runs and the rest are skipped.
- The **New issue** page offers only the song forms ([config.yml](.github/ISSUE_TEMPLATE/config.yml)), with a link to the songbook.

### Chord sheets and links

- **Pasting a chord sheet:** the request form, the ✏️ change form and `/lyrics` accept a pasted chord sheet with chords
  on their own line above the words, as copied from Ultimate Guitar and most chord sites.
  [scripts/chordsheet.mjs](scripts/chordsheet.mjs) converts it to ChordPro before the bot runs, keeping every chord
  exactly on the syllable it sat above, plus sections (`[Verse 1]`, `[Chorus]`…), chord-only lines, capo, key and tabs.
  The bot then adds the header, labels and repeat links without moving any chord.
- **Correcting a song with a link:** the ✏️ change form has a **Link** field. The bot uses that page for the chords only
  (key, capo, which chords and where they change), never its lyrics.
- Lyrics still only ever come from what a person pastes, never from a website.

### Spelling

- The request bot checks the title and artist spelling on the web and uses the official spelling. If the artist
  is already in the songbook under another spelling, it fixes those songs in the same pull request. If the song
  is already in the songbook or an open pull request already adds it, even under a slightly different title, it
  labels the issue `duplicate`, comments where the song is, leaves the issue open and opens no pull request.
- The lyrics bots fix plain typos in pasted lyrics (misspellings, doubled words, missing apostrophes) but never
  slang, dialect or ad-libs, and they list every correction.
- The build fails if one artist is spelled two ways ("Sum 41" / "Sum41") or the same song is in the songbook twice.
  Genuinely different artists with similar names can be allowed in `DIFFERENT_ARTISTS` in `build-index.mjs`.
- **Every pull request** is checked, however the song got there (bot, phone, editing on GitHub):
  - the build fails on clear typos: a word doubled by copy-paste ("lipsticklipstick") or an English contraction
    without its apostrophe ("dont", "Ive");
  - the review comment warns when the lyrics look like another language than the song's tag (e.g. tagged
    `english` but French): it looks the words up in the English, Italian, Spanish and French dictionaries and
    suggests the tag that fits. A song tagged `norwegian` is flagged only if it clearly looks like another language.
    It's a warning, not a failure; that song's spelling list waits until the tag matches;
  - the review comment lists possible misspellings in the changed lyrics with a suggestion ("recieve → receive?"),
    also shown next to the line in "Files changed". Slang, names and ad-libs are skipped. If a flagged word is
    correct, add it to [`.github/spelling-words.txt`](.github/spelling-words.txt).

### Reviewing a song pull request

Every pull request that adds or changes a song gets a **🎸 Preview** comment from
[song-preview.yml](.github/workflows/song-preview.yml), with a link per song. The link opens the song from the pull
request's latest commit in the normal song view (key, capo, autoscroll, chorus links), marked "preview". Nothing is
deployed and no branch has to be checked out: the page reads the file from `raw.githubusercontent.com`. The comment
is updated whenever the pull request changes (e.g. after `/lyrics`). Any branch or commit works the same way:
`https://tiralonghipol.github.io/songbook/#/preview/<branch-or-commit>/<file>.cho`.

## How it works

- **Songs:** one plain-text [ChordPro](https://www.chordpro.org/) file per song in `songs/`. They also open in other
  songbook apps (SongbookPro, OnSong, …). `build-index.mjs` bundles them into `songs/index.json` at build time, so
  the page loads everything in one request. The index is generated and is not committed.
- **Chords:** `[C]` goes right before the syllable where the chord changes. `{key:}` is the key of the chords as written, and
  `{capo:}` means the chords are the shapes played with that capo.
- **key ± / capo ±:** key transposes the song. Capo keeps the sounding key and shows the shapes to play
  instead. Spellings follow the key (Bb, not A#). Each song remembers its key and capo per device.
- **Reading:** text size A−/A+, dark/light theme, and two columns on wide screens. Autoscroll keeps the screen awake
- **Four views:** the ♫ button in a song's header cycles: chords + lyrics (repeats as ↻ links) → full chords + lyrics
  (every repeat written out where it's sung, "Chorus x2" twice) → lyrics only (no chords, chord-only parts, tabs or
  key/capo controls) → full lyrics. The choice applies to every song and is remembered on the device, so it stays
  as you go back to the list and open other songs.
- **Works offline:** after one visit, the app and every song are saved on the device ([sw.js](sw.js)), so it works
  without signal; the list then says "offline, showing saved songs". When online it always loads the latest songs.
  With **Add to Home Screen** it opens full screen like an app ([manifest.webmanifest](manifest.webmanifest)).
- **Library:** columns Song · Artist · Lang · Added. Tap a column to sort by it, and tap again to reverse (dates start with
  the newest); the choice is remembered on the device. Search covers title, artist and lyrics, with tag filters from
  the language tags, shown as flags (`english`, `norwegian`, `italian`, `spanish`, `french`; shown as EN, NO, IT, ES, FR). "Added" is the date of the commit that first added the song file
  (`build-index.mjs` reads it from git, so the build checks out the full history).
- **Artists view:** the **Songs / Artists** switch above the list groups songs by artist. Tap an artist to expand their
  songs right there, and tap again to close. Artists sort by name, number of songs, language or most recently added.
  While searching or filtering, every matching artist opens. The view and which artists are open are remembered.
- **Chords in a song:** a collapsible **Chords (N)** section at the top of each song shows every chord in it, in order,
  as small diagrams (in the key and capo you've set). Tap one for the full diagram with ‹ ›. Open or closed is
  remembered.
- **Chord diagrams:** tap a chord to see how to play it (fretboard diagram; barre chords show the fret, e.g. "5fr").
  It follows the key and capo you've set. Tap anywhere else to close it. Common chords use their usual open shapes,
  then barre shapes; any other chord (Am7b5, C7b9, Gadd#11, slash chords…) gets a playable shape found on the
  fretboard with exactly that chord's notes and bass, never a simplified one.
  ‹ › under the diagram shows other ways to play it (at least 3 per chord, up the neck); the one you last looked at
  is shown again while the app is open.
- **Sharing:** the share button on a song opens the phone's share sheet (WhatsApp, Messages…) with a link that opens
  that song. On a computer it copies the link instead.
- **Changes:** ✎ on a song opens a **✏️ Change a song** issue with the song filled in. Describe the change (a chord,
  the capo, corrected lines…) and the Song bot makes just that change in a
  pull request for review. Your own requests start right away; other people's need the `approved` label. The site
  has no editor of its own.

### Song format

```
{title: Song Name}
{artist: Artist}
{key: G}
{capo: 2}
{tags: campfire, easy}

{start_of_verse: Verse 1}
[G]Chords go in brackets [C]right before the [G]syllable
{end_of_verse}

{start_of_chorus}
[C]Chorus lines get [G]highlighted
{end_of_chorus}

{start_of_verse: Verse 2}
[G]Second verse…
{end_of_verse}

{chorus}          ← a repeat: tap it in the app to jump back to the chorus
{c: Pre-Chorus}   ← same for any other section, by its label

{c: A note, e.g. "Palm mute"}
[C] [G] [Am] [F] x2
```

**Repeats:** each section is written out in full only the first time. When it comes back, the file has just a
reference line (`{chorus}`, `{chorus: Refreng}`, `{c: Pre-Chorus}`), which the app shows as a highlighted chip that
jumps back to the original. If a repeat adds lines at the end, the reference is followed by only those new lines in a
section labelled "… (continued)". The build rejects sections repeated word for word.

Short forms also work: `{t:}`, `{soc}` / `{eoc}`, `{sov}` / `{eov}`, `{c:}`, plus `{sot}` / `{eot}` for tabs.

## License

App code: [MIT](LICENSE).
The lyrics and chord arrangements in `songs/` belong to their songwriters and publishers. They're kept here as a
personal songbook and aren't covered by the MIT license, so please don't republish them. See [LICENSE](LICENSE).

## Next steps

1. Setlists: an ordered list of songs with swipe to the next song.
2. Chord diagrams when you tap a chord.
3. Make it installable as a PWA and work offline.
4. Check chord positions in songs imported from the old PDF songbook.
