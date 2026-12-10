# Contracts

## Coverage Status

```ts
type SupportStatus = 'confirmed' | 'needs_poc' | 'unsupported';

type IntegrationStatus =
  | 'cataloged'
  | 'adapter_pending'
  | 'adapter_ready'
  | 'poc_required';
```

Meanings:

- `confirmed`: a public dining menu source exists.
- `needs_poc`: a plausible public source exists, but the fetch/parse path still
  needs proof.
- `unsupported`: no usable public source is available, or the source is blocked
  by login, terms, robots, or reliability constraints.
- `adapter_pending`: source is known but stable live normalized fetching is not
  shipped for the current runtime.
- `adapter_ready`: provider fetch, normalization, and tests are complete.
- `poc_required`: source discovery is incomplete or dynamic extraction must be
  proven.

## Provider Kinds

```ts
type ProviderKind =
  | 'official_api'
  | 'official_html'
  | 'vendor_bonappetit'
  | 'vendor_campusdish'
  | 'vendor_dineoncampus'
  | 'vendor_foodpro'
  | 'vendor_mydininghub'
  | 'vendor_netnutrition'
  | 'vendor_nutrislice'
  | 'vendor_sodexo'
  | 'student_api';
```

## Public API

```http
GET /health
GET /health/db
GET /health/ready
GET /
GET /schools/:schoolId
GET /v1/demo-summary
GET /v1/coverage
GET /v1/coverage?status=confirmed&provider=vendor_nutrislice
GET /v1/schools?query=stanford&status=confirmed&provider=official_html
GET /v1/schools/:schoolId
GET /v1/schools/:schoolId/locations
GET /v1/schools/:schoolId/service-windows?date=YYYY-MM-DD&type=food_truck
GET /v1/schools/:schoolId/menus?date=YYYY-MM-DD&meal=lunch&locationId=...
```

`GET /` returns the public Campus Dining Index demo page. `GET
/schools/:schoolId` returns a school-level calendar UI that uses `GET
/v1/schools/:schoolId/locations` first when the provider supports a lightweight
cafeteria list, then requests `GET
/v1/schools/:schoolId/menus?date=YYYY-MM-DD&locationId=...` for the selected
cafeteria tab. If a lightweight list is not available, the page falls back to
the full date menu response and renders tabs from normalized `locations`. The
same school page supports `?view=food-trucks`, which renders dated
`service-windows` schedule data instead of cafeteria station menus. `GET
/v1/demo-summary` returns the static best-available snapshot used by the demo
page. It is a public presentation snapshot, not a replacement for the live menu
routes:

```ts
type DemoSummary = {
  generatedAt: string;
  mode: 'best_available';
  stats: {
    schools: number;
    readySchools: number;
    cafeterias: number;
    menuItems: number;
    nutritionItems: number;
    ingredientItems: number;
    allergenItems: number;
    dietaryItems: number;
  };
  richSchools: Array<{
    schoolId: string;
    name: string;
    cafeterias: number;
    items: number;
    nutrition: number;
    ingredients: number;
    allergens: number;
    dietary: number;
    locations: string;
  }>;
  partialSchools: Array<{
    schoolId: string;
    name: string;
    cafeterias: number;
    note: string;
  }>;
  pendingSchools: Array<{
    schoolId: string;
    name: string;
  }>;
};
```

Menu route performance contract:

- Location route responses are public and cacheable for 30 minutes when
  adapter-ready. Provider errors are cacheable for 5 minutes.
- Cache key: `schoolId`, provider kind, `date`, `meal`, and `locationId`.
- Adapter-ready, adapter-pending, and POC-required menu responses use a 30
  minute in-memory cache.
- Provider-error responses use a 5 minute in-memory cache.
- Concurrent identical misses are deduplicated so only one upstream provider
  fetch runs at a time.
- Responses include `X-Campus-Cache: HIT | MISS | INFLIGHT` and
  `X-Campus-Cache-Age` headers.
- DB-backed menu responses include `X-Campus-Store: database` or
  `X-Campus-Store: database_stale`.
- `Cache-Control` is public because the data is public dining menu data, not
  account-specific or login-gated.

Persistence contract:

- Persistent storage uses Postgres through Prisma. Local development and Mac
  mini deploys should use a project-specific database named
  `campus_dining_api`.
- `/health` is process-only and must not require DB availability.
- `/health/db` checks Prisma/Postgres connectivity and returns 503 with
  `error: "database_unavailable"` when the database cannot be reached.
- `/health/ready` checks Prisma/Postgres connectivity plus the seeded Top 50
  school catalog and returns 503 with `error: "school_catalog_not_seeded"` when
  fewer than 50 schools are present.
