# Apple Color Emoji web font

Source: [samuelngs/apple-emoji-ttf](https://github.com/samuelngs/apple-emoji-ttf) (branch `v2`, MIT licence for its code: see `LICENSE-apple-emoji-ttf.txt`).

`AppleColorEmoji.woff2` was built from the release asset `releases/download/v26.2.1/AppleColorEmoji.ttf`:

- every 160 px glyph bitmap (source strike 137 ppem) was scaled with Pillow (Lanczos) to a 112 px canvas, which is the 96 ppem strike used here;
- each bitmap was saved as a 128-color PNG;
- the glyphs were packed into fresh CBDT/CBLC tables with the upstream `tables.cbdt_cblc` helpers and saved as a 96 ppem font (upem 2048, hhea ascent 1900, descent 500);
- the font was then saved as WOFF2 with fontTools.

`Apple Color Emoji` artwork belongs to Apple Inc. and is not covered by the MIT licence. The upstream project describes itself as educational; check the licensing rules for your use.
