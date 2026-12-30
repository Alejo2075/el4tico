/**
 * Returns the JPEG without its metadata segments (EXIF, GPS, XMP, comments),
 * or null if it is not a plain, complete JPEG.
 */
export function stripMetadata(file: Uint8Array) {
  if (file[0] !== 0xff || file[1] !== 0xd8) return null;
  const parts = [file.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= file.length && file[at] === 0xff) {
    const marker = file[at + 1];
    // Start of scan: image data follows until the end marker.
    if (marker === 0xda) {
      let end = at;
      while (end + 1 < file.length && !(file[end] === 0xff && file[end + 1] === 0xd9)) end += 1;
      if (end + 1 >= file.length) return null;
      // Anything after the end marker is dropped too.
      parts.push(file.subarray(at, end + 2));
      return Buffer.concat(parts);
    }
    const length = (file[at + 2] << 8) | file[at + 3];
    if (length < 2) return null;
    const metadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!metadata) parts.push(file.subarray(at, at + 2 + length));
    at += 2 + length;
  }
  return null;
}
