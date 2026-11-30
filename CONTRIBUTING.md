# Contributing

## The one rule: never push to `main`

`main` is what GitHub Pages serves, so anything that lands there goes live right away. All changes, even a single chord, go through a pull request:

1. Create a branch: `song/<name>` for song changes, `feat/<name>` or `fix/<name>` for the app, `docs/<name>` for documentation.
2. Commit your change and push the branch.
3. Open a pull request into `main`. The **Update song index** check regenerates `songs/index.json` on your branch.
4. Merge when the check is green. The site updates about a minute later.

## Adding or editing a song from your phone

In the app, tap **+** (or ✎ on a song) and then **Save to GitHub**. Because `main` is protected, GitHub won't let you commit straight to it. Instead it offers **"Create a new branch for this commit and start a pull request"**. Choose that, create the pull request, and merge it.

## Checklist for song files

- One song per file in `songs/`, named like `song-title.cho` (lowercase, dashes)
- Must include `{title:}` and `{artist:}`. Add `{key:}` (the key of the chords as written) and `{capo:}` if the song uses one.
- Put chords in `[brackets]` right before the syllable where the chord changes
- Don't edit `songs/index.json` by hand. It's generated.

## Changes to the app

Everything is in `index.html` (plain HTML, CSS and JavaScript, no dependencies). Before opening a pull request, check your change on a phone-sized screen, both on the song list and on a song page.
