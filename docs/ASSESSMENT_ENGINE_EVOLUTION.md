# Keep Track — Assessment Engine Evolution Plan

**Document Version:** 1.0
**Status:** Approved (founder, 2026-12-25)
**Scope:** How performance measurement grows beyond the PageSpeed Insights API: measuring from the MENA region, and handling growth past the API's limits.
**Related:** ARCHITECTURE.md (section 5), SECURITY.md (section 3), decisions/0006-pagespeed-api-first.md, DEVELOPMENT_ROADMAP.md

---

# 1. Purpose

The first release measures performance through the Google PageSpeed Insights (PSI) API ([decision 0006](decisions/0006-pagespeed-api-first.md)). That is the right start, but it has two known limits:

1. **Location.** PSI lab tests run in Google data centers in North America, Europe or Asia, not in the Middle East. For a website hosted in Riyadh and visited by users in the Gulf, a test from the Netherlands or Oregon measures a journey that real customers never take.
2. **Volume.** The API has a daily and per-minute quota.

This document defines **when** each limit becomes a real problem, **how we will know**, and **what we build at each stage**, so the decision is made from data and not by guessing.

# 2. Starting Point (first release)

| Item | Value | Notes |
|---|---|---|
| Measurement source | PSI API v5 (Lighthouse lab data, plus Chrome UX Report field data when Google has it) | |
| Default quota | 25,000 requests per day; about 4 requests per second (400 per 100 seconds) | Per Google Cloud project. Google allows requesting a higher quota. Verify current values in the Cloud Console before launch. |
| Requests per assessment | 2 (mobile + desktop) | |
| Test location | A Google data center in North America, Europe or Asia | The Lighthouse report's environment section shows which one. |
| Network profile | Simulated slow 4G for mobile | Fixed by Google |

## 2.1 What the quota really means for us

| Scenario | PSI requests per day | Share of default quota |
|---|---:|---:|
| 100 public assessments per day | 200 | 0.8% |
| 1,000 public assessments per day | 2,000 | 8% |
| 300 maintenance customers, 10 pages each, measured daily | 6,000 | 24% |
| 50 agencies × 200 client sites × 5 pages, measured weekly | ≈ 14,300 (average) | 57% |
| 1,000 public + monitoring + agencies together | ≈ 22,300 | 89% |

**Conclusion:** the quota will not limit the first release or Phase 3. It becomes a real constraint only with periodic monitoring at scale and agency SaaS (Phase 4). **Regional measurement is likely to be needed earlier than more quota**, because it affects the quality and credibility of reports, not only their volume.

# 3. Signals to Track from Day One

Decisions in this document depend on these numbers. They are collected from the first release (milestone M4) and shown on the admin dashboard.

| Signal | How it is measured | Feeds |
|---|---|---|
| PSI daily usage | Requests counted per day in Redis, compared to the quota | Quota trigger |
| PSI throttling errors | Share of PSI calls returning 429 or quota errors | Quota trigger |
| PSI failures and latency | Errors, timeouts, p95 response time | Reliability |
| Hosting region of assessed sites | IP geolocation of the website's server (country) | Regional trigger |
| Lab vs field gap | Difference between PSI lab LCP and CrUX field LCP, when field data exists | Regional trigger |
| Field data coverage | Share of assessments where CrUX data exists | Level 1 value |
| Requests from sales and customers | Tagged in the CRM when a lead or customer asks for local measurement or disputes a result | Regional trigger |

# 4. Triggers

Each trigger is a condition, not a date. When one is met, the next level in section 5 is planned and estimated.

## 4.1 Regional measurement trigger

Move to **Level 2** when **any** of these is true:

- At least 40% of assessed websites over the last 60 days are hosted in MENA **and** their median lab TTFB is clearly worse than what we measure from the region (verified with a manual spot check of 20 sites).
- Three or more qualified leads or customers in one quarter question results because of the test location.
- Keep Track starts selling the paid detailed assessment or maintenance monitoring with a promise of regional measurement.
- Phase 6 (benchmarking by country) is approved.

## 4.2 Quota trigger

Act when **any** of these is true:

- PSI usage exceeds 60% of the daily quota on 5 days in a 30-day period.
- More than 1% of PSI calls are throttled in a week.
- A planned feature (monitoring, agency plans) would push forecast usage above 70% of quota.

First response: Level 0 measures and an official quota increase request. Build Level 3 only if the increase is refused or not enough.

