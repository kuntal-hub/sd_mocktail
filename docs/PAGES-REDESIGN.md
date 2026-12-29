# The other public pages in the style of the new home page

Planned and built on 2026-12-29, after the home page (D-319 to D-325). The user asked for all pages of Phase 3 in one go, without a round of pictures first.

## What the pages share
- `PageTop` (`components/site/section.tsx`): `stage` puts a 3D object beside the title, `band` one across the whole width.
- `PageStage` (`components/site/stage/page-stage.tsx`): one to three objects on a round plinth with an alpona floor. Drag turns it, a tap makes an object jump, and it turns a little as the page scrolls.
- `ServiceParade` (same file): all services on a long red runner that passes by. Drag it, or tap an object to open its page.
- The scenes are in `components/three/stage/page-stage.ts`, the new objects in `page-models.ts`. Everything is made in code, no model files.
- The two modes of the home page: 3D where the device suits it; a drawn picture from `public/stage` for reduced motion, data saver and no WebGL.
- The scenes are ornaments for screen readers: everything in them is also there in words and links.
- Service cards and category lists show the drawn objects while there is no photo. A photo of the owner always comes first.

## Page by page

| Page | 3D at the top | Also changed |
|---|---|---|
| `/services` | All services pass by on the runner (not while searching) | Drawn objects in the lists |
| `/services/[category]` | The object of that category | A row of the other services at the end |
| `/services/[category]/[service]` | The object of its category, only while there is no photo | |
| `/catering` | A thali on a banana leaf; the dishes fall into place | The line drawing is gone |
| `/packages`, `/packages/[slug]` | Gift box with the catering dish (and the flower arch) | |
| `/themes` | The mandap changes into the colours of each theme in turn; a tap shows the next | Each card shows the mandap in the colours of that theme |
| `/themes/[slug]` | The mandap in the colours of that theme, from the database | |
| `/gallery` | The camera | A photo grows out of its small picture when it opens (every photo grid) |
| `/about` | Mandap, catering and camera together | "What we do" as pictures, not a row of words |
| `/contact`, `/quote` | Letter and telephone; the quotation paper. Wide screens only: on a phone the form comes first | |
| `/service-areas` | A folded map; pins drop on it | |
| `/reviews`, `/team`, `/faq`, `/compare` | Flowers; the bell; letter and telephone; the sample cards, or the object of the chosen service | |
| `/terms`, `/privacy`, `/cancellation-refund` | None: pages for reading | |

## Not built
- An object that moves from one page to the next, and an envelope that closes when the message is sent. Both were ideas in the first plan.
- A theme the owner adds shows the red mandap on its card; its own page has the right colours.

## Limits for each page
First JavaScript under 200 KB for the home page and 3D under 450 KB compressed (`pnpm check:bundles`); layout shift under 0.1; the largest
first element is text or a photo, never the canvas; checked at 360, 768 and 1440 px in English and Bengali, with reduced motion and without WebGL.

## Needed from the owner
Real photos (events, dishes, team), the text for "About us", and the service areas. Without them these pages stay thin, however good the 3D is.