- In-memory menu cache remains the first API response accelerator. Postgres is
  the durable store for crawl runs, source metadata, normalized menus, item
  facts, service windows, food truck vendors, and future estimate runs.
- `PERSIST_MENUS_TO_DB=true` persists adapter-ready menu responses on cache
  misses. The default is false for local tests and provider development.
- `READ_MENUS_FROM_DB=true` allows fresh Postgres rows to satisfy menu requests
  before provider fetches. Freshness defaults to `MENU_DB_FRESH_MAX_MINUTES=30`.
- `FALLBACK_TO_STALE_DB_ON_PROVIDER_ERROR=true` allows provider errors to return
  same-date stored rows, marked stale, when they are within
  `MENU_DB_STALE_MAX_MINUTES` (default seven days).
- `npm run crawl:menus` is the scheduled ingestion job. It records crawl runs,
  persists adapter-ready menu payloads, and should be run at low concurrency
  (`CRAWL_CONCURRENCY=2` by default) to avoid overloading public providers.
- `npm run crawl:food-trucks` is the scheduled food truck ingestion job. It
  records crawl runs, persists dated `ServiceWindow` rows for adapter-ready
  public food truck sources, and defaults to today plus the next seven days via
  `FOOD_TRUCK_DAYS_AHEAD=7`.
- `npm run db:prune` enforces menu and crawl-run retention. New environments
  should run it once with `PRUNE_DRY_RUN=true`.
- Raw provider bodies should be stored as snapshot hash/path metadata unless a
  small structured payload is needed for debug provenance.
- Food trucks are exposed as `service-windows`, not as cafeteria menu periods.
  A valid food truck row may have only date, time, vendor, location, and source
  URL. Item-level menus and nutrition are optional and source-dependent.

`GET /v1/coverage` summary includes both source-support counts and adapter
integration counts. `adapterReadySchools` is the number of schools whose
provider can currently return normalized live menu data.

Current implementation snapshot for 2026-06-30:

- Top 50 cataloged schools.
- 50 confirmed public sources, 0 POC-required sources, 0 unsupported schools.
- 47 adapter-ready schools: Princeton, MIT, Harvard, Stanford, Yale,
  Northwestern, Duke, Johns Hopkins, UPenn, Caltech, Cornell, Brown, Dartmouth,
  Columbia, UC Berkeley, Rice, UCLA, Vanderbilt, Carnegie Mellon, Michigan,
  Notre Dame, WashU, Emory, Georgetown, UNC Chapel Hill, UVA, USC, UC San Diego,
  UT Austin, Georgia Tech, NYU, UC Davis, UC Irvine, Boston College, Tufts, UIUC,
  UW Madison, UCSB, Ohio State, Boston University, Rutgers, Maryland, University
  of Washington, Lehigh, Purdue, University of Georgia, and University of
  Rochester.
- Latest exact-date live collection collected 18,979 normalized menu items,
  including 17,292 with nutrition, 17,339 with ingredients, 12,003 with
  allergens, and 13,623 with dietary tags. Michigan is adapter-ready but has no
  rows for this date in the current MaizeMeals source snapshot.
- Latest best-available collection collected 19,524 normalized menu items,
  including 17,810 with nutrition, 17,339 with ingredients, 12,003 with
  allergens, and 14,165 with dietary tags. It uses `dateFallback` metadata for
  Michigan only: requested `2026-06-30`, used `2026-05-19`, offset `-42` days.
- Columbia's adapter uses a real browser session to extract the official
  Columbia Dining page's structured `menu_data`; it normalizes item names,
  periods, stations, dietary tags, and allergen labels, but not nutrition or
  ingredients because the source does not publish them.
- Carnegie Mellon's adapter uses CMUEats static menu PDFs plus dated operating
  hours. It normalizes item names and prices only.
- Northwestern's adapter uses the public Flik/Compass Northwestern Global Hub
  weekly PDF menu. It normalizes item names and stations only; nutrition,
  ingredients, and allergens are not present in that source, and the PDF text
  extraction does not reliably expose per-day column assignment.
- Food truck service-window adapters are implemented for nine Top 50 schools:
  MIT, Stanford, Rice, UCLA, UT Austin, UC Davis, Boston University, Rutgers,
  and Northeastern. A 2026-06-30 through 2026-07-07 local crawl persisted 61
  dated food truck service windows. Public sources include official school
  pages where available plus Boston.gov's official ArcGIS food truck schedule
  for BU/Northeastern campus-named stops. These rows generally provide vendor,
  date, time, location, status, source URL, and confidence only; item-level
  menus and nutrition are not inferred.

Current non-ready source constraints:

