import "server-only";
import { create as encode } from "qrcode";

export interface QrPicture {
  /** width and height in squares, without a margin */
  size: number;
  /** SVG path of the dark squares */
  path: string;
}

/** A QR code as an SVG path, so the page needs no image file and no inserted HTML. */
export function qrPicture(text: string): QrPicture {
  const { size, data } = encode(text, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let i = 0; i < data.length; i += 1) {
    if (data[i]) path += `M${i % size} ${Math.floor(i / size)}h1v1h-1z`;
  }
  return { size, path };
}
