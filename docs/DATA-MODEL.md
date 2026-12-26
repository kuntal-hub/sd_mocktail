# Data model

MongoDB Atlas (free tier: 512 MB including indexes). Mongoose 9 models live in `src/modules/<module>/model.ts`. Collection names follow D-010. Sessions read only the sections their phase touches.

## Conventions

**Common fields** (added by `lib/db/base-plugin.ts` to every business collection unless marked otherwise):

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | Used in URLs and references, never shown as a "number" |
| `businessId` | ObjectId → businesses | Required; first key of every compound index |
| `createdAt`, `updatedAt` | Date (UTC) | Mongoose timestamps |
| `createdBy` | ObjectId → users \| null | null for system and scripts |
| `version` | int | Optimistic concurrency (IMP-15); services update with `{ _id, version }` |
| `archivedAt` | Date \| null | Archive, never delete (§19.3) |
| `isDemo` | bool | Development seed only (D-024); default false |

**Type shorthands**

- `L10n` = `{ en: string, bn?: string }`. Bengali falls back to English.
- `Paise` = integer number of paise, safe integer, may be `null` where "missing price" is meaningful (D-014). `null` is never treated as 0.
- `Bp` = basis points (1% = 100) for percentages, so 5% = 500 and 60/40 shares = 6000/4000.
- `LocalDate` = `"YYYY-MM-DD"` in Asia/Kolkata. `LocalTime` = `"HH:mm"`.
- `[O]` = owner-only field: never in customer, vendor or public DTOs. `[S]` = secret: never in any DTO.
- `Ref<x>` = ObjectId referencing collection x.

**Append-only collections** (no `archivedAt`, no update path in services, Mongoose hooks reject updates): `statusHistory`, `bookingSnapshots`, `enquiries`, `auditLogs`, and verified/voided money rows (status change to `void` is the only allowed update).

**Pagination**: every list query has a matching compound index and uses range pagination on `(sortKey, _id)`; page size from `config/limits.ts`. Reads use `.lean()`.

---

## 1. Identity and access

### `users` (Better Auth `user`, D-010, D-013)
Sign-in identity and role. Customer and vendor profiles link to it.
- Better Auth core: `name`, `email` (unique, lower-case), `emailVerified` bool, `image`, `createdAt`, `updatedAt`
- `role`: `"customer" | "vendor" | "owner"` (additional field, `input: false`)
- `businessId`: Ref<businesses>
- `phone`: string (E.164 `+91XXXXXXXXXX`), `phoneVerified`: false always for now (CUS-01)
- `locale`: `"en" | "bn"`
- `blockedAt`, `blockedReason` [O]
- `consentAt`, `consentVersion` (SEC-12: privacy policy version accepted)
- `deletionRequestedAt`, `anonymizedAt`
- `twoFactorEnabled` (plugin)
- Indexes: `email` unique (Better Auth); `{ businessId, role }`; **partial unique** `{ businessId, role }` where `role = "owner"` (one owner, SEC-10)

### `sessions`, `accounts`, `verifications`, `twoFactors` (Better Auth)
- `sessions`: `userId`, `token` [S] unique, `expiresAt` (TTL index), `ipAddress`, `userAgent`. Used for "active sessions" and "sign out other devices".
- `accounts`: `userId`, `providerId: "credential"`, `password` [S] (hash).
- `verifications`: `identifier`, `value` [S] (hashed OTP), `expiresAt` (TTL index). OTP: 10 min, 5 attempts (SEC-04).
- `twoFactors`: `userId`, `secret` [S], `backupCodes` [S].
- These collections do not get the common-fields plugin (Better Auth owns their shape).

### `pendingRegistrations` (D-092)
- `tokenHash` [S] unique, `role`, `email`, `name`, `phone`, `locale`, `passwordHash` [S], `consentAt`, `consentVersion`, `vendor { businessName, serviceKeys, areaNotes }` | null
- `codeHash` [S] | null (null when the address already has an account), `codeExpiresAt`, `attempts`, `expiresAt` (TTL, one hour)

---

## 2. Business and site

### `businesses`
- `name` L10n, `slug` (unique), `phone`, `whatsapp`, `email`, `address` L10n, `geo { lat, lng }`, `mapUrl`, `hours [{ day, open, close, closed }]`
- `social { facebook?, instagram?, youtube?, x?, linkedin? }` (PUB-17)
- `logo { mediaAssetId?, option: 1|2|3 }` (§5.2: default option 3, chosen by the user, D-090; owner may upload a replacement)
- `upiId`, `upiName` (PAY-03)
- `pricingRevision` int (D-017)
- `timezone: "Asia/Kolkata"`, `currency: "INR"`
- `domains []` (future, unused)
- Indexes: `slug` unique
- No `businessId` (it is the business).

### `settings` (one per business, ADM-03)
- `quotationValidityDays`, `defaultAdvancePercentBp`, `minNoticeDays`, `maxEventsPerDay`
- `tax { enabled: false, rateBp, pricesIncludeTax, label L10n }` (§9.4, A-7)
- `ai { perCustomerPerDay, globalPerDay }` (§14.1)
- `referral { enabled: false, rewardKind: "discount"|"payout", rewardPaise }` (ADM-05)
- `tasting { deductFromFinalBill: bool, defaultChargePaise: Paise }` (§14.9, D-037)
- `cancellationPolicy { tiers [{ daysBefore, percentBp }], text L10n }` (D-038)
- `defaultTimeline [{ key, title L10n, daysBefore, autoRule? }]` (§14.7)
- `vendorPhoneShareDefault: false` (VEN-08)
- `setupGuide { dismissed [key] }` (ADM-06)
- Indexes: `businessId` unique

### `calendarBlocks` (IMP-12, BME-05)
- `date` LocalDate, `reason` [O]
- Indexes: `{ businessId, date }` unique

### `siteContent` (D-022)
Keyed blocks for owner-edited text.
- `key`: `"home.hero" | "home.whyChooseUs" | "about" | "team" | "faq" | "policy.terms" | "policy.privacy" | "policy.cancellation" | "contact.hours" ...`
- `content`: validated per key (Zod discriminated union), e.g. team `items [{ name, role L10n, photoAssetId?, order }]`, faq `items [{ q L10n, a L10n, order }]`, whyChooseUs `items [{ title L10n, text L10n }]`
- `status`: `"draft" | "published"`; policies start as draft with `needsOwnerReview: true` (PUB-13)
- Indexes: `{ businessId, key }` unique