# 5. Levels of Evolution

```
Level 0  Use PSI efficiently            (first release)
Level 1  Add real-user data by country  (low cost, after launch)
Level 2  Own measurement nodes in MENA  (regional trigger)
Level 3  Smart routing between sources  (quota trigger or Phase 4)
Level 4  Benchmark network              (Phase 6)
```

## Level 0 — Use PSI Efficiently (first release)

Goal: never waste quota and fail gracefully.

- **Reuse:** a public assessment of the same URL within 24 hours reuses the stored result (already required by SECURITY.md).
- **Budgets per use:** separate daily budgets for public assessments, staff assessments and monitoring, so one cannot use the whole quota.
- **Rate limiter:** a shared token bucket in Redis keeps all workers below the per-second limit.
- **Alerts:** at 50%, 80% and 95% of the daily quota.
- **Graceful degradation:** when the budget is exhausted, public requests are queued for the next window with a clear message, staff requests keep priority, and a category that cannot be measured is marked `unavailable`, never estimated.
- **Official increase:** request a higher quota in the Google Cloud Console when forecasts exceed 50%.

Not allowed: creating several Google Cloud projects or keys to multiply the quota. It may break Google's API terms and could lead to the key being blocked.

## Level 1 — Real-User Data by Country (after launch)

Goal: show how real visitors in the target country experience the site, at almost no infrastructure cost.

- The Chrome UX Report (CrUX) is Google's public dataset of real Chrome user experience. Its BigQuery dataset includes **separate tables per country**, published monthly.
- For each assessed origin, the assessment service looks up the latest month for the visitor's selected country (for example Saudi Arabia, UAE, Jordan) and adds a "Real users in [country]" section: LCP, INP, CLS and TTFB at the 75th percentile.
- Results are cached per origin per month, so BigQuery usage stays within a small budget.

Limits to state in the report:
- Only websites with enough Chrome traffic appear in CrUX; many small business sites will not.
- Data is monthly and covers the previous month.
- Field data cannot be produced on demand.

This level does **not** replace lab measurement. It adds evidence when it exists.

## Level 2 — Own Measurement Nodes in MENA (regional trigger)

Goal: run Lighthouse from inside the region, under our control, with repeatable settings.

### 2.1 What a measurement node is

A small, isolated worker that runs headless Chrome and Lighthouse in a specific cloud region. Nodes **pull** jobs from a central queue; they accept no incoming connections.

```
        Assessment service (central)
                 │  job: {url, device, location: "me-gulf", runs: 3}
                 ▼
         Regional job queue ──────────────┐
           │                              │
           ▼                              ▼
   Node: Gulf (Bahrain/UAE)      Node: other region (later)
   ┌──────────────────────┐
   │ ephemeral container   │
   │ Chrome + Lighthouse   │──► egress filter ──► Internet (public sites only)
   │ no secrets, no DB     │
   └─────────┬────────────┘
             │ signed result + raw report to object storage
             ▼
        Assessment service → web app (existing callback)
```

### 2.2 Candidate locations

Cloud regions close to the target markets (verify availability and terms when this level starts):

| Provider | Region | Notes |
|---|---|---|
| AWS | Middle East (Bahrain), `me-south-1` | Operating since 2019 |
| AWS | Middle East (UAE), `me-central-1` | Operating since 2022 |
| AWS | Saudi Arabia | Announced for 2026; confirm general availability |
| Google Cloud | Dammam, `me-central2` | Restricted: available to Saudi-based customers through Google's local reseller CNTXT |
| Microsoft Azure | UAE and Qatar regions | Alternative provider |

Start with **one Gulf location** (Bahrain or UAE). It is close to Saudi Arabia, the UAE, Qatar and Kuwait. Add a Levant location (for Jordan and Palestine) only if data shows it matters.

Use at least two providers or two regions once nodes become a dependency for paid work, so one regional outage does not stop assessments.

### 2.3 Measurement method

- Fixed Lighthouse version, fixed Chrome version, fixed device and network profile, recorded with every result.
- **3 runs per URL per device, median reported**, because single lab runs vary.
- Same throttling profile as PSI at first, so results are comparable; a "regional real network" profile can be added later.
- Calibration before launch: 50 websites measured by PSI and by the node; differences documented in this file.

### 2.4 Security requirements (mandatory)

A browser makes its own network requests (images, scripts, redirects), so the Python URL guard alone cannot protect it. Therefore:

