// Phones sort their photo library by the date the camera wrote into the file,
// so a 證件照 taken last week would land a week up instead of at the bottom.
// Without a date they use the moment it was saved. Pixels are never touched.

const DATE_TAGS = new Set([
  0x0132, // ModifyDate
  0x8825, // GPS block: holds its own date (and the location)
  0x9003, // DateTimeOriginal
  0x9004, // CreateDate
]);
const EXIF_IFD = 0x8769;

const startsWith = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));

/** Removes the date entries in place; every other value keeps its offset. */
function clearExifDates(tiff: Uint8Array) {
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const le = view.getUint16(0) === 0x4949; // "II"
  const seen = new Set<number>();
  const queue = [view.getUint32(4, le)];
  for (let ifd = queue.pop(); ifd !== undefined; ifd = queue.pop()) {
    if (!ifd || seen.has(ifd)) continue;
    seen.add(ifd);
    const count = view.getUint16(ifd, le);
    const first = ifd + 2;
    const end = first + count * 12;
    const next = view.getUint32(end, le);
    let to = first;
    for (let from = first; from < end; from += 12) {
      const tag = view.getUint16(from, le);
      if (DATE_TAGS.has(tag)) continue;
      if (tag === EXIF_IFD) queue.push(view.getUint32(from + 8, le));
      tiff.copyWithin(to, from, from + 12);
      to += 12;
    }
    view.setUint16(ifd, (to - first) / 12, le);
    view.setUint32(to, next, le);
    tiff.fill(0, to + 4, end + 4);
    queue.push(next);
  }
}

/** The JPEG without its dates: EXIF entries, plus the XMP and IPTC blocks that repeat them. */
export function stripJpegDates(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(jpeg); // a copy: edited in place below
  if (out[0] !== 0xff || out[1] !== 0xd8) return out;
  const view = new DataView(out.buffer);
  let to = 2;
  let at = 2;
  // Metadata segments all come before the image data (SOS, 0xda)
  while (at + 4 <= out.length && out[at] === 0xff && out[at + 1] !== 0xda) {
    const marker = out[at + 1];
    const end = at + 2 + view.getUint16(at + 2);
    if (end > out.length) break;
    const isExif = marker === 0xe1 && startsWith(out, at + 4, "Exif\0\0");
    if (isExif) {
      try {
        clearExifDates(out.subarray(at + 10, end));
      } catch {
        // Damaged EXIF: leave the rest of it alone
      }
    }
    const drop = (marker === 0xe1 && !isExif) || marker === 0xed;
    if (!drop) {
      out.copyWithin(to, at, end);
      to += end - at;
    }
    at = end;
  }
  out.copyWithin(to, at);
  return out.slice(0, to + out.length - at);
}

export async function stripPhotoDates(file: File): Promise<File> {
  const bytes = stripJpegDates(new Uint8Array(await file.arrayBuffer()));
  return new File([bytes], file.name, { type: "image/jpeg" });
}