### `eventTypes` (PKG-01)
- `slug`, `name` L10n, `order`, `active`, `illustrationKey`
- Seeded: wedding, reception, birthday, engagement, annaprashan, corporate
- Indexes: `{ businessId, slug }` unique; `{ businessId, active, order }`

### `themes` (§14.8, manual planner §14.1)
- `slug`, `name` L10n, `story` L10n, `palette [{ name L10n, hex }]`
- `decorIdeas [{ area, text L10n }]`
- (`plannerOptions` from the first plan was not built: the planner uses `palette` and `decorIdeas`, D-313)
- `matchingServiceIds [Ref<services>]`, `galleryTag`, `illustrationAssetId` (labelled "Inspiration")
- `order`, `active`
- Seeded: bengali-traditional, royal, floral, minimal, modern, rustic
- Indexes: `{ businessId, slug }` unique

---

## 3. People

### `customers`
- `userId` Ref<users> | null (D-012), `name`, `nameLower`, `email` | null, `phone`, `phoneDigits`, `phoneVerified: false`, `locale`
- `addresses [{ _id, label, line1, line2, area, city, pin, zoneId?, isDefault }]`
- `notificationPrefs { email: { [type]: bool } }`
- `referralCode` (unique when present), `referredByCode`
- `source`: `"self" | "owner" | "quick_quote" | "contact"`
- `blockedAt`, `blockedReason` [O], `ownerNotes` [O]
- `deletionRequestedAt`, `anonymizedAt` (SEC-12: personal fields cleared, financial records kept)
- Indexes: `{ businessId, userId }` unique partial (userId exists); `{ businessId, email }`; `{ businessId, phoneDigits }`; `{ businessId, nameLower }`; `{ businessId, referralCode }` unique partial; `{ businessId, createdAt }`

### `vendors` (VEN-01)
- `userId` Ref<users> | null (null while the vendor was only added by the owner), `businessName`, `businessNameLower`, `contactPerson`, `email` | null, `phone`, `phoneDigits`, `ownerNotes` [O]
- `serviceKeys` (the 12 fixed categories, D-093), `areaNotes`; Phase 4 adds `zoneIds [Ref<serviceZones>]`
- `status`: `"pending" | "approved" | "rejected" | "suspended"`, `statusReason`, `statusChangedAt`, `statusChangedBy`
- `documents [{ mediaAssetId, kind, uploadedAt }]` (VEN-02: private; `kind` from `DOCUMENT_KINDS`, at most 20)
- `publicProfile { published: bool, displayName, summary L10n, fromPrices [{ serviceId, paise: Paise }], featured: bool, featuredOrder }` (§14.10, IMP-09: owner-set public prices only)
- `stats { requested, accepted, completed, ratingSum, ratingCount }` (recomputed by services; VEN-10)
- Indexes: `{ businessId, userId }` unique partial (userId exists); `{ businessId, email }`; `{ businessId, businessNameLower }`; `{ businessId, status, createdAt }`; `{ businessId, "publicProfile.published", "publicProfile.featured", "publicProfile.featuredOrder" }`; `{ businessId, phoneDigits }`

### `partners` (PTR-01, owner-only collection: never in any non-owner DTO)
- `name`, `phone`, `email`, `joinedOn` LocalDate, `active`, `notes`
- No `userId`: partners never sign in (ACC-03)
- Indexes: `{ businessId, active }`

---

## 4. Catalogue

### `serviceCategories` (SRV-01)
- `parentId` Ref<serviceCategories> | null (subcategories), `slug`, `name` L10n, `summary` L10n, `imageAssetId?`, `illustrationKey`, `order`, `active`
- Seeded 12: catering, decoration, lighting, photography-videography, makeup-styling, mocktail-beverage, dj-sound, tent-furniture, flower-decoration, hospitality-staff, transport, custom-services
- Indexes: `{ businessId, slug }` unique; `{ businessId, parentId, order }`

### `services` (SRV-02, SRV-03, SRV-07)
- `categoryId`, `subcategoryId?`, `slug`, `name` L10n, `description` L10n, `imageAssetIds []`, `details` L10n, `includedItems [L10n]`
- `additionalOptions [{ key, name L10n, pricingRuleId? }]`
- `zoneIds []` (service locations), `availabilityNote` L10n
- `status`: `"draft" | "active" | "archived"`, `featured`, `popular`, `order`
- `isAddOn`, `addOnKind?`: `"stage_decoration" | "entrance_decoration" | "mandap" | "return_gifts" | "invitation_cards" | "extra_counters" | "special_arrangements"`
- `fulfilment`: `"in_house" | "vendor"` (WF-05)
- `publicFromPricePaise` Paise (derived on save from active rules; for listings)
- `linkedPackageIds []` (maintained by the packages service)
- Indexes: `{ businessId, slug }` unique; `{ businessId, categoryId, status, order }`; `{ businessId, status, featured }`; `{ businessId, status, popular }`; `{ businessId, isAddOn, status }`

### `servicePricingRules` (SRV-04 to SRV-06)
- `serviceId`, `name` L10n, `type`: `FIXED | PER_PERSON | PER_PLATE | PER_UNIT | PER_HOUR | PER_DAY | PER_TRIP | QUANTITY_TIERS | GUEST_TIERS | CUSTOM | ON_REQUEST | PER_N_GUESTS`
- `unitLabel` L10n
- `sellingPaise` Paise, `additionalChargesPaise` Paise + `additionalChargesLabel` L10n (these two may reach customers)
- `internalCostPaise` Paise [O], `vendorRatePaise` Paise [O]
- `tiers [{ min, max | null, sellingPaise, costPaise [O] }]`
- `perNGuests` int (staff: one per N guests, rounded up)
- `minQty`, `maxQty`, `minChargePaise`, `validFrom`, `validTo`, `active`, `isDefault`
- Indexes: `{ businessId, serviceId, active }`

### `menuCategories` (FOOD-02)
- `slug`, `name` L10n, `order`, `illustrationKey`, `active`
- Seeded 17: rice, roti-naan, dal, vegetable, fish, chicken, mutton, paneer, starter, salad, chutney, papad, sweet, ice-cream, beverage, live-counter, custom
- Indexes: `{ businessId, slug }` unique

