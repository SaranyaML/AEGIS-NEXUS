# AEGIS NEXUS — Demo script (under 3 minutes)

Recording tips: 1920×1080, dark theme, Chrome (voice works there), backend + frontend running, watchlist = Guntur, Hyderabad, Srinagar, New Delhi. Record **after 06:30 IST** if you want India in daylight on the whole-Earth view (zoomed-in views always use daylight imagery). Only show what is on screen — every step below is implemented.

| Time | Screen | Narration (suggested) |
|---|---|---|
| 0:00–0:15 | Command Centre | "Winter fog, cold waves and snow make travel dangerous, but the data that could warn us is scattered. AEGIS NEXUS turns open forecast and geographic data into explained winter-risk intelligence." |
| 0:15–0:40 | 3D Earth: whole globe → search **India** → **Andhra Pradesh** → **Guntur** | "This is a real satellite globe — Sentinel-2 imagery, the live day/night line from the real sun position and NASA night lights. Search flies to any country, state or city, with its boundary, coordinates, elevation and live weather." |
| 0:40–1:05 | Risk Analytics → **Srinagar** | "Every risk score is explained: feels-like −7 °C meets the cold threshold, 180 m visibility is dense fog. It's a transparent rule-based estimate — not an official warning — with historical comparison against last year." |
| 1:05–1:20 | Predictive Winter Intelligence | "Looking a week ahead across my watchlist: Srinagar peaks on Tuesday, and fog is the main driver this week." |
| 1:20–1:55 | JARVIS panel (Ctrl+J): "**Show the geographical risk map**", then "**Plan a Christmas trip from Guntur to Hyderabad**", then "**Estimate my travel budget**" | "JARVIS connects everything. It isn't returning canned text — each command calls the real tools: the risk layer, the route planner and the budget estimator." |
| 1:55–2:20 | NEXUS Travel (route on globe, conditions table, departure chart) | "The route is sampled, and each point is scored at the time I'd actually get there. If fog is forecast, AEGIS recommends a safer departure time." |
| 2:20–2:35 | Christmas Explorer → Plan trip | "Festive destinations — clearly marked as samples — with live weather and risk, one click from a planned route." |
| 2:35–2:55 | System Monitor + `documentation/aws.md` / `deploy/deploy.ps1` | "Every service status is checked live, nothing is hard-coded online. The backend is packaged for AWS Lambda, API Gateway and DynamoDB with Amplify hosting." *(Say "deployed" only if the AWS deployment has actually been completed and verified.)* |
| 2:55–3:00 | Command Centre | "AEGIS NEXUS — predict, explore, travel, protect." |

## Do not claim

- Live satellite video, live traffic, train/flight schedules, ticket prices or bookings
- A trained ML model or official warnings
- SNS/e-mail alerts or Bedrock/LLM (not connected)
- AWS deployment, unless it has been completed and verified
