/**
 * Phones write the place, the camera and more into MP4 and MOV files, in boxes called `udta` and `meta`.
 * This turns those boxes into empty `free` boxes of the same length, which every player skips, so the
 * picture and sound stay exactly as they are (AST-02, SEC-12). No video tool is needed.
 */
const PERSONAL = new Set(["udta", "meta"]);
const HOLDS_BOXES = new Set(["moov", "trak", "mdia", "minf"]);

export function withoutPersonalDetails(video: Uint8Array): Uint8Array {
  const out = video.slice();
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const clean = (from: number, end: number) => {
    let at = from;
    while (at + 8 <= end) {
      let size = view.getUint32(at);
      let head = 8;
      if (size === 1 && at + 16 <= end) {
        size = Number(view.getBigUint64(at + 8));
        head = 16;
      } else if (size === 0) {
        size = end - at; // the last box may run to the end of the file
      }
      if (size < head || at + size > end) return;
      const type = String.fromCharCode(...out.subarray(at + 4, at + 8));
      if (PERSONAL.has(type)) {
        out.set([0x66, 0x72, 0x65, 0x65], at + 4); // "free"
        out.fill(0, at + head, at + size);
      } else if (HOLDS_BOXES.has(type)) {
        clean(at + head, at + size);
      }
      at += size;
    }
  };
  clean(0, out.byteLength);
  return out;
}