- `vendor_dineoncampus`: public API paths are known, but direct provider fetches
  currently hit Cloudflare 403 from this environment. Third-party proxy results
  are too intermittent for `adapter_ready`. Remaining pending Top 50 schools are
  UChicago, Florida, and Northeastern. Verified public project evidence:
  NUFood and D-I-S-H expose `apiv4` period/menu paths; GatorMacros exposes UF
  location and period ids for `api.dineoncampus.com/v1`; NUDining iOS exposes
  Northeastern site/location ids for `api.dineoncampus.com/v1/location/menu`.
  These prove source shape, not a stable server-side fetch path. Menu calls for
  these schools return 501 with `error: "cloudflare_403_direct_fetch"`.

## School Coverage Object

```ts
type SchoolCoverage = {
  id: string;
  rank: number;
  name: string;
  aliases: string[];
  city: string;
  state: string;
  providerKind: ProviderKind;
  supportStatus: SupportStatus;
  integrationStatus: IntegrationStatus;
  confidence: 'high' | 'medium' | 'low';
  sourceUrl: string;
  notes: string;
};
```

## Normalized Menu Target

Provider adapters should return the richest normalized object they can build
without inventing fields. The rule is:

1. Preserve source text when parsing is uncertain.
2. Normalize common fields into typed arrays.
3. Leave unavailable provider fields empty, not guessed.
4. Keep `sourceUrl`, `fetchedAt`, and item-level source metadata visible.

```ts
type NutritionUnit =
  | 'kcal'
  | 'g'
  | 'mg'
  | 'mcg'
  | 'iu'
  | 'percent_daily_value'
  | 'count'
  | 'other';

type NutritionKey =
  | 'calories'
  | 'serving_size'
  | 'servings_per_container'
  | 'total_fat'
  | 'saturated_fat'
  | 'trans_fat'
  | 'cholesterol'
  | 'sodium'
  | 'total_carbohydrate'
  | 'dietary_fiber'
  | 'total_sugars'
  | 'added_sugars'
  | 'protein'
  | 'vitamin_d'
  | 'calcium'
  | 'iron'
  | 'potassium'
  | 'caffeine'
  | 'other';

type NutritionFact = {
  key: NutritionKey;
  label: string;
  amount?: number;
  unit?: NutritionUnit;
  dailyValuePercent?: number;
  sourceText?: string;
};

type AllergenKey =
  | 'milk'
  | 'egg'
  | 'fish'
  | 'crustacean_shellfish'
  | 'tree_nut'
  | 'peanut'
  | 'wheat'
  | 'soy'
  | 'sesame'
  | 'gluten'
  | 'other';

type AllergenFact = {
  key: AllergenKey;
  label: string;
  status: 'contains' | 'may_contain' | 'made_without' | 'unknown';
  sourceText?: string;
};

type DietaryTag =
  | 'vegan'
  | 'vegetarian'
  | 'halal'
  | 'kosher'
  | 'gluten_free'
  | 'made_without_gluten'
  | 'dairy_free'
  | 'nut_free'
  | 'low_sodium'
  | 'low_carbon'
  | 'locally_sourced'
  | 'organic'
  | 'plant_forward'
  | 'spicy'
  | 'other';

type IngredientFact = {
  name: string;
  normalizedName?: string;
  containsAllergenKeys?: AllergenKey[];
  sourceText?: string;
};

type LocationType =
  | 'dining_hall'
  | 'cafe'
  | 'market'
  | 'retail'
  | 'food_truck'
  | 'popup'
  | 'unknown';

type FactSourceKind =
  | 'official'
  | 'provider_derived'
  | 'source_text'
  | 'llm_estimated'
  | 'unavailable';

type NormalizedMenuItem = {
  id: string;
  sourceItemId?: string;
  name: string;
  normalizedName?: string;
  description?: string;
  category?: string;
  cuisine?: string;
  stationId?: string;
  stationName?: string;
  servingSizeText?: string;
  portionText?: string;
  price?: {
    amount?: number;
    currency?: 'USD';
    displayText?: string;
  };
  availability: {
    status: 'available' | 'planned' | 'sold_out' | 'unavailable' | 'unknown';
    startTime?: string;
    endTime?: string;
    sourceText?: string;
  };
  dietaryTags: DietaryTag[];
  allergens: AllergenFact[];
  ingredients: IngredientFact[];
  ingredientStatement?: string;
  nutrition: NutritionFact[];
  nutritionSource?: FactSourceKind;
  ingredientSource?: FactSourceKind;
  allergenSource?: FactSourceKind;
  isEstimated?: boolean;
  estimateLabel?: string;
  disclaimer?: string;
  imageUrl?: string;
  itemUrl?: string;
  sourceUrl: string;
  sourceUpdatedAt?: string;
  raw?: unknown;
};

type NormalizedMenu = {
  schoolId: string;
  providerKind: ProviderKind;
  sourceUrl: string;
  fetchedAt: string;
  sourceUpdatedAt?: string;
  freshnessMinutes?: number;
  locations: Array<{
    id: string;
    name: string;
    type?: LocationType;
    sourceLocationId?: string;
    address?: string;
    timezone?: string;
    date: string;
    periods: Array<{
      id: string;
      name: string;
      sourcePeriodId?: string;
      startTime?: string;
      endTime?: string;
      stations: Array<{
        id: string;
        name: string;
        sourceStationId?: string;
        items: NormalizedMenuItem[];
      }>;
    }>;
  }>;
};

type NormalizedServiceWindow = {
  id: string;
  schoolId: string;
  date: string;
  meal?: string;
  startTime?: string;
  endTime?: string;
  status: 'available' | 'planned' | 'sold_out' | 'unavailable' | 'unknown';
  location: {
    id: string;
    name: string;
    type: LocationType;
    address?: string;
  };
  vendor?: {
    id: string;
    name: string;
    websiteUrl?: string;
  };
  menuCount: number;
  itemCount: number;
  sourceUrl: string;
  sourceUpdatedAt?: string;
  confidence: 'high' | 'medium' | 'low';
  isEstimated: boolean;
};
```

