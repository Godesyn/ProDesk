/** Files the apps make for people to keep: lists and bundles. */

/** A list that opens in Excel and Sheets. Put null between two tables. */
export function csvFile(name: string, rows: readonly (readonly (string | number)[] | null)[]): File {
  const cell = (value: string | number) => {
    // A name starting with "=" would run as a formula in a spreadsheet.
    const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const text = rows.map((row) => (row ?? []).map(cell).join(',')).join('\r\n');
  // The mark at the front tells Excel it's UTF-8; without it "é" comes out wrong.
  return new File([`﻿${text}\r\n`], name, { type: 'text/csv' });
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) crc = CRC[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Several files as one .zip. Stored, not squeezed: pictures don't get any smaller,
 * and it keeps this to one short function instead of a library.
 */
export async function zipFile(name: string, files: readonly File[]): Promise<File> {
  const parts: BlobPart[] = [];
  const index: BlobPart[] = [];
  let offset = 0;
  let indexSize = 0;
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer());
    const path = new TextEncoder().encode(file.name);
    // Everything both headers say about the file: version, UTF-8 names, stored, 1 Jan 1980, sum, sizes.
    const about = new DataView(new ArrayBuffer(26));
    about.setUint16(0, 20, true);
    about.setUint16(2, 0x0800, true);
    about.setUint16(8, 0x0021, true);
    about.setUint32(10, crc32(data), true);
    about.setUint32(14, data.length, true);
    about.setUint32(18, data.length, true);
    about.setUint16(22, path.length, true);

    parts.push(le32(0x04034b50), about.buffer, path, data);
    index.push(le32(0x02014b50), le16(20), about.buffer, new Uint8Array(10), le32(offset), path);
    offset += 30 + path.length + data.length;
    indexSize += 46 + path.length;
  }
  const end = [le32(0x06054b50), le32(0), le16(files.length), le16(files.length), le32(indexSize), le32(offset), le16(0)];
  return new File([...parts, ...index, ...end], name, { type: 'application/zip' });
}

const le16 = (n: number) => Uint8Array.of(n & 255, n >>> 8);
const le32 = (n: number) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);

/** Hands it to the browser as a download. */
export function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a); // Firefox only follows links that are on the page
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