### `menuItems` (dishes; FOOD-01, FOOD-04, MB-01)
- `nameBn`, `nameEn`, `slug`, `searchKeywords [string]` (Latin spellings such as "kosha mangsho"; normalised lower-case)
- `imageAssetId?` (else category illustration), `categoryId`, `diet`: `"veg" | "nonveg"`, `tier`: `"normal" | "premium"`
- `isLiveCounter`, `counterRuleId?` Ref<servicePricingRules> (D-031)
- `sellingPaise` Paise (reference price), `internalCostPaise` Paise [O]
- `premiumSurchargePaise` Paise (premium only; null = Price on Request; 0 = included)
- `description` L10n, `available`, `alternativeIds []`, `countsTowardSlab` (default true; live counter default false, IMP-04), `active`
- Indexes: `{ businessId, slug }` unique; `{ businessId, active, categoryId }`

### `menuTemplates` (MENU-01, MENU-03, MENU-04)
- `name` L10n, `slug`, `description` L10n, `status`: `"draft" | "active" | "archived"`, `featured`, `isSample`
- `suggestedCateringType?`, `suggestedGuests?`
- `sections [{ key, title L10n, slots [Slot] }]`
- **Slot** = `{ key, rule: "single" | "choose_one" | "alternatives", options [{ menuItemId, isDefault }], chosenId?, note L10n }`
- Seed: "Bengali Wedding Catering, 800 guests", 19 slots, dishes without prices
- Indexes: `{ businessId, slug }` unique; `{ businessId, status, featured }`

### `cateringConfigVersions` (§9.2, §9.3; versioned; immutable once published)
- `versionNo` int, `effectiveFrom` Date, `note`, `status: "published"` (editing creates a new version)
- `itemSlabs [{ key, min, max | null }]` (seed 1–6, 7–10, 11–14, 15–18, 19+), `guestSlabs [{ key, min, max | null }]` (seed 1–99, 100–199, 200–499, 500–799, 800+)
- `types`: map of `FOOD_ONLY | SERVING_ONLY | FOOD_SERVING | COMPLETE` →
  - `enabled`, `servingMode: "included" | "separate"` (FOOD_SERVING only)
  - `cells [{ itemSlabKey | "ANY", guestSlabKey, sellingPaise: Paise, costPaise: Paise [O] }]`
  - `components`: map of `serving_staff | buffet_setup | buffet_management | plate_distribution | water_service | table_service | utensils_crockery | transport | cleanup | additional_counters | catering_management` → `{ mode: "included" | "optional" | "not_offered", ruleType, sellingPaise, costPaise [O], perNGuests?, tiers? }`
- Validation (service + `core/pricing/slabs.ts`): no gaps, overlaps or inverted ranges
- Indexes: `{ businessId, versionNo }` unique; `{ businessId, effectiveFrom }`
- Size: about 25 KB per version

### `discounts` (§9.4)
- `name` L10n, `kind: "percent" | "fixed"`, `valueBp` or `valuePaise`, `capPaise?`, `minOrderPaise?`, `validFrom?`, `validTo?`, `eventTypeIds []`, `automatic` bool, `active`
- Indexes: `{ businessId, active, automatic }`

### `serviceZones` (§9.4 location; PUB-12 service areas, D-022)
- `slug`, `name` L10n, `localities [L10n]`, `pinCodes []`
- `transportRule { type, sellingPaise, costPaise [O], perKmPaise? } | null` (null → transport line "Price on Request")
- `showPublicly`, `order`, `active`
- Indexes: `{ businessId, slug }` unique

### `packages` (§10, §9.6)
- `slug`, `name` L10n, `description` L10n, `category: "basic" | "classic" | "premium" | "luxury" | "custom"`, `eventTypeIds []`, `imageAssetIds []`
- `basePricePaise` Paise
- `baseSet { cateringType, guestCount, menu { sections [Section] }, components [...], services [{ serviceId, ruleId, qty, required }] }`
- `guestCapacity { min, max }`, `specialPerPlatePaise` Paise, `perPlateOffsetPaise` (D-033), `offsetConfigVersion`
- `includedServiceValuePaise` (display), `addOns [{ serviceId, ruleId }]`, `inclusions [L10n]`, `exclusions [L10n]`, `terms` L10n, `discountIds []`
- `customisation { menu, premium, cateringType, guests, services, decorationTheme: bool; minGuests, maxGuests }` (PKG-04)
- `isCateringBase` (PKG-02; seeded unpriced and unpublished), `status: "draft" | "active" | "inactive" | "archived"`, `featured`
- `revision` int (bumps on each template change; PKG-06 "This package was updated")
- `costWarning { belowCost: bool, at }` [O] (PKG-07)
- Indexes: `{ businessId, slug }` unique; `{ businessId, status, featured }`; `{ businessId, status, eventTypeIds }`

### As built (2026-12-25, D-130 to D-146); where it differs from the lists above, this is right
- `services`: no `publicFromPricePaise` (D-138) and no `additionalOptions` (D-137). The twelfth category slug is `custom` (D-093).
- `servicePricingRules`: new `isOption`. `internalCostPaise` and `vendorRatePaise` are separate and both count as cost.
- `menuItems`: `counterRule` (embedded rule with cost, or null) instead of `counterRuleId`.
- `cateringConfigVersions.types.*.components.*`: `{ mode, rule }`, where `rule` is the shared embedded rule.
- `serviceZones.transportRule`: the same embedded rule; no `perKmPaise` (D-144).
- `menuTemplates` slots have no `chosenId`: a choice belongs to a saved menu, not to the template.
- Optional bilingual texts of these collections are stored as `""`, not left out.
- New media purposes `service` and `dish`.

---

## 5. Customer planning

### `savedMenus` (MB-04, MB-06)
- `customerId`, `name`, `cateringType?`, `guestCount?`, `sections [Section]`, `sourceTemplateId?`
- `lastPrice { status, totalPaise | null, configVersion, at }` (public shape only)
- `clientRev` int (D-049)
- Indexes: `{ businessId, customerId, archivedAt, updatedAt }`

