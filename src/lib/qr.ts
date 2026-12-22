import { encode } from "uqr";

export type QrShape = {
  /** SVG path of the dark modules, in a `size` × `size` box with the quiet zone */
  path: string;
  size: number;
};

export function qrShape(text: string): QrShape {
  const { data } = encode(text, { ecc: "M", border: 4 });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { path, size: data.length };
}