- **Network-level egress filter** on every node: blocks private, loopback, link-local, metadata and other internal ranges (same list as SECURITY.md section 3.2), including IPv6.
- Cloud metadata service unreachable from the container.
- **One container per job**, destroyed afterwards; read-only file system; non-root; CPU, memory and time limits.
- Nodes hold no database credentials and no API keys except a job-scoped token to fetch one job and upload one result.
- Results are signed and validated like the existing callback.
- The SSRF test suite runs against a deployed node before it receives real jobs.

### 2.5 Data model changes

Add a `MeasurementRun` entity (Prisma, web app):

| Field | Notes |
|---|---|
| assessmentId | |
| source | `PSI`, `REGIONAL_LIGHTHOUSE`, `CRUX` |
| location | for example `google-auto`, `aws-me-south-1`, `crux-country-SA` |
| device | `MOBILE`, `DESKTOP` |
| runs | number of runs; median used |
| toolVersions | Lighthouse and Chrome versions |
| networkProfile | throttling settings |
| metrics | LCP, INP/TBT, CLS, TTFB, FCP |
| artifactKey | raw report in object storage |
| measuredAt | |

- Category scores record which measurement run they came from.
- Reports show **"Measured from: [location] · [device] · [date]"**.
- Scores from different sources or locations are **never compared as if they were the same**. Changing the default source is a new `scoringVersion`.

## Level 3 — Smart Routing Between Sources (quota trigger or Phase 4)

Goal: use each source where it fits best, so PSI quota stops being a bottleneck.

| Request type | Default source | Fallback |
|---|---|---|
| Public automated assessment | PSI | Regional node |
| Human-reviewed / paid detailed assessment | Regional node (3 runs) + CrUX country data | PSI |
| Maintenance monitoring | Regional node | PSI within its budget |
| Agency workspaces (Phase 4) | Regional nodes, scaled by demand | PSI |

- A **router** in the assessment service chooses the source from the request type, the customer's target country, current PSI budget and node health.
- Regional nodes scale horizontally with queue length, so volume is limited by cost, not by an external quota.
- Usage per organization is recorded (`UsageRecord`) so agency plans can include measurement quotas.

## Level 4 — Benchmark Network (Phase 6)

Goal: compare websites by country and industry.

- Nodes in more countries, chosen from where customers are.
- Optional partnership with a commercial synthetic-monitoring provider for countries where we do not run nodes ("buy" instead of "build").
- Benchmarks use anonymized, aggregated data only, with a minimum sample size per group before anything is shown.

# 6. Build or Buy

Before Level 2, compare:

| Option | Strengths | Weaknesses |
|---|---|---|
| Own nodes (this plan) | Full control, our security rules, data stays with us, low cost per run at volume | Engineering and operations work, security responsibility |
| Commercial testing service with MENA locations | Fast to start, no Chrome to operate | Per-test cost, depends on vendor locations and terms, customer URLs shared with a third party |
| PSI only, with quota increase | Simplest | Does not solve location |

The comparison uses real volumes from section 3 and current prices at that time. Its result is recorded as a new decision in `docs/decisions/`.

# 7. Costs to Estimate (when a level is planned)

No prices are fixed in this document, because they change. Each level's plan must estimate:

- Compute per measurement run (container time × runs × devices).
- Egress filtering and networking in each region.
- Object storage for raw reports (90-day retention).
- BigQuery usage for CrUX (Level 1).
- Engineering time to build and operate.
- Price impact: which plans or services carry the cost.

# 8. Summary Timeline

| Level | Content | When |
|---|---|---|
| 0 | Reuse, budgets, rate limiter, alerts, graceful degradation | First release (M4) |
| 1 | CrUX real-user data by country | After launch, when Level 0 is stable |
| 2 | First MENA measurement node (Gulf) | Regional trigger met |
| 3 | Router across PSI, nodes and CrUX; autoscaling | Quota trigger met or Phase 4 starts |
| 4 | Multi-country benchmark network | Phase 6 |

# 9. Open Questions

| # | Question | When to answer |
|---|---|---|
| 1 | Which target country matters most for regional measurement? | Before Level 2, from assessment data |
| 2 | Which cloud provider for the first node? | With the hosting decision |
| 3 | Is regional measurement a paid feature, a differentiator in every report, or both? | Before Level 2 |
| 4 | Build own nodes or buy a testing service? | Before Level 2 (section 6) |
