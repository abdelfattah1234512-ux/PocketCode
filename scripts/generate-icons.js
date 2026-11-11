import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

// Minimal PNG generator without external dependencies
function createPng(width, height, r, g, b) {
  // Raw RGBA image data
  const rowSize = width * 4;
  const rawData = Buffer.alloc((rowSize + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (rowSize + 1);
    rawData[rowStart] = 0; // Filter type: None

    for (let x = 0; x < width; x++) {
      const pixelStart = rowStart + 1 + x * 4;
      // Draw a subtle border and brackets shape
      const isCorner = (x < 16 && y < 16) || (x > width - 16 && y < 16) || (x < 16 && y > height - 16) || (x > width - 16 && y > height - 16);
      const isCenterBox = x >= width * 0.2 && x <= width * 0.8 && y >= height * 0.2 && y <= height * 0.8;
      
      if (isCorner) {
        rawData[pixelStart] = 15;
        rawData[pixelStart + 1] = 23;
        rawData[pixelStart + 2] = 42;
        rawData[pixelStart + 3] = 255;
      } else if (isCenterBox && (x === Math.floor(width * 0.5) || y === Math.floor(height * 0.5) || Math.abs(x - y) < width * 0.05)) {
        rawData[pixelStart] = 56;
        rawData[pixelStart + 1] = 189;
        rawData[pixelStart + 2] = 248; // Cyan accent
        rawData[pixelStart + 3] = 255;
      } else {
        rawData[pixelStart] = r;
        rawData[pixelStart + 1] = g;
        rawData[pixelStart + 2] = b;
        rawData[pixelStart + 3] = 255;
      }
    }
  }

  const deflated = zlib.deflateSync(rawData);

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  function makeChunk(type, data) {
    const len = data.length;
    const buf = Buffer.alloc(8 + len + 4);
    buf.writeUInt32BE(len, 0);
    buf.write(type, 4, 4, 'ascii');
    data.copy(buf, 8);
    const crc = crc32(buf.subarray(4, 8 + len));
    buf.writeUInt32BE(crc, 8 + len);
    return buf;
  }

  // Precomputed CRC table
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) c = 0xedb88320 ^ (c >>> 1);
      else c = c >>> 1;
    }
    crcTable[n] = c;
  }

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', deflated);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPng(192, 192, 30, 30, 46));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPng(512, 512, 30, 30, 46));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPng(512, 512, 20, 20, 35));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPng(180, 180, 30, 30, 46));
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), createPng(32, 32, 30, 30, 46));

console.log('Icons generated successfully!');
