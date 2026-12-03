<div align="center">

<!-- Replace or keep the inline SVG banner in docs/banner.svg -->
<img src="docs/banner.svg" alt="AURA Commute Intelligence Banner" width="100%" />

# AURA Commute Intelligence
### Mumbai Commute Disruption Diff & Reroute Simulator

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Bundler-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-API%20%26%20Tests-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Tests](https://img.shields.io/badge/Tests-8%20Passing-10B981?style=for-the-badge&logo=checkmarx&logoColor=white)](#testing--verification)

**Filter noisy Mumbai suburban rail & BEST bus alerts down to what actually impacts your exact station pair, corridor, and departure window.**

[Key Features](#-key-features) • [Architecture](#-system-architecture) • [Quick Start](#-quick-start) • [API Contract](#-api-contract) • [Testing](#-testing--verification)

</div>

---

## Why AURA Commute Intelligence?

During mega-blocks, monsoon waterlogging, or peak-hour bunching across Mumbai's **Central, Western, Harbour, Trans-Harbour**, and **BEST feeder bus** corridors, commuters get flooded with generic advisories that do not apply to their specific route segment or travel time.

**AURA Commute Intelligence** runs a structured diff against your trip parameters (`origin`, `destination`, `corridor`, and `HH:MM AM/PM` departure time) to surface:
- **Relevant Impact vs. Filtered Noise:** Separates active advisories on your segment from unrelated corridors or beyond-destination disruptions.
- **Single Recommended Departure Window:** Calculates the optimal departure slot to avoid peak cascade delays.
- **Actionable Reroutes & Exports:** Provides alternate BEST/rail links, interactive map views, one-click WhatsApp alert summaries, and `.ics` calendar reminders.

---

## App Preview & Visuals

| Route Workbench & Time Selector | Interactive Transit Map & Reroutes |
| :---: | :---: |
| <img src="public/assets/aistudio/image_3da0fd28.png" alt="Route Workbench" width="100%" /> | <img src="public/assets/aistudio/image_3fe29057.png" alt="Interactive Transit Map" width="100%" /> |
| **Saved presets**, `HH:MM AM/PM` departure lock, and corridor matching | **GPS nearest-station detection**, BEST route paths, and docked legend |

| Live Corridor Schedules | Disruption Diff & Verdict Simulator |
| :---: | :---: |
| <img src="public/assets/aistudio/image_614a3a8a.png" alt="Live Schedules" width="100%" /> | <img src="public/assets/aistudio/image_6395ad59.png" alt="Disruption Diff Simulator" width="100%" /> |
| Responsive schedule status table synced with analyzer output | Recommended departure window, **WhatsApp copy**, and **`.ics` export** |

---

## Key Features

- **Precision Commute Diff Engine (`commuteAnalyzer.ts`):** Matches advisories strictly against active corridor, station segment bounds, and departure time windows.
- **Strict Clock & API Validation (`server.ts`):** Enforces `HH:MM AM/PM` validation on `POST /api/analyze` alongside `GET /api/health` diagnostics and automatic local fallback.
- **Interactive Transit Map (`TransitMapView.tsx`):** Visualizes rail corridors, distinct BEST feeder stops (`398 Ltd`, `496 Ltd`, `311`, `A-422`), GPS nearest-station detection, and a non-overlapping docked legend.
- **Saved Commute Presets:** One-click presets (*Sunday Mega-Block Test*, *Morning Rush Peak*, *BEST Feeder Commute*) synced across workbench, map, and schedule tabs.
- **Share & Calendar Export (`SimulatorVerdictPanel.tsx`):**
  - **Copy WhatsApp Summary:** Formats corridor, departure window, and top relevant disruption into a share-ready message.
  - **Export `.ics` Reminder:** Generates a standards-compliant calendar invite with a 15-minute pre-departure alert.

---

## System Architecture

Mumbai_commute-disruption/
├── docs/
│   └── banner.svg                 # Custom glassmorphic project header banner
├── public/assets/aistudio/        # UI preview captures
├── src/
│   ├── components/
│   │   ├── DiffSimulatorView.tsx
│   │   ├── Navbar.tsx
│   │   ├── OverviewWorkbench.tsx
│   │   ├── SchedulesView.tsx
│   │   ├── SimulatorVerdictPanel.tsx
│   │   ├── StatusPingView.tsx
│   │   ├── TransitMapCard.tsx
│   │   ├── TransitMapView.tsx
│   │   └── TripPlannerPanel.tsx
│   ├── data/
│   │   └── mumbaiTransitData.ts
│   ├── services/
│   │   └── commuteAnalyzer.ts
│   ├── types/
│   │   └── commute.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   ├── analyzeApi.test.ts
│   └── commuteAnalyzer.test.ts
├── server.ts
├── package.json
├── tsconfig.json
└── vite.config.ts
