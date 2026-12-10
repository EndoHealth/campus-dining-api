# Campus Dining API

Status: Hono service with official API, official HTML/JSON, Nutrislice, Bon
Appetit, FoodPro, MyDiningHub, Sodexo, NetNutrition, and student API live
adapters; remaining providers pending.
Created: 2026-06-29.
Owner: Ian.

## Objective

Create a Hono service that can catalog US university dining menu coverage and
serve normalized dining menus through provider-specific adapters. The initial
scope is the 2026 US News Top 50 national universities, with a fallback plan to
shrink to Top 25 or Top 10 only if coverage evidence cannot support Top 50.

## Required Read Order

1. [`AGENTS.md`](../AGENTS.md)
2. [`docs/00-agent-entry.md`](00-agent-entry.md)
3. [`docs/contracts.md`](contracts.md)
4. [`docs/master-dag.md`](master-dag.md)
5. [`docs/module-dags.md`](module-dags.md)

## Project Docs

- [contracts.md](contracts.md) - public API, coverage status, menu freshness,
  and provider states
- [master-dag.md](master-dag.md) - end-to-end dependency graph and launch gates
- [module-dags.md](module-dags.md) - module-level DAGs and verification owners

## Current Implementation Evidence

- Service repo: this repository (`EndoHealth/campus-dining-api`)
- GitHub repo: `https://github.com/EndoHealth/campus-dining-api`.
- Public demo: `https://campus-dining.endohealth.ai`.
- Mac mini deploy path: `/Users/ops/Projects/campus-dining-api`; runtime is
  `PORT=3410` behind Cloudflare Tunnel
  `9e704fac-76ce-4002-ade0-856745299a31`.
- Coverage catalog: `src/data/top50-schools.ts`
- API routes: `src/routes/`
- Provider boundary: `src/providers/`
- Tests: `tests/`
- Live adapters:
  - Princeton FoodPro HTML (`official_api`) for Princeton.
  - Harvard CS50 Dining API (`official_api`) for Harvard.
  - Brown Dining menu and nutrition APIs (`official_api`) for Brown.
  - Cornell Now dining API (`official_api`) for Cornell.
  - UCSB daily dining menu HTML (`official_api`) for UCSB.
  - Bon Appetit (`vendor_bonappetit`) for MIT, UPenn, and Emory.
  - Nutrislice (`vendor_nutrislice`) for Yale, Johns Hopkins, Vanderbilt, Notre
    Dame, Georgia Tech, NYU, Tufts, UW Madison, Ohio State, Rutgers, University
    of Georgia, and University of Rochester.
  - Official HTML/JSON (`official_html`) for Stanford, Caltech, Rice, UCLA,
    Dartmouth, Columbia, Northwestern, UC Berkeley, Georgetown, UNC Chapel Hill,
    USC, UC San Diego, UC Davis, Boston College, Boston University, UIUC, and
    Purdue.
  - FoodPro (`vendor_foodpro`) for UT Austin and Maryland.
  - MyDiningHub (`vendor_mydininghub`) for UVA and UC Irvine.
  - NetNutrition (`vendor_netnutrition`) for Duke and UW.
  - SodexoMyWay (`vendor_sodexo`) for WashU and Lehigh.
  - Student API (`student_api`) for Carnegie Mellon via CMUEats static menu
    PDFs and Michigan via MaizeMeals public Supabase menu events.
- Live verification report:
  `data/probes/top50-live-fetch-2026-06-29.json`.
- Full live collection:
  `data/collections/top50-live-menus-2026-06-30.json`.
- Best-available full collection:
  `data/collections/top50-best-available-menus-2026-06-30.json`.
- Demo site route: `GET /` renders the Campus Dining Index landing dashboard.
  `GET /v1/demo-summary` returns the static best-available public snapshot used
  by that dashboard.
