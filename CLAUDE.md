# Songbook: rules for AI assistants

## Git rules (mandatory)

- **Never push to `main` or commit directly to it.** `main` is what GitHub Pages serves, so pushing there publishes immediately.
- Always work on a new branch (`song/…`, `feat/…`, `fix/…`, `docs/…`), push that branch, and open a pull request into `main`.
- Never merge your own pull request, force-push, or change repository settings unless the owner explicitly asks in the conversation.
- Don't commit `songs/index.json` changes by hand-editing. Run `node build-index.mjs`, or let the pull request workflow regenerate it.

## Project notes

- The app is a single file, `index.html`, with no build step or dependencies. Songs are ChordPro files in `songs/`.
- Chords are written as the shapes played at the song's `{capo}`. `{key}` is the key of the chords as written.
- Lyrics are copyrighted. Never add lyrics fetched from the web. Only use lyrics the owner provides. Chord progressions may be looked up.
- Test changes at a 390px-wide (phone) viewport.
