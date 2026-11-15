import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const kairoFaviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="8" fill="#0b0c0b"/>
  <circle cx="16" cy="17" r="9.5" fill="none" stroke="#ebe9e2" stroke-width="2"/>
  <circle cx="16" cy="7.5" r="3.2" fill="#ff5b1f"/>
</svg>`;

async function main() {
  const publicDir = path.resolve('public');
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), kairoFaviconSvg.trim());
  console.log('Updated public/favicon.svg with Kairo aesthetic SVG');

  const png48 = await sharp(Buffer.from(kairoFaviconSvg))
    .resize(48, 48)
    .png()
    .toBuffer();

  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0);
  icoHeader.writeUInt16LE(1, 2);
  icoHeader.writeUInt16LE(1, 4);

  const icoEntry = Buffer.alloc(16);
  icoEntry.writeUInt8(48, 0);
  icoEntry.writeUInt8(48, 1);
  icoEntry.writeUInt8(0, 2);
  icoEntry.writeUInt8(0, 3);
  icoEntry.writeUInt16LE(1, 4);
  icoEntry.writeUInt16LE(32, 6);
  icoEntry.writeUInt32LE(png48.length, 8);
  icoEntry.writeUInt32LE(22, 12);

  const icoBuffer = Buffer.concat([icoHeader, icoEntry, png48]);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
  console.log('Generated public/favicon.ico');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
