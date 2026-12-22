import { describe, expect, it } from "vitest";
import { stripJpegDates } from "./strip-photo-dates";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];
const DATE = "2026:12:15 10:00:00\0";
const IMAGE = [0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9];

/** Big-endian EXIF: orientation 6 and a date, then an EXIF block with only a date. */
const exif = segment(0xe1, [
  ...ascii("Exif\0\0MM"),
  ...[0, 42, 0, 0, 0, 8],
  ...[0, 3],
  ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0],
  ...[0x01, 0x32, 0, 2, 0, 0, 0, 20, 0, 0, 0, 68],
  ...[0x87, 0x69, 0, 4, 0, 0, 0, 1, 0, 0, 0, 50],
  ...[0, 0, 0, 0],
  ...[0, 1],
  ...[0x90, 0x03, 0, 2, 0, 0, 0, 20, 0, 0, 0, 68],
  ...[0, 0, 0, 0],
  ...ascii(DATE),
]);

describe("stripJpegDates", () => {
  it("drops the dates and keeps the orientation", () => {
    const out = stripJpegDates(new Uint8Array([0xff, 0xd8, ...exif, ...IMAGE]));
    const tiff = new DataView(out.buffer, 2 + 10);
    expect(tiff.getUint16(8)).toBe(2);
    expect(tiff.getUint16(10)).toBe(0x0112);
    expect(tiff.getUint16(18)).toBe(6);
    expect(tiff.getUint16(22)).toBe(0x8769);
    expect(tiff.getUint32(34)).toBe(0); // no next block
    expect(tiff.getUint16(50)).toBe(0); // the EXIF block is empty now
    expect([...out.slice(-IMAGE.length)]).toEqual(IMAGE);
  });

  it("removes XMP and IPTC but not the colour profile", () => {
    const icc = segment(0xe2, ascii("ICC_PROFILE\0"));
    const out = stripJpegDates(
      new Uint8Array([
        ...[0xff, 0xd8],
        ...segment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x/>")),
        ...icc,
        ...segment(0xed, ascii("Photoshop 3.0\0")),
        ...IMAGE,
      ]),
    );
    expect([...out]).toEqual([0xff, 0xd8, ...icc, ...IMAGE]);
  });

  it("leaves files without metadata as they are", () => {
    const plain = new Uint8Array([0xff, 0xd8, ...IMAGE]);
    expect(stripJpegDates(plain)).toEqual(plain);
  });
});
