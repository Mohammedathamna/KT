# 0006. PageSpeed Insights API instead of local Lighthouse in the first release

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decided by:** Engineering proposal, approved by the founder

## Context

Running Lighthouse ourselves needs headless Chrome loading untrusted websites from our servers. A browser makes its own network requests, which the Python SSRF guard cannot control.

## Decision

The first release uses the Google PageSpeed Insights API for performance, accessibility, SEO and mobile data. Our own servers only fetch HTML and headers through the safe HTTP client.

## Alternatives Considered

- Local Lighthouse from day one: deferred until a sandbox with network-level egress filtering exists.

## Consequences

Lower SSRF risk and no Chrome to operate. Depends on Google's API limits and availability; categories are marked unavailable if the API fails. Known limits: the API has a daily request quota (an API key is required in production), it can only test publicly reachable pages, and its measurements come from Google's test locations, not from the visitor's country. These limits are listed in every report's limitations.

Revisit this decision when local Lighthouse runs become necessary, for example to test from MENA locations or to exceed the API quota. The triggers and the staged plan are in [ASSESSMENT_ENGINE_EVOLUTION.md](../ASSESSMENT_ENGINE_EVOLUTION.md).

## References

ARCHITECTURE.md section 5.3; SECURITY.md section 3