Collection files may include exact-date and best-available modes:

```ts
type CollectionMode = 'live' | 'best_available';

type CollectionResultDateFallback = {
  requestedDate: string;
  usedDate: string;
  offsetDays: number;
  reason: string;
};
```

`best_available` mode is a collection-only convenience for maximizing usable
rows during research. Public menu APIs still honor the requested date and do
not silently substitute another date.

## Field Priority

Adapters should attempt to extract these fields, in this order:

1. Source provenance: `providerKind`, `sourceUrl`, `fetchedAt`,
   `sourceUpdatedAt`, provider ids, and `raw` fixture-safe payloads.
2. Dining structure: campus/location, meal date, meal period, station, item.
3. Item identity: item name, normalized name, description, category, cuisine,
   item URL, image URL.
4. Availability: planned/available/sold-out/unavailable plus serving window.
5. Dietary tags: vegan, vegetarian, halal, kosher, gluten-free/made-without
   gluten, dairy-free, nut-free, low-sodium, low-carbon, locally sourced,
   organic, plant-forward, spicy.
6. Allergens: US major allergens plus gluten and provider-specific `other`,
   with `contains`, `may_contain`, `made_without`, or `unknown`.
7. Ingredients: ingredient statement and parsed ingredient list when exposed.
8. Nutrition: calories, serving size, fat, saturated fat, trans fat,
   cholesterol, sodium, carbohydrates, fiber, sugars, added sugars, protein,
   vitamin D, calcium, iron, potassium, caffeine, and provider-specific `other`.
9. Price/meal swipe information when public and item-specific.
10. LLM-estimated nutrition only when official or provider-derived nutrition is
    unavailable and the estimate is explicitly labeled as estimated.

Important constraints:

- Do not infer ingredients from item names.
- If source ingredients expose machine-readable allergen keys, adapters may
  conservatively derive item-level `contains` allergen facts for items that lack
  direct allergen facts. Ingredient-derived keys must use word-boundary matching
  or equivalent parsing so substrings such as `eggplant` are not treated as
  major allergens.
- Do not convert allergen "made without" into "safe"; keep the provider's exact
  status.
- Do not claim an item is available unless the source provides availability or
  the menu page represents the current/planned serving window.
- If a provider exposes only a human-readable nutrition label, keep
  `sourceText` even when numeric parsing fails.
- Food trucks, popups, cafes, and retail venues should be modeled as
  `locations` with `type`, not as separate API surfaces. A food truck schedule
  without menu items is still valid service-window data.
- Gemini Flash Lite or any other LLM-derived nutrition must use
  `nutritionSource: "llm_estimated"`, `isEstimated: true`, an estimate label,
  and a disclaimer. LLM-derived allergens and ingredients must not be presented
  as verified safety facts; expose them as possible or needs-verification
  metadata until reviewed.

## Freshness Rules

- Default polling TTL: 30 minutes.
- Provider-specific TTL may range from 15 to 60 minutes.
- Responses must include `fetchedAt` and source URL.
- API copy must not imply live inventory, stock, wait time, or POS truth.

## Error States

Menu fetches can return:

```ts
type MenuFetchState =
  | 'adapter_pending'
  | 'poc_required'
  | 'unsupported'
  | 'provider_error';
```

HTTP guidance:

- `400`: invalid query.
- `404`: unknown school.
- `501`: known source but adapter is not ready or POC is required.
- `502`: provider error after adapter is ready.
