import type { CapturedFrame } from '@frametica/contracts';

const checksumTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});

function checksum(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value >>> 8) ^ checksumTable[(value ^ byte) & 0xff]!;
  return (value ^ 0xffffffff) >>> 0;
}

export async function pngArchive(frames: readonly CapturedFrame[]) {
  const files: BlobPart[] = [];
  const directory: BlobPart[] = [];
  const encoder = new TextEncoder();
  let offset = 0;
  let directorySize = 0;
  if (frames.length > 0xffff || frames.reduce((total, frame) => total + frame.blob.size, 0) > 0xff000000) {
    throw new Error('Too many screenshots for one archive. Save them in smaller batches.');
  }

  for (const frame of frames) {
    const name = encoder.encode(frame.filename);
    const bytes = new Uint8Array(await frame.blob.arrayBuffer());
    const crc = checksum(bytes);
    // PNGs are already compressed. A stored ZIP keeps each file intact and avoids extra recompression.
    const local = new ArrayBuffer(30);
    const header = new DataView(local);
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 0x21, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    files.push(local, name, frame.blob);

    const central = new ArrayBuffer(46);
    const entry = new DataView(central);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(14, 0x21, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, bytes.length, true);
    entry.setUint32(24, bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    directory.push(central, name);
    offset += local.byteLength + name.length + bytes.length;
    directorySize += central.byteLength + name.length;
  }

  const end = new ArrayBuffer(22);
  const trailer = new DataView(end);
  trailer.setUint32(0, 0x06054b50, true);
  trailer.setUint16(8, frames.length, true);
  trailer.setUint16(10, frames.length, true);
  trailer.setUint32(12, directorySize, true);
  trailer.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], { type: 'application/zip' });
}
