# Photos and videos for the website

Put your own original photos and videos here. The website will only ever show **your real work**: no stock photos.

These files are **not** uploaded to GitHub or to the hosting service, because they are large. They stay on this computer until you run the import (below). **Keep a backup copy** somewhere else, such as an external drive or Google Drive.

## Where each kind of photo goes

| Folder | What to put in it |
|---|---|
| `event-photos/wedding/` | Wedding photos |
| `event-photos/reception/` | Reception (বৌভাত) photos |
| `event-photos/birthday/` | Birthday party photos |
| `event-photos/engagement/` | Engagement (আশীর্বাদ) photos |
| `event-photos/annaprashan/` | Annaprashan (অন্নপ্রাশন) photos |
| `event-photos/corporate/` | Office and company event photos |
| `catering/` | Food counters, buffet set-ups, serving |
| `decoration/` | Stage, flowers, lighting, table decoration |
| `photography/` | Samples of your photography work |
| `mocktail/` | Mocktail counter and drinks |
| `food/` | Close-up photos of single dishes |
| `team/` | Photos of your team (only people who agreed to be shown) |
| `hero/` | Your best wide photos, for the top of the home page |
| `videos/` | Short videos (MP4) |
| `brand/` | Your logo files, if you have any |

You can make a folder for each event inside a category, for example:

```text
event-photos/wedding/2026-02-roy-family/
```

## Optional: details about an event

Inside an event folder you can add a file called `info.json` with details. Every line is optional except `consent`:

```json
{
  "title": { "en": "Roy family wedding", "bn": "রায় পরিবারের বিয়ে" },
  "date": "2026-02-14",
  "guestCount": 350,
  "services": ["catering", "decoration", "mocktail"],
  "theme": "Royal gold",
  "budgetRange": "3-5 lakh",
  "consent": true
}
```

`consent: true` means the family agreed that these photos can be shown on the website. Photos without consent are imported but stay hidden.

## Bringing the photos into the website

When the import is available (Phase 3), run:

```bash
pnpm assets:import
```

It removes location (GPS) and other personal details from the photos, makes small fast versions, and adds each photo to the admin gallery as **unpublished**. You then review the photos in the owner panel and choose which ones to publish. Photos already imported are skipped. iPhone HEIC photos are converted when possible; any that cannot be converted are listed so you can export them as JPEG.