### `events` (event plans and drafts; §11, PKG-06, BME-07)
- `customerId`, `kind: "wizard" | "package" | "catering" | "single_service"`, `title`
- `status: "draft" | "submitted" | "booked" | "archived"`, `bookingId?`
- `details { eventTypeId, eventDate, startTime, endTime, startsAt, endsAt, overnight, venueName, address, zoneId, guestCount, setting: "indoor" | "outdoor", diet: "veg" | "nonveg" | "both", specialRequirements }`
- `budget { mode: "exact" | "range" | "per_person", amountPaise, minPaise, maxPaise, strict, allocations [{ categoryId, plannedPaise }] }` (CUS-05, D-023)
- `selection { cateringType, menu { sections }, components [...], services [{ serviceId, ruleId, qty, options }], addOns [...], decoration { themeId, stage, flowers, lighting, entrance, mandap } }`
- `package { packageId, packageRevision, baseCopy }` (customer's own copy; template untouched)
- `preferredVendorIds []` (§14.10), `designId?` (§14.1 "use in my event")
- `lastPrice { status, totalPaise | null, configVersion, at }`
- `wizardStep`, `completedSteps []`, `sharedBudget` bool (§14.11), `clientRev`
- Indexes: `{ businessId, customerId, status, updatedAt }`; `{ businessId, bookingId }`

### `eventGuests` (§14.6)
- `eventId`, `name`, `phone?`, `email?`, `group`, `partySize`
- `inviteStatus: "not_shared" | "link_shared" | "opened" | "responded"` (never "delivered")
- `rsvp { attending: bool | null, count, food: "veg" | "nonveg" | "any", message, respondedAt }`
- `tokenHash` [S] (private link), `openedAt`, `checkedInAt`, `checkedInCount`
- Indexes: `{ eventId, group, name }`; `tokenHash` unique

### `eventTasks` (§14.7)
- `eventId`, `templateKey?`, `title` (L10n for generated, string for custom), `dueDate` LocalDate, `done`, `doneAt`, `doneBy`, `assigneeCollaboratorId?`, `autoRule?: "booking_created" | "advance_received" | "quotation_accepted" | "final_paid"`, `order`
- Indexes: `{ eventId, dueDate }`

### `eventActivityLogs` (§14.11 activity history)
- `eventId`, `actorUserId`, `action`, `summaryKey`, `params`, `at`
- Indexes: `{ eventId, at }`

### `familyCollaborators` (§14.11)
- `eventId`, `ownerCustomerId`, `inviteEmail`, `userId?`, `permission: "view" | "comment" | "edit"`, `status: "invited" | "active" | "removed"`, `inviteTokenHash` [S], `invitedAt`, `acceptedAt`, `removedAt`
- Indexes: `{ eventId, status }`; `{ userId, status }`; `{ eventId, inviteEmail }` unique

### `eventComments` (§14.11 comments and menu suggestions)
- `eventId`, `authorUserId`, `body`, `kind: "comment" | "menu_suggestion"`, `suggestion { slotKey, menuItemId }?`, `suggestionStatus: "pending" | "accepted" | "declined"`
- Indexes: `{ eventId, createdAt }`

### `savedDesigns` (§14.1, §14.3, §14.4)
- `customerId`, `eventId?`, `kind: "menu_card" | "invitation" | "ai_concept" | "manual_concept"`, `templateKey`, `locale: "en" | "bn" | "both"`, `data` (validated per kind), `imageAssetId?`, `aiAssisted` bool
- Indexes: `{ businessId, customerId, kind, updatedAt }`

### `tastingRequests` (§14.9)
- `customerId`, `bookingId?`, `vendorId?` (null = our own kitchen), `date`, `time` (what the customer asked for or agreed to), `participants`, `menuItemIds []`, `note`
- `status: "requested" | "approved" | "proposed" | "declined" | "completed" | "cancelled"`, `proposed { date, time } | null`, `decisionNote`, `paymentId?`
- `chargePaise` | null (nobody has said yet), `agreedChargePaise` | null (what the customer knows and agreed to), `deducted` (the setting on the day they asked)
- Indexes: `{ businessId, status, date }`; `{ businessId, customerId, createdAt }`; `{ businessId, paymentId }` partial

### `designConcepts` (§14.1, D-312)
- `customerId`, `source: "planner" | "assisted"`, `eventTypeId?`, `themeId?`, `setting`, `name`, `story`, `palette [{ name, hex }]`, `areas [{ area, text }]`, `menuMood`, `serviceIds []`
- Never a price, never the picture a customer sent along. Removed with the customer's personal details.

### As built in Phase 9 (2026-12-27, D-284 to D-317); where it differs from the lists above, this is right
- `trackerUpdates`: also `withdrawn` (a correction that says it did not happen); `correctsId` is unique. Photos of the owner have the media purpose `event_photo`.
- `vendors.publicProfile.fromPrices [{ serviceKey, paise }]` (by kind of service, not by `serviceId`). `events.preferredVendorIds` at most 5, copied to `enquiries.preferredVendorIds`.
- `events`: also `sharedMenuIds []`, `replyLink {nonce, tokenHash}` (the link on invitations), `guestsChangedAt` (makes changes to a
  list wait for each other).
- `eventGuests`: `name`, `nameLower`, `phone`, `group`, `invited` (null = they may decide), `linkNonce`, `tokenHash` (unique), `sharedAt`,
  `openedAt`, `reply {attending, count, food any|veg|nonveg, message, at, by guest|host}`, `fromInvitation`, `checkedInCount`, `checkedInAt`.
  No email and no stored status: `guestStatus()` works it out.
- `familyCollaborators`: one row for each address and event; `status` invited, active or removed; `tokenHash`, `expiresAt`, `userId`, `name`.
- `eventComments`: `kind` comment or menu_suggestion, `suggestionStatus`; `eventActivityLogs`: `kind` and `about`, the sentence is made when read.
- `savedDesigns.eventId`: the event whose reply link stands on an invitation.
- `eventTasks`: own tasks and marks on a step of the owner's list only; the steps themselves come from `settings.defaultTimeline` (empty =
  `DEFAULT_TIMELINE` in `src/core/planning.ts`) and are never stored.
- `reviews`: as §9; photos are media with the purpose `review_photo`, shown through `/api/photos` to everyone only while the review is approved.

### As built (2026-12-26, D-190 to D-207); where it differs from the lists above, this is right
- `packages`: as DATA-MODEL §4, with `addOnIds`, without `costWarning` and without separate limits for customising. New media purpose `package`.
- `savedMenus`: `draftKey`, `editorId`, `clientRev`, `lastPrice` (what the server calculated at the last save).
- `events` (drafts only so far): `kind` (`package`, `catering`), the plan's fields, `package: { id, copy, keptRevision }`, the same draft fields.
  Phase 6 adds the rest of the event.

---

## 6. Sales and workflow

### `enquiries` (immutable; D-011)
- `enquiryNumber` (`SD-ENQ-YYYY-NNNN`), `bookingId`, `source: "wizard" | "package" | "catering" | "single_service" | "quick_quote"`
- `customerId`, `contact { name, phone, email }` (copy at submission), `locale`
- `request` (frozen copy: event details, selection, budget, preferred vendors, special requirements)
- `priceAtSubmit` (server engine breakdown, public shape), `submittedAt`, `idempotencyKey`
- Indexes: `{ businessId, enquiryNumber }` unique; `{ businessId, bookingId }`; `{ businessId, submittedAt }`

