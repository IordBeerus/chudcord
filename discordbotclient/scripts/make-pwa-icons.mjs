// Generates the PWA app icons from the Discord mark (same 24x24 path the
// favicon uses) on a blurple tile.
//   • icon-192/512.png      "any"  — rounded-square tile (rx 115/512)
//   • maskable-192/512.png  "maskable" — full-bleed tile, logo inside the
//                             80% safe circle so Android can mask freely
//   • apple-touch-icon.png  full-bleed (iOS applies its own rounding)
// Re-run with: bun scripts/make-pwa-icons.mjs
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(OUT, { recursive: true });

const LOGO_PATH =
    "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z";

// The mark's ink bounds inside the 24x24 viewBox (measured from the path):
// x ∈ [0.1, 20.9] (w ≈ 20.8, cx ≈ 10.5), y ∈ [2.85, 21.15] (h ≈ 18.3, cy ≈ 12).
const INK = { x: 10.5, y: 12, w: 20.8 };

function tileSvg({ logoInkWidth, rounded }) {
    const s = logoInkWidth / INK.w;
    const tx = 256 - INK.x * s;
    const ty = 256 - INK.y * s;
    const bg = rounded
        ? '<rect width="512" height="512" rx="115" fill="#5865F2"/>'
        : '<rect width="512" height="512" fill="#5865F2"/>';
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
        bg +
        `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})">` +
        `<path d="${LOGO_PATH}" fill="#FFFFFF"/>` +
        `</g></svg>`
    );
}

async function renderPng(svg, size, file) {
    await sharp(Buffer.from(svg), { density: 96 })
        .resize(size, size)
        .png()
        .toFile(path.join(OUT, file));
    console.log(`wrote ${file} (${size}x${size})`);
}

const anyTile = tileSvg({ logoInkWidth: 310, rounded: true });
const maskableTile = tileSvg({ logoInkWidth: 250, rounded: false });
const appleTile = tileSvg({ logoInkWidth: 281, rounded: false });

fs.writeFileSync(path.join(OUT, "icon.svg"), anyTile);
console.log("wrote icon.svg");

await renderPng(anyTile, 512, "icon-512.png");
await renderPng(anyTile, 192, "icon-192.png");
await renderPng(maskableTile, 512, "maskable-512.png");
await renderPng(maskableTile, 192, "maskable-192.png");
await sharp(Buffer.from(appleTile), { density: 96 }).resize(180, 180).png().toFile(path.join(OUT, "apple-touch-icon.png"));
console.log("wrote apple-touch-icon.png (180x180)");
console.log("done");
