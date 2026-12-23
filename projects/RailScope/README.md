# RailScope 🚆

**RailScope now has its own [dedicated GitHub repository](https://github.com/divyeshsonawane18-commits/RailScope).** Star it, report issues, and follow current development there. This portfolio snapshot remains for archival reference.

**A map-first train radar for India's Western Railway.**

Explore reported train positions across Western Railway, search by train name or number, and inspect the latest service information and published coach formation.

[**Try the live public beta**](https://railscope-western-railway.honedgame128.chatgpt.site) · [Engineering Atlas](https://divyeshsonawane18-commits.github.io/divyesh-sonawane-work/portfolio/architecture/#rail) · [Report an issue or suggest a feature](https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/issues/new)

If you find RailScope useful, consider starring the repository to follow its development.

## Why RailScope?

Train-running information is often presented as a list of stations or status messages. RailScope explores a different experience: discovering trains on a railway map and understanding their journeys at a glance. The initial focus is Western Railway, excluding Mumbai suburban locals.

## What can I try?

1. Open the [live beta](https://railscope-western-railway.honedgame128.chatgpt.site) on desktop or mobile.
2. Browse trains discovered across the six Western Railway divisions.
3. Search by full or partial train number, or by name.
4. Select a train to inspect reported location, data freshness and published coach formation when available.
5. Share feedback about missing trains, stale data, mobile usability or unclear information.

| Current beta | Design |
| --- | --- |
| Discovery | 48 selected station hubs |
| Zone reference | 663 stations across six divisions |
| Refresh target | Five minutes while a viewer is present |
| Data source | RailCore provider-reported running information |
| Scope | Non-Mumbai-suburban passenger services; confirmed exits are excluded |

## How it works

```mermaid
flowchart LR
    A[RailCore API] <--> B[Cloudflare Worker]
    B <--> C[(D1 shared cache and quota state)]
    B --> D[WR station-reference filter]
    D --> E[Leaflet map and search]
    E -->|Selected train| B
```

- **Discovery:** station-board evidence identifies runs. The station-reference filter checks the last reported station, rather than classifying a train solely by its owning zone. Runs with confirmed exits stop being polled unless later board evidence suggests re-entry.
- **Data freshness:** provider-reported positions and timestamps are distinguished from the refresh target.
- **Cost protection:** server-only credentials, scoped HMAC run tokens, durable shared D1 caching, daily/monthly request caps and provider cooldowns.
- **UI:** JavaScript and Leaflet, color-coded single-coach markers, partial-number/name search and selected-train details.
- **Verification:** regression tests cover map/search, cache survival and boundary filtering.

## Beta feedback and contributions

Please use the repository's [issue tracker](https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/issues/new) with a title beginning **RailScope:**. Include the approximate time (IST), expected behavior, actual behavior, device/browser and train number if relevant. Screenshots are helpful; remove any personal information and do not include API keys or passenger PNRs.

Developer feedback on data reliability, station matching, cache design, test coverage and accessible mobile UI is particularly welcome. Open an issue before proposing a substantial code change.

## Roadmap

- [ ] Validate mobile usability across screen sizes.
- [ ] Compare discovered trains with permitted independent service references.
- [ ] Measure discovery coverage, data age, and update gaps.
- [ ] Create a reproducible local demo with synthetic data.
- [ ] Improve accessible map interactions and feedback collection.
- [ ] Review third-party licensing and hosting requirements before commercial expansion.

## Important limitations

RailScope is an independent public beta, not an official Indian Railways service. Provider-reported positions are not independently verified locomotive GPS. Discovery is not exhaustive; a train may be missing, stale or outside current reporting coverage. The five-minute interval is a target subject to demand, provider freshness and quota, not a background SLA. The region is a station-reference approximation, not a surveyed boundary. Coach order is published reference information, not live platform placement.

Use official railway information for travel decisions. This folder is a reviewed source snapshot documenting the deployed implementation, **not a standalone deployment package**. No passenger PNRs, API keys, live API records or hosting credentials are included. RailCore data and mapping services have their own terms; no redistribution or open-source license for those services is implied.

Built by [Divyesh Sonawane](https://github.com/divyeshsonawane18-commits), from data feasibility and API validation through deployment and iteration, using AI-assisted development.
