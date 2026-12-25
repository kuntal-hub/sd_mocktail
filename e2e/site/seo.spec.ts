import { expect, test } from "../helpers/fixtures";

/** What search engines and shared links see (PUB-19). It does not depend on the screen, so one size is enough. */
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.endsWith("1440"), "the same at every size");
});

const PATHS = ["", "/services", "/services/decoration/mandap", "/themes/bengali-traditional", "/gallery", "/quote", "/terms"];

test("titles, descriptions, language links and share pictures", async ({ page, gotoLocale, appLocale, baseURL, request }) => {
  const titles = new Set<string>();
  for (const path of PATHS) {
    await gotoLocale(path || "/");
    const head = await page.evaluate(() => {
      const all = (selector: string, name: string) => [...document.querySelectorAll(selector)].map((e) => e.getAttribute(name) ?? "");
      return {
        title: document.title,
        description: all('meta[name="description"]', "content"),
        canonical: all('link[rel="canonical"]', "href"),
        languages: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((e) => [e.getAttribute("hreflang"), e.getAttribute("href")])),
        image: all('meta[property="og:image"]', "content"),
        noindex: all('meta[name="robots"]', "content"),
      };
    });
    titles.add(head.title);
    expect(head.description, path).toHaveLength(1);
    expect(head.description[0]!.length, path).toBeGreaterThan(20);
    if (appLocale === "bn") expect(head.title + head.description[0], path).toMatch(/[\u0980-\u09ff]/);
    expect(head.canonical, path).toEqual([`${baseURL}/${appLocale}${path}`]);
    expect(head.languages, path).toEqual({ en: `${baseURL}/en${path}`, bn: `${baseURL}/bn${path}`, "x-default": `${baseURL}/en${path}` });
    expect(head.noindex, path).toEqual([]);
    expect(head.image.length, path).toBeGreaterThan(0);
    const picture = await request.get(head.image[0]!);
    expect(picture.status(), path).toBe(200);
    expect(picture.headers()["content-type"], path).toMatch(/^image\//);
  }
  expect(titles.size).toBe(PATHS.length); // every page has a title of its own
});

test("facts about the business hold only what the owner filled in", async ({ page, gotoLocale, baseURL, appLocale }) => {
  await gotoLocale("/");
  const facts = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((s) => JSON.parse(s) as Record<string, unknown>);
  const business = facts.find((f) => f["@type"] === "LocalBusiness");
  expect(business).toMatchObject({ "@context": "https://schema.org", url: `${baseURL}/${appLocale}` });
  expect(JSON.stringify(facts)).not.toMatch(/aggregateRating|priceRange|"review"/);
});

test("the list of pages is complete and a test copy stays closed to search engines", async ({ request, baseURL }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  expect(new Set(urls).size).toBe(urls.length);
  for (const path of ["/en", "/bn", "/en/services/decoration/mandap", "/bn/themes/bengali-traditional", "/en/quote"]) expect(urls).toContain(baseURL + path);
  expect(xml).not.toMatch(/\/admin|\/account|\/login|\/vendor|\/dev\/|\/service-areas/);
  for (const url of urls) expect((await request.get(url)).status(), url).toBe(200);
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Disallow: \/\s*$/m);
});
