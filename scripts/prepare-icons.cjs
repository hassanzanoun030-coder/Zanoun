const fs = require('fs');
const path = require('path');

const root = process.cwd();
const assetsDir = path.join(root, 'assets');
const buildDir = path.join(root, 'build');
const srcIcon = path.join(assetsDir, 'ZANOUN_Premium_Desktop_Icon.ico');
const outIcon = path.join(buildDir, 'icon.ico');
const srcLogo = path.join(assetsDir, 'ZANOUN_Premium_Desktop_Icon_1024.png');
const headerBmp = path.join(buildDir, 'installer-header.bmp');
const sidebarBmp = path.join(buildDir, 'installer-sidebar.bmp');

if (!fs.existsSync(srcIcon)) {
  console.error('Source icon not found:', srcIcon);
  process.exit(1);
}

if (!fs.existsSync(buildDir)) fs.mkdirSync(buildDir, { recursive: true });

function prepareIcon() {
  try {
    fs.copyFileSync(srcIcon, outIcon);
    console.log('Copied Windows icon from:', srcIcon);
    console.log('Prepared icon:', outIcon);
  } catch (err) {
    console.error('Failed to prepare icon:', err);
    process.exit(1);
  }
}

function writeBmp(filePath, width, height, rgba) {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelDataSize = rowSize * height;
  const buffer = Buffer.alloc(14 + 40 + pixelDataSize);

  buffer.write('BM', 0);
  buffer.writeUInt32LE(buffer.length, 2);
  buffer.writeUInt32LE(54, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(24, 28);
  buffer.writeUInt32LE(pixelDataSize, 34);
  buffer.writeInt32LE(2835, 38);
  buffer.writeInt32LE(2835, 42);

  let offset = 54;
  for (let y = height - 1; y >= 0; y -= 1) {
    const sourceOffset = y * width * 3;
    for (let x = 0; x < width; x += 1) {
      const source = sourceOffset + x * 3;
      buffer[offset++] = rgba[source + 2];
      buffer[offset++] = rgba[source + 1];
      buffer[offset++] = rgba[source];
    }
    offset += rowSize - width * 3;
  }

  fs.writeFileSync(filePath, buffer);
}

async function prepareInstallerBitmap(filePath, width, height, logoWidth, logoHeight, logoTop) {
  const sharp = require('sharp');
  const isSidebar = height > 150;
  const logo = await sharp(srcLogo)
    .resize({ width: logoWidth, height: logoHeight, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const title = isSidebar
    ? `<text x="${width / 2}" y="170" text-anchor="middle" fill="#f7f4f0" font-family="Segoe UI, Arial" font-size="17" font-weight="700">ZANOUN</text>
      <text x="${width / 2}" y="188" text-anchor="middle" fill="#d5b58c" font-family="Segoe UI, Arial" font-size="7" font-weight="600">DESKTOP APPLICATION</text>`
    : `<text x="58" y="25" fill="#f7f4f0" font-family="Segoe UI, Arial" font-size="13" font-weight="700">ZANOUN</text>
      <text x="58" y="40" fill="#d5b58c" font-family="Segoe UI, Arial" font-size="7" font-weight="600">DESKTOP APPLICATION</text>`;
  const svg = Buffer.from(`
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#702638"/>
      <rect width="6" height="100%" fill="#d5b58c"/>
      ${title}
    </svg>
  `);

  const raw = await sharp(svg)
    .composite([{ input: logo, left: isSidebar ? Math.round((width - logoWidth) / 2) : 10, top: logoTop }])
    .flatten({ background: { r: 112, g: 38, b: 56 } })
    .removeAlpha()
    .raw()
    .toBuffer();

  if (raw.length !== width * height * 3) {
    throw new Error(`Unexpected installer bitmap pixel data size for ${filePath}`);
  }

  writeBmp(filePath, width, height, raw);
  console.log('Prepared installer bitmap:', filePath);
}

async function main() {
  prepareIcon();
  if (!fs.existsSync(srcLogo)) {
    console.error('Source logo not found:', srcLogo);
    process.exit(1);
  }
  await prepareInstallerBitmap(headerBmp, 150, 57, 38, 38, 9);
  await prepareInstallerBitmap(sidebarBmp, 164, 314, 88, 88, 48);
}

main().catch((error) => {
  console.error('Failed to prepare installer assets:', error);
  process.exit(1);
});
