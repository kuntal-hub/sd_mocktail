/**
 * Makes the words of a card as large as its space allows. Cards hold anything from three to a hundred
 * dishes, so the size is found by trying: the largest step at which nothing runs over the edge.
 * Returns false when even the smallest readable size is too large; the editor then says so.
 */
const SMALLEST = 0.55; // dish names of about 7 points on A4 paper
const STEP = 0.03;
/** The empty space inside the last line of these fonts counts as overflow, although nothing is cut. */
const SLACK = 8;

export function fitCard(card: HTMLElement): boolean {
  card.style.overflowWrap = "normal"; // a name gets smaller before it is broken in two
  if (fitGroups(card)) return true;
  card.style.overflowWrap = "anywhere";
  return fitGroups(card);
}

function fitGroups(card: HTMLElement): boolean {
  const groups = new Map<string, HTMLElement[]>();
  for (const box of card.querySelectorAll<HTMLElement>("[data-fit]")) {
    const name = box.dataset.fit!;
    groups.set(name, [...(groups.get(name) ?? []), box]);
  }
  let all = true;
  for (const boxes of groups.values()) {
    const fits = (size: number) => {
      for (const box of boxes) box.style.setProperty("--fit", size.toFixed(2));
      return boxes.every((box) => box.scrollHeight <= box.clientHeight + SLACK && box.scrollWidth <= box.clientWidth + 1);
    };
    let size = Number(boxes[0]!.dataset.fitMax);
    while (size >= SMALLEST && !fits(size)) size -= STEP;
    if (size < SMALLEST) all = false;
  }
  return all;
}
