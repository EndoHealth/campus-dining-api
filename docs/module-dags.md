# Module DAGs

## M1. School Coverage Catalog

### Goal

Maintain a ranked catalog of candidate schools and source viability.

### DAG

```mermaid
flowchart TD
  A["Top 50 ranking list"] --> B["School identity + aliases"]
  B --> C["Find public dining source"]
  C --> D["Classify provider kind"]
  D --> E["Assign support status"]
  E --> F["Assign integration status"]
  F --> G["Expose coverage API"]
  G --> H["Coverage tests"]
```

### Verification

- Exactly 50 unique schools.
- `confirmed + needs_poc + unsupported = totalSchools`.
- Every school has `sourceUrl`, `providerKind`, and `confidence`.

## M2. Provider Discovery

### Goal

Group schools by reusable provider family before writing crawlers.

### DAG

```mermaid
flowchart TD
  A["School source URL"] --> B{"Known vendor?"}
  B -->|Nutrislice| C["Nutrislice adapter candidate"]
  B -->|DineOnCampus| D["DineOnCampus adapter candidate"]
  B -->|Bon Appetit| E["Bon Appetit adapter candidate"]
  B -->|NetNutrition/FoodPro/Sodexo| F["Vendor-specific POC"]
  B -->|Official API| G["Official API adapter"]
  B -->|Official HTML| H["HTML parser POC"]
  C --> I["Fixture fetch"]
  D --> I
  E --> I
  F --> I
  G --> I
  H --> I
```

### Verification

- Adapter cannot move to `adapter_ready` without a fixture and a normalization
  test.
- Dynamic JS sites need a documented fetch path or stay `poc_required`.

## M3. Hono API

### Goal

Expose stable API routes before live crawling is complete.

### DAG

```mermaid
flowchart TD
  A["Contracts"] --> B["Hono app factory"]
  B --> C["Health route"]
  B --> D["Coverage route"]
  B --> E["School lookup route"]
  B --> F["Menu route"]
  B --> G["Demo page + snapshot route"]
  F --> I["Provider adapter boundary"]
  C --> H["Route tests"]
  D --> H
  E --> H
  F --> H
  G --> H
```

### Verification

- `/health` returns 200.
- `/` returns the Campus Dining Index demo HTML.
- `/schools/:schoolId` returns a school calendar page and date selection uses
  `/v1/schools/:schoolId/menus?date=YYYY-MM-DD`.
- `/v1/demo-summary` returns the public best-available presentation snapshot.
- Demo UI changes require desktop and mobile Chrome QA. Minimum checks: no
  document-level horizontal overflow at 1440px or 390px widths, rich/all filter
  state updates `aria-pressed`, and the all view includes 29 rich, 7 partial,
  and 3 pending rows.
- School calendar UI changes require desktop and mobile Chrome QA. Minimum
  checks: calendar date buttons are at least 40px hit targets, school selector
  navigates to the target school page, and selected-date fetch renders either
  normalized locations/periods/stations/items or a structured blocked/error
  state. Cafeteria tab changes must verify one tab per normalized location,
  `aria-selected` updates on tab click, and the visible menu body only shows the
  selected cafeteria.
- `/v1/coverage` returns summary and school list.
- `/v1/schools?query=` searches aliases.
- `/v1/schools/:id/menus` returns structured adapter state and never fabricates
  menu items.

## M4. Menu Normalization

### Goal

Convert provider-specific payloads into one menu contract.

### DAG

```mermaid
flowchart TD
  A["Provider payload"] --> B["Validate source shape"]
  B --> C["Map locations"]
  C --> D["Map meal periods"]
  D --> E["Map stations"]
  E --> F["Map items"]
  F --> G["Map allergens/dietary tags"]
  G --> H["Attach source metadata"]
  H --> I["Schema validation"]
```

### Verification

- Required item names are non-empty.
- Unknown nutrition/allergen fields are preserved only when safely typed.
- `sourceUrl`, `fetchedAt`, and provider kind are always present.

## M5. Cache + Freshness

### Goal

Support near-real-time menu access without overloading providers.

### DAG

