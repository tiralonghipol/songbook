# 🎸 Songbook

A personal guitar songbook, built to be read on a phone. It has chords above the lyrics, key and capo changes, and autoscroll.

**Live site: https://tiralonghipol.github.io/songbook/**

It works in any browser. On a phone, use **Add to Home Screen** and it opens like an app.

## Features

- **Song list** with search across titles, artists and lyrics, plus filters by tag (`norsk`, `singalong`, …)
- **Chords above the lyrics**, with choruses highlighted
- **key ±** transposes the song. **capo ±** keeps the sounding key and shows the chord shapes to play with that capo.
- **A− / A+** sets the text size. **Autoscroll** keeps the screen awake while it runs, and touching the lyrics pauses it.
- **Dark and light themes**, and a two-column layout on tablets or a phone turned sideways
- **Edit or add songs from the phone**, with a live preview. Saving sends you to GitHub to propose the change (see [Contributing](#contributing)).
- Each song remembers your key and capo settings on that device.

## How it works

- There's no build step and no framework. The whole site is one page, [`index.html`](index.html), hosted on GitHub Pages from the `main` branch.
- Each song is a plain-text [ChordPro](https://www.chordpro.org/) file in [`songs/`](songs). These files also open in other songbook apps (SongbookPro, OnSong, …).
- `songs/index.json` bundles every song so the page loads them in one request. [`build-index.mjs`](build-index.mjs) generates it, and a GitHub Action rebuilds it on every pull request that touches a song.

```
index.html                 the app
songs/*.cho                one file per song
songs/index.json           generated: all songs bundled (don't edit by hand)
build-index.mjs            regenerates songs/index.json
.github/workflows/         keeps the index in sync on pull requests
```

## Song format

```
{title: Song Name}
{artist: Artist}
{key: G}          ← key of the chords as written
{capo: 2}         ← chords are the shapes played with this capo
{tags: campfire, easy}

{start_of_verse: Verse 1}
[G]Chords go in brackets [C]right before the [G]syllable
{end_of_verse}

{start_of_chorus}
[C]Chorus lines get [G]highlighted
{end_of_chorus}

{c: A note, e.g. "Repeat x2"}
[C] [G] [Am] [F] x2       ← a line of chords only (intro, solo)
```

Short forms also work: `{t:}`, `{soc}` / `{eoc}`, `{sov}` / `{eov}`, `{c:}`, plus `{sot}` / `{eot}` for tabs.

## Contributing

`main` is protected and is what goes live. **Don't push to `main`. Every change goes through a pull request.** See [CONTRIBUTING.md](CONTRIBUTING.md).

To try the site on your computer:

```
node build-index.mjs
python3 -m http.server
```

Then open http://localhost:8000.

## About the lyrics

The page code is free to reuse. The songs in `songs/` belong to their writers and publishers. They're here as a personal songbook for playing along, so please don't republish them. If you're a rights holder and want a song removed, open an issue and it will be taken down.