### `bookings` (booking case; §15.2)
- `enquiryNumber`, `bookingNumber?` (`SD-BK-...`; timing per Q-1), `customerId`, `eventId?`, `enquiryId`, `locale`
- `status`: `DRAFT | ENQUIRY_SUBMITTED | UNDER_REVIEW | VENDOR_QUOTE_REQUESTED | VENDOR_QUOTE_RECEIVED | QUOTATION_PREPARED | QUOTATION_SENT | NEGOTIATION | AWAITING_ADVANCE | CONFIRMED | VENDOR_ASSIGNED | PREPARATION | IN_PROGRESS | COMPLETED | CANCELLED | REFUND_PENDING | REFUNDED`
- `statusChangedAt`, `eventTypeId`, `eventDate`, `startsAt`, `endsAt`, `guestCount`, `zoneId`
- `services [{ key, serviceId, name L10n, categoryId, fulfilment, assignmentId?, state }]` (Booking Services, embedded)
- `currentQuotationId?`, `currentRevisionId?`, `currentSnapshotId?`, `snapshotSeq`
- `agreedPricePaise?`, `grossPricePaise?`, `discountPaise?`, `taxPaise?` (copied from the newest snapshot for queries)
- `advanceRequiredPaise?`, `fees [{ key, label L10n, amountPaise, voidedAt? }]` (D-037, D-310)
- `cancellation { requestedAt, requestedBy, reason, status: "requested" | "approved" | "declined", chargePaise, decidedAt, decidedBy, note }`
- `ownerNotes` [O], `completedAt`, `reviewId?`, `ownerUnread` bool
- Indexes: `{ businessId, enquiryNumber }` unique; `{ businessId, bookingNumber }` unique partial; `{ businessId, status, eventDate }`; `{ businessId, customerId, createdAt }`; `{ businessId, eventDate }`

### `statusHistory` (append-only; WF-02)
- `bookingId`, `from`, `to`, `actorUserId`, `actorRole`, `note`, `isCorrection`, `at`
- Indexes: `{ bookingId, at }`

### `quotations` (QT-01)
- `bookingId`, `customerId`, `quotationNumber` (`SD-QT-YYYY-NNNN`), `currentRevisionNo`, `latestStatus`
- Indexes: `{ businessId, quotationNumber }` unique; `{ businessId, bookingId }`

### `quotationRevisions` (each revision its own document; QT-03)
- `quotationId`, `bookingId`, `revisionNo`, `displayNumber` (`SD-QT-2026-0001-R2`), `kind: "initial" | "revision" | "change_order" | "renewal"`
- `status: "draft" | "sent" | "accepted" | "rejected" | "expired" | "superseded"`, `locale`
- Copies: `business`, `customer`, `event`, `cateringType`, `menu`, `itemCount`, `perPlatePaise`
- `lines [{ key, group: "catering" | "serving" | "decoration" | "photography" | "other" | "addon" | "fee" | "discount" | "tax" | "rounding", label L10n, qty, unit, unitPaise, amountPaise, source: "engine" | "override", overrideNote [O], costPaise [O], assignmentId? }]`
- `totals { grossPaise, discountPaise, taxPaise, roundingPaise, totalPaise, advancePaise, duePaise }`
- `marginPaise` [O], `configVersion`, `validUntil` Date, `terms` L10n
- `sentAt`, `viewedAt`, `respondedAt`, `response { action: "accept" | "reject" | "request_changes", comment, reason }`
- Indexes: `{ quotationId, revisionNo }` unique; `{ businessId, status, validUntil }`; `{ bookingId, revisionNo }`

### `bookingSnapshots` (append-only; WF-06)
- `bookingId`, `seq`, `quotationRevisionId`, `acceptedAt`, `acceptedBy`, `changeRequestId?`
- `breakdown` (customer-safe lines and totals), `menu`, `rates` (selling rates and catering cell used), `terms`, `configVersion`
- `costs { lines [{ key, costPaise }], vendorCostPaise }` [O]
- `grossPaise`, `discountPaise`, `taxPaise`, `agreedPaise`
- Indexes: `{ bookingId, seq }` unique

### `changeRequests` (IMP-07, §14.6 quantity adjustment)
- `bookingId`, `source: "customer" | "rsvp"`, `kind: "guest_count" | "menu" | "services" | "other"`, `payload { from, to }`, `note`, `status: "open" | "quoted" | "accepted" | "declined" | "withdrawn"`, `quotationRevisionId?`
- Indexes: `{ businessId, status, createdAt }`; `{ bookingId }`

---