- School calendar route: `GET /schools/:schoolId` renders a date-driven school
  menu UI and fetches normalized menus through
  `GET /v1/schools/:schoolId/menus?date=YYYY-MM-DD`; returned locations render
  as cafeteria tabs.
- Food truck route: `GET
  /v1/schools/:schoolId/service-windows?date=YYYY-MM-DD&type=food_truck` reads
  dated food truck `ServiceWindow` rows from Postgres. `npm run
  crawl:food-trucks` collects public food truck windows for adapter-ready
  schools and defaults to today plus the next seven days.
- Menu responses use a 30 minute in-memory cache keyed by school/date/meal/
  location, dedupe identical in-flight provider fetches, and expose
  `X-Campus-Cache`/`X-Campus-Cache-Age` headers.
- Latest exact-date live collection: 47 of 50 adapter-ready schools, 46
  adapter-ready schools with item rows, 18,979 normalized items, 17,292 items
  with nutrition, 17,339 with ingredients, 12,003 with allergens, and 13,623
  with dietary tags. Allergen coverage
  includes conservative item-level facts derived from source ingredient
  allergen keys when an item has no direct allergen facts; ingredient-derived
  keys use word-boundary matching to avoid substring false positives. Dietary
  coverage also includes conservative source-text tags from item names and exact
  program labels; ingredient statements and free-form descriptions are not used
  for dietary inference.
- Latest best-available collection: 47 of 50 adapter-ready schools, all 47 with
  item rows, 19,524 normalized items, 17,810 with nutrition, 17,339 with
  ingredients, 12,003 with allergens, and 14,165 with dietary tags. This mode
  preserves the requested date in `query.date` and records `dateFallback` when
  it uses a nearby non-empty date.
- Columbia follow-up: the official Columbia Dining page exposes structured
  `menu_data`, `dining_nodes`, and `dining_terms` globals after a real browser
  session passes Cloudflare. The 2026-06-30 collection returns 40 John Jay
  Dining Hall items across Breakfast, Lunch, and Dinner; 20 items include
  allergen labels and 39 include dietary tags. No nutrition or ingredients are
  inferred.
- Carnegie Mellon follow-up: CMUEats v2 is adapter-ready for text-extractable
  static menu PDFs attached to date-overlapping location hours. The 2026-06-30
  collection returns 68 priced items at THE EXCHANGE; no nutrition,
  ingredients, or allergens are inferred.
- Northwestern follow-up: the official residential DineOnCampus path remains
  Cloudflare-blocked from this environment, but Northwestern also exposes a
  public Flik/Compass Global Hub menu page with an embedded weekly PDF:
  `https://flikcafes.compass-usa.com/northwestern/Pages/Menu.aspx?lid=a1`.
  The 2026-06-30 collection returns 30 item-name rows across Comfort,
  Vegetarian Option, Soup, Deli, Grill, and Pizza stations. The PDF source does
  not publish nutrition, ingredients, or allergens, and its text extraction does
  not reliably expose per-day column assignment.
- Food truck follow-up: service-window adapters are implemented for MIT,
  Stanford, Rice, UCLA, UT Austin, UC Davis, Boston University, Rutgers, and
  Northeastern. The 2026-06-30 through 2026-07-07 local crawl persisted 61 dated
  service windows from public sources. Sources generally expose vendor, date,
  time, location, and status only; item menus and nutrition are not inferred.

## Current Non-Ready Findings

- DineOnCampus schools: UChicago, Florida, and Northeastern are still
  `adapter_pending`. The reusable API shape is known from public projects such
  as NUFood and D-I-S-H (`apiv4.dineoncampus.com/locations/{id}/periods` and
  `/menu?date=...&period=...`), but direct `dineoncampus.com`,
  `api.dineoncampus.com`, and `apiv4.dineoncampus.com` fetches return
  Cloudflare 403 from Node, curl, and local headless Chrome in this environment.
  Do not ship a third-party proxy adapter; allorigins/Jina reads were
  intermittent and returned mixed 500/522/challenge responses. Menu API calls
  for these schools return structured `adapter_pending` responses with
  `error: "cloudflare_403_direct_fetch"`.
