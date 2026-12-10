# Master DAG

## Objective

Ship a Hono service that can answer which Top 50 US universities have usable
dining menu sources, then progressively add live provider adapters without
breaking the public API contract.

```text
Top 50 school list
-> source evidence catalog
-> provider classification
-> coverage API
-> provider adapter interface
-> live provider POCs
-> normalized menu contract
-> cache/freshness layer
-> Postgres persistence
-> API verification
-> provider rollout gates
```

## Overall DAG

```mermaid
flowchart TD
  A["A. SSOT project entry"] --> B["B. Top 50 school catalog"]
  B --> C["C. Source evidence per school"]
  C --> D["D. Provider classification"]
  D --> E{"Top 50 viable?"}
  E -->|Yes| F["F. Freeze Top 50 MVP scope"]
  E -->|No| G{"Top 25 viable?"}
  G -->|Yes| H["H. Freeze Top 25 fallback"]
  G -->|No| I["I. Freeze Top 10 fallback"]
  F --> J["J. Public API contracts"]
  H --> J
  I --> J
  J --> K["K. Hono service scaffold"]
  K --> L["L. Coverage routes"]
  K --> M["M. Provider adapter boundary"]
  L --> N["N. API route tests"]
  M --> O["O. Provider POCs"]
  O --> P["P. Normalization tests"]
  P --> Q["Q. Cache + freshness"]
  Q --> R["R. Postgres persistence"]
  R --> S["S. Live adapter rollout"]
  N --> T["T. Final verification"]
  S --> T
```

## Critical Path

1. Register the project docs (now in this repo's `docs/`; moved from the
   ai-voice-docs SSOT on 2026-12-09).
2. Freeze contracts in [contracts.md](contracts.md).
3. Build Top 50 catalog with explicit support and integration status.
4. Scaffold Hono service with health, coverage, school lookup, and menu status
   routes.
5. Add provider adapter interface before writing provider-specific crawlers.
6. Prove Top 50 viability through catalog tests.
7. Add live adapters one provider family at a time.
8. Gate each adapter by normalization tests and a source freshness check.

## Cross-Module Gates

| Gate | Required evidence | Blocks |
| --- | --- | --- |
| G0 SSOT | Project entry, contracts, master DAG, module DAGs | implementation |
| G1 Coverage | Exactly 50 schools; every school has source URL and status | Top 50 claim |
| G2 Contract | Public API routes and status meanings documented | API launch |
| G3 Adapter boundary | Provider interface exists and menu endpoint is adapter-gated | live crawling |
| G4 No false live claim | `adapter_pending` returns structured 501 | external consumers |
| G5 Type/test | `npm test` and `npm run build` pass | handoff |
| G6 Runtime | Local Hono server responds on health and coverage endpoints | local launch |
| G7 Provider POC | One provider fetches, normalizes, and passes fixtures | adapter_ready |
| G8 Freshness | Cache TTL and `fetchedAt` are visible | near-real-time claim |
| G9 Persistence | Prisma migration, seed, DB health/readiness, DB read-through, stale fallback, scheduled crawl, and retention cleanup work | durable crawl history |

## Launch Phases

### Phase 0. Planning

- Register active project.
- Capture contracts and DAGs.
- Confirm Top 50 is viable before falling back to Top 25 or Top 10.

### Phase 1. Scaffold

- Create Hono TypeScript service.
- Add coverage catalog and summary.
- Add health, coverage, school lookup, and menu status routes.
- Add tests and local build.

### Phase 2. Provider POCs

- Implement Nutrislice first because many schools share it.
- Implement Bon Appetit, official API, official HTML, NetNutrition, FoodPro,
  MyDiningHub, and Sodexo adapters by coverage impact.
- Keep DineOnCampus in POC until a stable direct provider fetch path is proven;
  direct Node/curl/headless Chrome attempts currently hit Cloudflare 403 and
  third-party proxy reads are too intermittent for production adapter use.

### Phase 3. Menu Normalization

- Normalize meal periods, stations, item names, allergens, dietary tags, and
  nutrition when present.
- Add provider fixtures and regression tests.
- Add TTL cache and source freshness.

### Phase 3.5. Persistence

- Use Postgres through Prisma as the durable source for crawl runs, sources,
  locations, vendors, service windows, normalized menus, item facts, and future
  estimate runs.
- Keep `/health` process-only and expose `/health/db` plus `/health/ready` for
  database and seeded-catalog checks.
- Keep API response caching in memory; persist adapter-ready menu responses on
  cache misses only when `PERSIST_MENUS_TO_DB=true`.
- In production, set `READ_MENUS_FROM_DB=true` so fresh stored rows can satisfy
  menu requests before provider fetches, and keep
  `FALLBACK_TO_STALE_DB_ON_PROVIDER_ERROR=true` for same-date provider outage
  fallback.
- Run `npm run crawl:menus` from the scheduler and `npm run db:prune` for
  retention cleanup.
- Run `npm run crawl:food-trucks` from the scheduler to persist public
  food-truck service windows for adapter-ready schools.

### Phase 4. Handoff

- Keep the service behind internal routing until at least one provider family is
  `adapter_ready`.
- Promote permanent API facts to `engineering/` after production adoption.
- Archive this project after launch retrospective.

## Stop Conditions

- More than 25 Top 50 schools require login or prohibited scraping.
- Provider terms disallow the intended access path.
- A school source cannot expose source URL and freshness.
- The API would need to claim POS inventory-level real time.
- The service cannot distinguish confirmed source coverage from ready live
  adapters.
