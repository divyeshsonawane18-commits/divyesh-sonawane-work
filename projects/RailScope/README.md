# RailScope — Western Railway live train radar (public beta)

[Open the deployed beta](https://railscope-western-railway.honedgame128.chatgpt.site)

Independent, AI-assisted product and engineering project by Divyesh Sonawane. Built a map-first railway tracker from data feasibility and API validation through deployment and iteration. It discovers non-Mumbai-suburban passenger journeys through 48 hubs in all six Western Railway divisions, checks the reported last station against a 663-station reference, and targets five-minute refreshes while a viewer is present. It stops polling runs confirmed outside the reference unless later board evidence suggests re-entry.

## Engineering
- Leaflet / JavaScript web UI, type-coded single-coach markers, partial-number/name search, selected-train details and published coach formation on demand.
- Cloudflare Worker, server-only RailCore credential, HMAC-scoped run tokens, durable D1 cache, daily/monthly shared request caps and provider cooldowns.
- Data-health diagnostics, freshness labels and automated regression tests for map/search, cache survival and boundary filtering.

## Limits
This is a public beta, not verified locomotive GPS or exhaustive zone coverage. Five minutes is a target, subject to source freshness and quota; the zone is a station-reference approximation, not a surveyed boundary. Coach order is published reference information, not live platform placement. No passenger PNRs, API keys, live API records or hosting credentials are included in this public source snapshot. The excerpts document the deployed implementation; this folder is not a standalone deployment package. RailCore data and mapping services have their own terms.
