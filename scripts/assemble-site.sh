#!/bin/sh
# Puts the published site together in _site/ (used by Build & deploy and by the app tests).
# Run `node build-index.mjs` first: it writes songs/index.json.
set -e
rm -rf _site
mkdir -p _site/songs
cp index.html sw.js manifest.webmanifest _site/
cp -r icons _site/
cp songs/*.cho songs/index.json _site/songs/
