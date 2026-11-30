# 🎸 Songbook

My guitar songbook: chords and lyrics, built for reading on a phone.

## Setup (one time, about 5 minutes)

1. Create a new repository on GitHub, for example `songbook`.
2. Upload everything in this folder, including the hidden `.github` folder. (On a computer: drag the files into
   the repo page, or use `git push`.)
3. In the repo, go to **Settings → Pages** and set it to deploy from the `main` branch, `/ (root)` folder.
4. Wait about a minute (watch the **Actions** tab). The site goes live at
   `https://<your-username>.github.io/songbook/`.
5. On your phone, open that address and choose **Add to Home Screen**. Now it opens like an app.

## Adding a song from your phone

- In the songbook, tap **+**, write the song, and tap **Save to GitHub**. GitHub opens with the file already
  filled in. Tap **Commit changes**. About a minute later, the song shows up for everyone.
- Not signed in to GitHub, or offline? Tap **Save draft on phone**. The song stays on your phone only until you publish it.
- To edit a published song, tap ✎ and then **Save to GitHub**. Your text is copied, and GitHub's editor opens.
  Select all, paste, and commit.

## Song format (ChordPro)

```
{title: Song Name}
{artist: Who}
{key: G}          ← key of the chords as written
{capo: 2}         ← chords are the shapes played with this capo
{tags: campfire, easy}

{start_of_verse: Verse 1}
[G]Chords go in brackets [C]right before the [G]syllable
{end_of_verse}

{start_of_chorus}
[C]Chorus lines get [G]highlighted
{end_of_chorus}

{c: A note like "Repeat x2"}
```

Short forms also work: `{t:}`, `{soc}` / `{eoc}`, `{sov}` / `{eov}`, `{c:}`, plus `{sot}` / `{eot}` for tabs.
These are standard ChordPro files, so they also open in SongbookPro, OnSong, and other songbook apps.

## In the song view

**key ±** transposes the chords · **capo ±** shows the chord shapes to play with a capo, keeping the same sounding key ·
**A−/A+** changes the text size · **▶** starts autoscroll (touch the screen to pause) and keeps the screen awake.
Each song remembers your key and capo settings on that device.

## Sharing

Anyone with the link can view it. Note that if the repository is public, people can also browse the song files on GitHub.
Lyrics to most modern songs are copyrighted, so keep the link among friends rather than posting it widely.

## Preview on a computer

```
node build-index.mjs
python3 -m http.server
```

Then open http://localhost:8000.