```mermaid
flowchart TD
  A["Menu request"] --> B{"Fresh cache hit?"}
  B -->|Yes| C["Return cached normalized menu"]
  B -->|No| D["Fetch provider"]
  D --> E["Normalize"]
  E --> F["Write cache"]
  F --> G["Return with fetchedAt"]
  D -->|Error| H{"Stale cache available?"}
  H -->|Yes| I["Return stale with warning"]
  H -->|No| J["Return provider error"]
```

### Verification

- Default TTL is 30 minutes unless provider override exists.
- Provider-error TTL is 5 minutes.
- Identical concurrent menu requests are deduplicated through an in-flight
  promise cache.
- Response includes freshness fields.
- Response headers include `X-Campus-Cache` and `X-Campus-Cache-Age`.
- Provider errors do not erase the last known good cache.

## M6. Postgres Persistence

### Goal

Persist normalized source/menu data durably while keeping the public API fast.

### DAG

```mermaid
flowchart TD
  A["Prisma schema"] --> B["Postgres migration"]
  B --> C["Top 50 school/source seed"]
  C --> D["Optional menu persistence on cache MISS"]
  D --> E["Collection JSON import"]
  E --> F["DB health route"]
  F --> G["Build/test verification"]
```

### Verification

- Prisma schema validates and migration applies to `campus_dining_api`.
- `npm run db:seed` writes 50 schools and 50 primary data sources.
- `/health/db` returns 200 when Postgres is reachable and 503 when unavailable.
- `/health/ready` returns 200 only when Postgres is reachable and 50 schools are
  seeded.
- `PERSIST_MENUS_TO_DB=true` persists only adapter-ready menu payloads.
- `READ_MENUS_FROM_DB=true` serves fresh stored menus before provider fetches.
- Provider errors can serve same-date stored rows marked `database_stale` when
  `FALLBACK_TO_STALE_DB_ON_PROVIDER_ERROR=true`.
- `npm run crawl:menus` records crawl runs and persists adapter-ready provider
  payloads.
- `npm run crawl:food-trucks` records crawl runs and persists adapter-ready
  public food truck `ServiceWindow` rows for the configured date range.
- `npm run db:prune` supports retention cleanup and dry-run mode.
- Persisted model includes schools, data sources, crawl runs, raw snapshot
  metadata, locations, vendors, service windows, menus, periods, stations,
  items, nutrition facts, ingredient facts, allergen facts, and estimate runs.
- Large raw provider bodies are referenced by hash/path metadata rather than
  stored wholesale in Postgres.

## M7. Final Verification

### Goal

Prove the scaffold and DAG state are internally consistent.

### DAG

```mermaid
flowchart TD
  A["Docs complete"] --> B["Install dependencies"]
  B --> C["Run tests"]
  C --> D["Run build"]
  D --> E["Start local server"]
  E --> F["Check /health"]
  F --> G["Check /v1/coverage"]
  G --> H["Check menu adapter-gated response"]
```

### Verification

- `npm test` passes.
- `npm run build` passes.
- Local server responds to `/health`.
- Local server responds to `/health/db` when Postgres is reachable.
- Local server responds to `/health/ready` after `npm run db:seed`.
- Coverage summary reports Top 50, 50 confirmed, 0 POC-required, 0 unsupported.
- Live verification report confirms 47 adapter-ready schools and writes
  `data/probes/top50-live-fetch-2026-06-29.json`.
- Full live collection writes
  `data/collections/top50-live-menus-2026-06-30.json`.
- Best-available collection writes
  `data/collections/top50-best-available-menus-2026-06-30.json`.
- Public demo responds at `https://campus-dining.endohealth.ai/` through the
  Mac mini Cloudflare Tunnel and preserves the same security headers as local
  Hono responses.
- The 2026-06-30 full live collection contains 50 result objects, 47
  adapter-ready schools, 46 adapter-ready schools with menu rows, and 18,979
  normalized menu items.
- The 2026-06-30 best-available collection contains 50 result objects, 47
  adapter-ready schools, 47 adapter-ready schools with menu rows, 1 documented
  date fallback, and 19,524 normalized menu items.
- Non-ready provider evidence is documented before new adapter attempts, so
  future work does not rely on unstable third-party proxies or stale snapshots.