### As built (2026-12-26, D-210 to D-227), with quotations, payments and vendor assignments; where it differs, this is right
- `bookings`: `cancellation { status, requestedAt, requestedBy, reason, chargePaise, decidedAt, decidedBy, note }`; `services[] { key, categoryId, serviceId, name, fulfilment }`.
- `quotationRevisions`: `kind`, `input` (choices of the owner), `document` (what the customer reads, frozen on sending), `costs` (owner only, frozen), `displayNumber`, `response`.
- `quotationRevisions.input.packageId` (text, "" = none); `document.packageServices` (services inside the package's price).
- `changeRequests`: `status: open | quoted | accepted | declined`, `answer`.
- `vendorAssignments`: `quotes[]` with `rev, breakdown, status, ownerNote`; `agreedCostPaise` can be set once; `allowCustomerPhone`; `completionApprovedAt`.
- `trackerUpdates`: `step`, `note`, `photoAssetId` (media purpose `tracker_photo`, private).
- `vendors.zoneIds`. `settings.quotationTerms`. `reminderKeys` as planned (TTL 400 days). `calendarBlocks`: unique among days that are not archived.

### As built (2026-12-26, D-250 to D-267): events and requests; where it differs, this is right
- `events`: details.{startTime,endTime,venue,place,setting,diet}, budget, allocations, selection.{catering,
  categoryIds,optionalIds}, wizardStep, submittedAt, enquiryNumber, bookingId.
- `enquiries`: request.plan (requested-plan.ts), preferredVendorIds (field only; Phase 9 fills and compares).

## 7. Vendor work

### `vendorAssignments` (WF-07, WF-08, VEN-07, VEN-08)
- `bookingId`, `vendorId`, `serviceKeys []`, `eventDate` (copy for calendar queries)
- `status: "requested" | "accepted" | "rejected" | "quote_submitted" | "quote_approved" | "quote_declined" | "assigned" | "preparing" | "in_progress" | "completed" | "cancelled"`
- `requestedAt`, `respondedAt`, `rejectReason`
- `quotes [{ rev, amountPaise, breakdown [{ label, amountPaise }], notes, validUntil, submittedAt, status: "submitted" | "approved" | "declined" | "revision_requested", ownerNote }]` (D-019)
- `agreedCostPaise` [O to customers; the vendor sees its own agreed amount], `sellingPricePaise` [O] (never to vendor or customer except through quotations)
- `allowCustomerPhone` bool (VEN-08), `completedAt`, `completionApprovedAt`
- Indexes: `{ businessId, vendorId, status, eventDate }`; `{ businessId, bookingId }`; `{ businessId, status, requestedAt }`

### `trackerUpdates` (§14.12, VEN-09)
- `bookingId`, `assignmentId?`, `step: "vendor_arrived" | "decoration_completed" | "catering_ready" | "photographer_arrived" | "food_service_started" | "event_completed" | "progress_note"`
- `note`, `photoAssetId?`, `actorUserId`, `actorRole`, `at`, `correctsId?`, `correctionReason?`
- Indexes: `{ bookingId, at }`

### `vendorRateCards` (VEN-04)
- `vendorId`, `serviceId`, `ruleType`, `ratePaise`, `notes`, `status: "pending" | "approved" | "rejected"`, `reviewedBy`, `reviewedAt`, `reason`, `supersedesId?`
- Never read by the pricing engine (customer prices come from `servicePricingRules`)
- Indexes: `{ businessId, status, createdAt }`; `{ vendorId, serviceId, status }`

### `vendorAvailability` (VEN-05)
- `vendorId`, `date` LocalDate, `state: "available" | "busy" | "blocked"`, `source: "manual" | "assignment"`, `assignmentIds []`
- Indexes: `{ vendorId, date }` unique; `{ businessId, date, state }`

### `vendorPortfolioItems` (VEN-06, D-021)
- `vendorId`, `mediaAssetId`, `caption` L10n, `categoryId`, `status: "pending" | "approved" | "rejected"`, `reviewedBy`, `reviewedAt`
- Indexes: `{ vendorId, status }`; `{ businessId, status, createdAt }`

### As built (2026-12-25, D-170 to D-183), with shareLinks, savedDesigns and mediaAssets; where it differs, this is right
- `vendorRateCards`: vendorId, serviceKey, title, unit, ratePaise, notes, status (pending, approved, rejected, replaced,
  withdrawn), reason, supersedesId, reviewedAt, reviewedBy.
- `vendorAvailability`: vendorId, date, manualState (busy, blocked, available or none), assignmentIds. One row for a day.
- `vendorPortfolioItems`: vendorId, mediaAssetId, serviceKey, caption {en, bn}, status, reason, reviewedAt, reviewedBy.
- `vendors.serviceRequest`: { serviceKeys, requestedAt, status, reason }.
- `shareLinks`: kind (menu, quotation, event, design), resourceId, tokenHash (unique), createdBy, expiresAt, revokedAt,
  openCount, lastOpenedAt.
- `savedDesigns`: customerId, kind (menu_card, invitation), templateKey, colorSet, language (bn, en, both), data, photoAssetId.
- `mediaAssets.ownerKind`: also `customer`; purposes `vendor_portfolio` and `design_photo`.

---

## 8. Money (owner-facing; customers and vendors see only their own rows through DTOs)

### `payments` (customer payments and refunds; PAY-01 to PAY-06, PAY-08, D-018)
- `bookingId`, `customerId`, `type: "payment" | "refund"`
- `kind`: payment → `"advance" | "partial" | "final" | "due" | "tasting"`; refund → `refundKind: "cancellation" | "price_reduction" | "overpayment"`
- `amountPaise`, `taxPortionPaise?` (price-reduction refunds with GST, D-034)
- `date` LocalDate, `method: "cash" | "upi" | "bank_transfer" | "other"`, `upiRef`, `upiRefNormalized`, `txnRef`
- `status: "awaiting_verification" | "verified" | "rejected" | "void"` (only `verified` counts, PAY-02)
- `proofAssetId?` (private), `notes`, `reason` (refunds), `submittedBy: "customer" | "owner"`
- `verifiedBy`, `verifiedAt`, `rejectReason`, `voidReason`, `voidedBy`, `voidedAt`
- `receiptNumber?` (`SD-RC-...`, on verification of a payment, PAY-05), `idempotencyKey`, `overpaymentConfirmed`
- Indexes: `{ businessId, bookingId, status }`; `{ businessId, status, createdAt }`; `{ businessId, upiRefNormalized }`; `{ businessId, receiptNumber }` unique partial; `{ businessId, date }`

### `vendorPayments` (PAY-07, PAY-09)
- `number` (`SD-VP-...`), `vendorId`, `assignmentId`, `bookingId`, `kind: "advance" | "partial" | "final"`, `amountPaise`, `date`, `method`, `ref`, `notes`
- `status: "recorded" | "void"`, `voidReason`, `overAgreedConfirmed`
- Never an expense
- Indexes: `{ businessId, vendorId, date }`; `{ businessId, assignmentId }`; `{ businessId, date }`

### `expenses` (§16.1)
- `number` (`SD-EX-...`), `category: "catering" | "decoration" | "lighting" | "photography" | "transport" | "staff" | "equipment" | "marketing" | "operational" | "other"`
- `description`, `amountPaise`, `date`, `bookingId?`, `paymentStatus: "paid" | "unpaid" | "part_paid"`, `method`, `notes`, `billAssetId?`
- `paidByPartnerId?` (PTR-05: also credited in the partner ledger)
- `status: "active" | "void"`, `voidReason`, `doubleCountAcknowledged` (EXP-04)
- Indexes: `{ businessId, date }`; `{ businessId, category, date }`; `{ businessId, bookingId }`

### `commissions` (FIN-03, IMP-06)
- `direction: "payable" | "receivable"`, `partyKind: "agent" | "referrer" | "vendor" | "customer"`, `partyName`, `vendorId?`, `customerId?`, `bookingId`
- `basis: "fixed" | "percent"`, `rateBp?`, `baseKind?: "agreed_price_ex_tax" | "vendor_cost"`, `amountPaise`, `dueDate`, `status: "due" | "paid" | "void"`, `paidAt`, `referralId?`
- No default rate
- Indexes: `{ businessId, bookingId }`; `{ businessId, status, dueDate }`

### `partnerShareAgreements` (PTR-03)
- `effectiveFrom` LocalDate, `shares [{ partnerId, percentBp }]` (must total 10000), `note`
- Indexes: `{ businessId, effectiveFrom }`

### `partnerLedger` (PTR-02, PTR-05; separate from profit)
- `partnerId`, `type: "contribution" | "withdrawal" | "partnership_expense" | "expense_paid_personally" | "distribution" | "settlement"`, `direction: "in" | "out"`, `amountPaise`, `date`, `expenseId?`, `distributionId?`, `method`, `ref`, `notes`, `status: "active" | "void"`, `voidReason`
- Never references vendor payments
- Indexes: `{ businessId, partnerId, date }`; `{ businessId, date }`

### `profitDistributions` (PTR-04, PTR-06)
- `periodFrom`, `periodTo`, `netProfitPaise` (from `core/finance` at creation), `undistributedBeforePaise`, `amountPaise`, `agreementId`, `allocations [{ partnerId, percentBp, amountPaise }]`
- `status: "draft" | "confirmed" | "void"`, `confirmedBy`, `confirmedAt`, `exceedsUndistributedAcknowledged`
- Indexes: `{ businessId, periodTo }`

### `referrals` (ADM-05)
- `referrerCustomerId`, `code`, `refereeCustomerId`, `bookingId?`, `status: "pending" | "qualified" | "approved" | "rejected" | "paid"`, `rewardKind: "discount" | "payout"`, `rewardPaise`, `appliedAs { quotationRevisionId? } | { commissionId? }` (exactly one: counts once), `decidedBy`
- Indexes: `{ businessId, status }`; `{ businessId, refereeCustomerId }` unique

### As built (2026-12-25, D-150 to D-165); where it differs from the lists above, this is right
- `expenses`: `payments [{ amountPaise, date, method, partnerId }]` replaces `paymentStatus`, `method`, `paidByPartnerId`; `bookingId` is there and always null; `voidReason, voidedAt, voidedBy`.
- `partners`: `joinedOn` (day), `ledgerChanges` (counter, see D-161).
- `partnerShareAgreements`: `status active|void` with void fields; one active agreement per first day.
- `partnerLedger`: types contribution, withdrawal, expense_paid_personally, distribution, settlement; `direction in|out`, `method, ref, expenseId, distributionId`, void fields.
- `profitDistributions`: `periodFrom, periodTo, netProfitPaise, undistributedBeforePaise, amountPaise, agreementId, allocations [{ partnerId, percentBp, amountPaise }], status draft|confirmed|void, exceedsUndistributedAcknowledged`.
- `mediaAssets`: new purpose `bill` (private; JPG, PNG, WebP, PDF; 10 MB).

---

### As built in Phase 8 (2026-12-26, D-270 to D-283); where it differs from the lists above, this is right
- `payments`: also `submissionKey` (one form, one payment), `submittedBy`, `proofAssetId` (media purpose `payment_proof`, private), `refundKind`, `reason`, `voidReason, voidedAt, voidedBy`. A price reduction that moves no money has the type refund and stays `awaiting_verification`: it lowers the price and counts nowhere as money.
- `vendorPayments`: `type: "payment" | "return"`, `kind`, amount, day, method, reference; void with a reason.
- `commissions`: `direction`, `vendorId` or `partyName`, the terms (percentage and base) beside the fixed `amountPaise`, `dueDate`, `status: due | paid | void`, `referralId`.
- `expenses`: `bookingId` is in use, with `doubleCountConfirmed` when the owner ticked the question of EXP-04.
- `referrals`: `{ referrerCustomerId, code, refereeCustomerId, rewardKind, rewardPaise, status: pending | approved | rejected, commissionId?, refundId?, rejectReason, decidedBy, decidedAt }`; one per friend (unique `businessId + refereeCustomerId`). "Ready to decide" is not stored: the friend has a completed booking.
- `settings`: `balanceDueDays` (0 = on the day), `referral { enabled, rewardKind, rewardPaise }`.

## 9. Marketing

### `galleryItems` (§18.1, IMP-14)
- `kind: "image" | "video" | "youtube"`, `mediaAssetId?`, `youtubeId?`, `title` L10n, `caption` L10n
- Tags: `eventTypeId?`, `categoryIds []`, `themeId?`, `budgetRange?`, `guestRange?`, `eventDate?`, `featured`, `bookingId?`
- `consent` bool, `consentNote`, `realEventConfirmedBy`, `realEventConfirmedAt` (GAL-04: both required to publish)
- `status: "unpublished" | "published"`, `publishedAt`, `order`
- `source: "import" | "upload"`, `contentHash`, `sourcePath`
- Indexes: `{ businessId, status, eventTypeId, order }`; `{ businessId, status, featured, order }`; `{ businessId, contentHash }` unique

### `reviews` (§18.2)
- `source: "customer" | "external"`, `bookingId?` (customer: one per booking), `customerId?`, `displayName`, `eventTypeId`
- `overall` 1–5, `perService [{ categoryId, rating }]`, `text`, `photoAssetIds []`, `locale` (text and ratings never editable by the owner)
- `status: "pending" | "approved" | "hidden"`, `featured`, `hiddenReason` (required to hide `overall <= 2`), `reply { text, at }`
- `external { personName, date, permissionNote }` (labelled "Shared with us directly"; excluded from averages)
- Indexes: `{ businessId, bookingId }` unique partial; `{ businessId, status, featured, createdAt }`; `{ businessId, source, status }`

### As built (2026-12-25, D-110 to D-126); where it differs from the lists above, this is right
- New collections: `siteContent`, `themes`, `galleryItems`, `reviews`, `enquiries`, `contactMessages`, `bookings` and
  `statusHistory` (bookings: only the fields that D-073 needs).
- `mediaAssets`: photo and video purposes, `variants`, `width`, `height`, `blurDataUrl`.
- New notification types for the owner: `newEnquiry` (number, name, event) and `newMessage` (name), both also by email.
- Removing a customer's personal details also blanks their enquiries and deletes contact messages from the same phone
  or email (`forgetEnquirer`, called by `deleteCustomerAccount`).

---

## 10. Communication

### `notifications` (§17.1, §17.2)
- `recipientUserId`, `recipientRole`, `type`, `params`, `link`, `readAt`, `createdAt`
- Text is rendered from the template in the recipient's language
- Indexes: `{ recipientUserId, createdAt }`; `{ recipientUserId, readAt }`; TTL 365 days on `createdAt`

### `notificationTemplates` (§17.2: owner toggles and wording)
- `type`, `inApp` bool, `email` bool, `subject` L10n, `body` L10n (placeholders validated)
- Indexes: `{ businessId, type }` unique

### `emailLog` (D-065)
- `to`, `type`, `locale`, `subject`, `status: "queued" | "sent" | "failed"`, `attempts`, `lastError`, `providerMessageId`, `relatedRef`, `sentAt`
- Indexes: `{ businessId, status, createdAt }`; TTL 180 days on `createdAt`

### `contactMessages` (PUB-11)
- `name`, `phone`, `email`, `message`, `locale`, `status: "new" | "read" | "archived"`, `ipHash`
- Indexes: `{ businessId, status, createdAt }`

### `reminderKeys` (§17.4: safe to run twice)
- `key` (e.g. `due:<bookingId>:<date>`, `event:<bookingId>:d-1`), `sentAt`
- Indexes: `key` unique; TTL 400 days

---

## 11. Platform

### `counters` (§4.4, D-016)
- `key` (`<businessId>:<kind>:<year>`), `seq`; updated with `findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { upsert: true })` inside the caller's transaction
- Kinds: `ENQ`, `BK`, `QT`, `RC`, `EX`, `VP`, `TS` (tasting)
- Indexes: `key` unique

### `auditLogs` (SEC-09; append-only)
- `actorUserId`, `actorRole`, `category: "auth" | "pricing" | "status" | "payment" | "refund" | "void" | "approval" | "block" | "export" | "settings" | "content"`, `action`, `entity`, `entityId`
- `changes [{ field, from, to }]` (changed fields only; secrets redacted), `ipHash`, `userAgent` (short), `at`
- Indexes: `{ businessId, at }`; `{ businessId, entity, entityId, at }`; `{ businessId, category, at }`; partial TTL 365 days for `category: "auth"` (sign-in history)

### `idempotencyKeys` (IMP-15)
- `scope`, `key`, `userId?`, `status: "pending" | "done"`, `resultRef`, `createdAt`
- Indexes: `{ scope, key }` unique; TTL 48 h

### `rateLimits` (SEC-04, D-066)
- `key` (`<action>:<ip|user|email>:<keyed hash>`; the address itself is never stored), `count`, `windowStart`, `expiresAt`
- Indexes: `key` unique; TTL on `expiresAt`

### `shareLinks` (MB-07, §18.3)
- `tokenHash` [S] unique, `kind: "menu" | "quotation" | "event" | "design"`, `resourceId`, `createdBy`, `expiresAt`, `revokedAt`, `lastOpenedAt`, `openCount`
- Indexes: `tokenHash` unique; `{ businessId, resourceId }`

### `mediaAssets` (storage interface)
- Built in Phase 2: `provider: "local" | "cloudinary"`, `key` (public ID), `contentType`, `bytes`, `name`, `visibility`, `ownerKind: "business" | "vendor"`, `ownerId`, `purpose: "vendor_document" | "logo"`, `status: "pending" | "ready"`; indexes `{ businessId, ownerKind, ownerId, purpose }`, `{ status, createdAt }`. The rest below is added by the phase that needs it.
- `width`, `height`, `blurDataUrl`, `variants []`
- `visibility: "public" | "private"`, `ownerKind: "business" | "customer" | "vendor"`, `ownerId`, `purpose: "gallery" | "service" | "package" | "dish" | "logo" | "team" | "vendor_document" | "vendor_portfolio" | "payment_proof" | "bill" | "review_photo" | "tracker_photo" | "design" | "ai_reference"`
- `contentHash`, `status: "pending" | "ready"`, `uploadedBy`
- Indexes: `{ businessId, ownerKind, ownerId, purpose }`; `{ businessId, contentHash }`

---

## 12. Relations at a glance

```text
businesses 1─┬─* users ─1:1─ customers ─┬─* events ─┬─* eventGuests / eventTasks / eventComments
             │            └─1:1─ vendors │          ├─* familyCollaborators ── users
             │                           │          └─0..1 bookings
             │                           ├─* savedMenus, savedDesigns, tastingRequests, reviews
             │                           └─* bookings ─┬─1 enquiries (frozen request)
             │                                         ├─* statusHistory
             │                                         ├─1 quotations ─* quotationRevisions
             │                                         ├─* bookingSnapshots (seq 1..n)
             │                                         ├─* changeRequests
             │                                         ├─* vendorAssignments ─* trackerUpdates
             │                                         │        └─ vendors ─* vendorPayments
             │                                         ├─* payments (incl. refunds)
             │                                         ├─* expenses (optional link)
             │                                         └─* commissions
             ├─* serviceCategories ─* services ─* servicePricingRules
             ├─* menuCategories ─* menuItems ── menuTemplates (slots reference items)
             ├─* cateringConfigVersions, discounts, serviceZones, packages, themes, eventTypes
             ├─* galleryItems, siteContent, calendarBlocks, notificationTemplates
             └─* partners ─* partnerLedger; partnerShareAgreements; profitDistributions
```

---

## 13. Size estimates (three years of use, generous)

| Collection | Avg doc | Docs | Data |
|---|---|---|---|
| quotationRevisions | 8 KB | 6,000 | 48 MB |
| bookingSnapshots | 10 KB | 2,500 | 25 MB |
| enquiries | 6 KB | 5,000 | 30 MB |
| bookings | 3 KB | 5,000 | 15 MB |
| events (drafts) | 5 KB | 8,000 | 40 MB |
| auditLogs | 0.4 KB | 150,000 (auth TTL 1 year) | 60 MB |
| notifications | 0.4 KB | 60,000 live (TTL 1 year) | 24 MB |
| statusHistory | 0.3 KB | 50,000 | 15 MB |
| payments + vendorPayments + expenses | 0.6 KB | 25,000 | 15 MB |
| eventGuests | 0.4 KB | 60,000 | 24 MB |
| galleryItems + mediaAssets | 1 KB | 12,000 | 12 MB |
| cateringConfigVersions | 25 KB | 150 | 4 MB |
| catalogue (services, rules, dishes, menus, packages) | 2 KB | 3,000 | 6 MB |
| everything else (TTL collections, settings, reviews, logs) | — | — | 20 MB |
| **Data total** | | | **≈ 340 MB** |
| Indexes (≈ 25% of data) | | | ≈ 85 MB |

About 425 MB at the end of a busy three years: inside 512 MB, with TTLs doing the work. Phase 10 adds an owner warning at 80% of the quota (reported by `dbStats`) and documents archiving old drafts and audit logs to a JSON backup.