- 2026-06-30 DineOnCampus follow-up: exact `api.dineoncampus.com/v1` paths from
  GatorMacros for Florida and NUDining iOS for Northeastern still return 403
  from the Hono runtime. Jina mirrors return Cloudflare challenge text;
  allorigins timed out on exact menu endpoints; `corsproxy.io` rejects
  server-side use. GatorMacros and NUDining prove item/nutrition richness but
  not a production-safe server fetch path.
- Northwestern-specific NUFood evidence: `https://api.nufood.me/api/generalData`
  is unauthenticated and includes item names plus calories/protein/carbs/fat,
  but the current public snapshot is stale for 2026-06-29. On 2026-06-30 the
  read-only payload had `weeklyItems` keys for 2026-05-19 through 2026-05-21
  while item `Date` values were 2026-04-22 through 2026-04-24. Its scrape
  endpoints mutate the NUFood database, so they are not acceptable adapter
  dependencies.
- Northwestern NU Chew follow-up: `https://nuchew.org/` exposes a public
  Supabase client for `dining_locations` and `crowd_reports_public`, not menu
  items, nutrition, ingredients, or allergens. It is not a replacement menu
  source.
- Northeastern `nudining.com` follow-up: the readable public bundle still points
  menu calls at `https://api.dineoncampus.com/v1/location/menu`; `nudining.com`
  itself serves SPA fallback HTML for `/v1/...` paths rather than proxying JSON.
- Michigan evidence: official MDining pages are still Cloudflare-blocked from
  this environment, but MaizeMeals public Supabase exposes dated `menu_events`
  joined to `items` and `dining_halls`. The exact 2026-06-30 collection has no
  Michigan rows; the best-available collection records a fallback from
  2026-06-30 to 2026-05-19 and returns 545 Michigan items, 525 with nutrition
  and 542 with dietary tags. 2026-09-02 also returns 454 items, 450 with
  nutrition and dietary tags.
- UCSB nutrition follow-up: the official UCSB nutrition page points to Food
  Facts Tool at `https://nutrition.info.dining.ucsb.edu/NetNutrition/1` for
  ingredients, nutrition, and allergens, but the host currently times out on
  ports 80 and 443 from this runtime. The live adapter remains on the official
  daily menu HTML until that first-party source is reachable.
- Nutrislice follow-up: source tags such as `no-gluten`,
  `gluten-friendly`, `avoiding-gluten-program`, `top-9-free`, `meatless`,
  `low-carbon-footprint`, `climate-friendly`, `jain`, and `9-in-mind` are
  normalized conservatively. Gluten-friendly/no-gluten tags produce
  `made_without` gluten facts rather than `contains`.
- Bon Appetit follow-up: `Made without Gluten-Containing Ingredients` now
  normalizes to `made_without` gluten allergen facts instead of contradictory
  `contains` facts.
## Product Boundary

Included:

- Public coverage discovery for Top 50 schools.
- Source URL, provider type, support confidence, and adapter state in responses.
- Hono API surface for schools, coverage, and future menu fetches.
- Provider-gated menu endpoint that does not claim live menu support before an
  adapter is implemented and tested.
- Live normalized menu fetching for adapter-ready schools.

Excluded for the scaffold:

- Login-gated dining data.
- POS inventory or stock-level real-time data.

## Locked Planning Decisions

1. "Real time" means near-real-time public menu polling with freshness metadata,
   not POS inventory-level real time.
2. Every school response must expose source URL, provider kind, confidence, and
   support status.
3. A `confirmed` school means a public menu source exists; it does not imply a
   live adapter is already production-ready.
4. Provider adapters must normalize into the same menu contract before a school
   can move from `adapter_pending` to `adapter_ready`.
5. If a source requires login, secrets, or prohibited scraping, the school stays
   unsupported or manual-review only.
