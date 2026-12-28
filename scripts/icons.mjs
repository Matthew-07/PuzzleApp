/** Renders the PNG app icons from public/favicon.svg. Run after changing it. */
import sharp from 'sharp';

const source = new URL('../public/favicon.svg', import.meta.url).pathname;
const icons = {
  'apple-touch-icon.png': 180,
  'icon-192.png': 192,
  'icon-512.png': 512,
  // The artwork sits inside the central safe zone, so one drawing serves both.
  'icon-maskable-512.png': 512,
};

for (const [name, size] of Object.entries(icons)) {
  await sharp(source, { density: 300 })
    .resize(size, size)
    .png()
    .toFile(new URL(`../public/${name}`, import.meta.url).pathname);
}
