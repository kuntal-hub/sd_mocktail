# Plan: the other public pages in the style of the new home page

Written 2026-12-29. **Plan only: nothing here is built yet.** The home page `/` was redesigned first (D-319 to D-322).
The user wants the other pages changed later. Show a picture of each group and get a yes before building it.

## What every page takes from the home page
- The same objects. They are made in code (`src/components/three/stage`), so a page adds almost nothing to download after the home page.
- One 3D scene for each page, at the top, and only where it says something. Pages for reading (policies) get none.
- The same two modes (`use-stage.ts`): 3D where the device suits it; drawn pictures (`public/stage`) for reduced motion, data saver and no WebGL.
- The words are HTML in every mode. Nothing can be done only in the 3D scene.
- GSAP for arrival and scrolling: one main moment for each page.
- Real photos of the owner always come before drawings, and drawings are never shown as photos of real events.

## First: what the pages share
1. `PageStage`: one object (or a small group) on a round plinth beside the page title. Props: names of the objects, colour, turn by drag. Built on `mountView`.
2. Changing from page to page: the object that was tapped moves to the title of the next page (GSAP Flip on its picture; 3D takes over when ready).
3. `StageStill` in all service cards, in place of the line drawings (`ServiceCard` already takes it: `still`).

## Page by page

| Page | 3D at the top | Rest of the page | Notes |
|---|---|---|---|
| `/services` | The turning stage, low and wide; a filter turns it to that service | Cards with the drawn objects; the card under the pointer turns its object | Search and filters stay as they are |
| `/services/[category]` | The object of that category, large, turned by dragging | Services as large rows with photo or drawing; other categories as a strip of small objects | 12 pages from one template |
| `/services/[category]/[service]` | Photos first; the object only when there is no photo | Price box stays in view while scrolling; what is included as a list | Price or "Price on Request" from the engine only |
| `/catering` | The thali: dishes of the chosen menu fall into place | Styles of service, sample menus as menu cards that open | Reuses `thaliStage` |
| `/packages` | Gift box opens and shows the objects of what is inside | Packages as wide cards, one for each row; comparing stays | Hidden while there are no packages |
| `/packages/[slug]` | The objects in that package together on the stage | What is included, add-ons, price | New small scene: a list of objects on one plinth |
| `/themes` | The mandap changes colours and flowers with each theme | Large pictures, two in a row | Colours come from the theme in the database |
| `/themes/[slug]` | The mandap in the colours of that theme | Colours, flowers, gallery, "use this look" | Needs `mandap` to take colours |
| `/gallery` | None: the photos are the subject | Wall of photos that opens with GSAP Flip | Only real photos should be here at launch |
| `/about` | A short walk through the stage as the story is told | Words of the owner | Text must come from the owner |
| `/team` | None | Portraits in arches | Hidden while there is nobody |
| `/reviews` | None | Large quotes, one at a time, beside the days they belong to | Approved reviews only |
| `/service-areas` | Small map table with a pin that lands on each area | List of areas | New object: map table |
| `/contact` | The telephone and an envelope that closes when the message is sent | Form, telephone, WhatsApp, map | New objects: telephone, envelope |
| `/quote` | Quotation paper: lines fill in as the form is filled | The form first; the scene beside it on wide screens only | Never slows the form |
| `/compare`, `/faq` | None | New type and spacing only | |
| `/terms`, `/privacy`, `/cancellation-refund` | None | Reading pages | No change needed |

## Order of work
1. Shared parts, `/services`, `/services/[category]`, `/services/[category]/[service]`.
2. `/catering`, `/packages`, `/packages/[slug]`.
3. `/themes`, `/themes/[slug]`, `/gallery`.
4. `/about`, `/contact`, `/quote`, `/service-areas`.
5. `/team`, `/reviews`, `/compare`, `/faq`.

## Limits for each page
First JavaScript under 200 KB and 3D under 450 KB compressed (`pnpm check:bundles`); layout shift under 0.1; the largest first
element is text or a photo, never the canvas; one canvas drawing at a time; checked at 390, 768 and 1440 px in English and Bengali,
with reduced motion and without WebGL.

## Needed from the owner
Real photos (events, dishes, team), the text for "About us", and the service areas. Without them these pages stay thin, however good the 3D is.
