import sharp from "sharp";

/**
 * Makes the website's copies of a photo (AST-02 to AST-04): turned the right way up, all personal
 * details removed (sharp writes no EXIF, GPS, XMP or IPTC unless asked to), in AVIF and WebP at a few
 * widths, with a tiny blurred stand-in shown while the photo loads.
 */
export const PICTURE_WIDTHS = [480, 960, 1600] as const;
/** A photo larger than this many pixels is refused instead of filling the server's memory. */
const MAX_PIXELS = 80_000_000;

export interface PictureCopy {
  contentType: "image/avif" | "image/webp";
  width: number;
  body: Uint8Array;
}

export interface PictureCopies {
  /** of the largest copy */
  width: number;
  height: number;
  blurDataUrl: string;
  copies: PictureCopy[];
}

export async function makeCopies(original: Uint8Array): Promise<PictureCopies> {
  const upright = await sharp(original, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({ width: PICTURE_WIDTHS.at(-1), withoutEnlargement: true })
    .toColourspace("srgb")
    .png({ compressionLevel: 1 })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const widths = [...PICTURE_WIDTHS.filter((w) => w < width), width];
  const copies: PictureCopy[] = [];
  for (const w of widths) {
    const sized = sharp(upright.data).resize({ width: w });
    const [avif, webp] = await Promise.all([
      sized.clone().avif({ quality: 52, effort: 3 }).toBuffer(),
      sized.clone().webp({ quality: 78 }).toBuffer(),
    ]);
    copies.push({ contentType: "image/avif", width: w, body: avif }, { contentType: "image/webp", width: w, body: webp });
  }
  const tiny = await sharp(upright.data).resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
  return { width, height, blurDataUrl: `data:image/webp;base64,${tiny.toString("base64")}`, copies };
}