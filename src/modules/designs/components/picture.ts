/**
 * Turns a card into a PNG. The browser itself draws it: the card's own markup, its fonts and photo go
 * into one SVG picture, which is then painted onto a canvas. So Bengali is shaped by the same engine as
 * on the page and no text is ever placed letter by letter (§19.5). No library is needed: the cards use
 * inline styles only, so their markup is complete by itself.
 */
const XHTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";
/** 2160 × 3054 pixels: sharp on a phone, and enough for A5 at 300 dots per inch. */
const PIXEL_RATIO = 2;
const PHOTO_SIDE = 1600;

export async function cardPicture(card: HTMLElement): Promise<Blob | null> {
  const { offsetWidth: width, offsetHeight: height } = card;
  const copy = card.cloneNode(true) as HTMLElement;
  const photos = Array.from(card.querySelectorAll("img"));
  const copies = Array.from(copy.querySelectorAll("img"));
  for (const [i, photo] of photos.entries()) copies[i]!.src = await photoData(photo);

  const root = getComputedStyle(document.documentElement);
  for (const name of ["--font-tiro", "--font-anek"]) copy.style.setProperty(name, root.getPropertyValue(name));
  const style = document.createElementNS(XHTML, "style");
  style.textContent = `*{box-sizing:border-box;margin:0;padding:0;border:0 solid}${await fontRules(card.textContent)}`;
  const page = document.createElementNS(XHTML, "div");
  page.append(style, copy);

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", String(width * PIXEL_RATIO));
  svg.setAttribute("height", String(height * PIXEL_RATIO));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const inside = document.createElementNS(SVG, "foreignObject");
  inside.setAttribute("width", String(width));
  inside.setAttribute("height", String(height));
  inside.append(page);
  svg.append(inside);

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * PIXEL_RATIO;
  canvas.height = height * PIXEL_RATIO;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0);
  // Safari shows fonts and photos inside such a picture only from the second drawing on.
  await new Promise((resolve) => setTimeout(resolve, 150));
  context.drawImage(image, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** The photo as it is already on the page; it comes from our own address, so the canvas may read it. */
async function photoData(photo: HTMLImageElement): Promise<string> {
  await photo.decode();
  const scale = Math.min(1, PHOTO_SIDE / Math.max(photo.naturalWidth, photo.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.naturalWidth * scale);
  canvas.height = Math.round(photo.naturalHeight * scale);
  canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** The page's own @font-face rules for the letters that are used, with the font files put inside. */
async function fontRules(text: string): Promise<string> {
  const letters = new Set(Array.from(text, (letter) => letter.codePointAt(0)!));
  const rules: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSFontFaceRule) || !covers(rule.style.getPropertyValue("unicode-range"), letters)) continue;
      const url = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1];
      if (url) rules.push(embed(rule.cssText, url, new URL(url, sheet.href ?? location.href)));
    }
  }
  return (await Promise.all(rules)).join("");
}

function covers(range: string, letters: Set<number>): boolean {
  const parts = range.match(/U\+[0-9A-F?]+(-[0-9A-F]+)?/gi);
  if (!parts) return true;
  return parts.some((part) => {
    const [from, to] = part.slice(2).split("-") as [string, string?];
    const low = parseInt(from.replaceAll("?", "0"), 16);
    const high = parseInt(to ?? from.replaceAll("?", "F"), 16);
    for (const letter of letters) if (letter >= low && letter <= high) return true;
    return false;
  });
}

async function embed(cssText: string, url: string, address: URL): Promise<string> {
  const file = await (await fetch(address)).blob();
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return cssText.replace(url, data);
}
