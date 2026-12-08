<div align="center">
  <img src="docs/banner.svg" alt="AURA Commute Intelligence banner" width="100%">
  <h1>AURA Commute Intelligence</h1>
  <p><strong>Mumbai Commute Disruption Diff &amp; Reroute Simulator</strong></p>
  <p>Plan smarter. Navigate Mumbai with confidence.</p>
</div>

---

## Table of Contents

- [About](#about)
- [Features](#features)
- [Application Preview](#application-preview)
- [How It Works](#how-it-works)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [API](#api)
- [Testing](#testing)
- [Contributing](#contributing)

## About

AURA helps commuters identify Mumbai suburban railway and BEST bus disruptions relevant to their journey. It evaluates commute details and available transit information to present useful route and departure-window results.

Supported railway corridors include Central, Western, Harbour, and Trans-Harbour.

## Features

- Commute analysis using origin, destination, and departure time.
- Strict `HH:MM AM/PM` time validation.
- Transit time-window matching.
- Railway corridor filtering.
- BEST feeder-bus route information.
- Sunday Mega-Block Test, Morning Rush Peak, and BEST Feeder Commute presets.
- WhatsApp-friendly commute summaries.
- `.ics` calendar export with a 15-minute alert.
- Transit map and commute overview interfaces.

## Application Preview

Screenshots are available in `public/assets/aistudio/`.

| Preview | Image |
|---|---|
| Application preview 1 | ![Preview 1](public/assets/aistudio/image_3da0fd28.png) |
| Application preview 2 | ![Preview 2](public/assets/aistudio/image_3fe29057.png) |
| Application preview 3 | ![Preview 3](public/assets/aistudio/image_614a3a8a.png) |
| Application preview 4 | ![Preview 4](public/assets/aistudio/image_6395ad59.png) |

## How It Works

The application validates commute details, identifies the relevant corridor, evaluates matching transit information, and produces a commute result.

```mermaid
flowchart LR
    A[Enter commute details] --> B[Validate input]
    B --> C[Identify transit corridor]
    C --> D[Analyze transit options]
    D --> E[Generate commute result]
    E --> F[Share or export itinerary]
```

```mermaid
flowchart TD
    A[Commute request] --> B{Input valid?}
    B -->|No| C[Show validation feedback]
    B -->|Yes| D[Find relevant transit data]
    D --> E[Evaluate route options]
    E --> F[Display commute analysis]
```

## Project Structure

| Path | Description |
|---|---|
| `src/` | Frontend application source |
| `public/` | Static assets and screenshots |
| `public/assets/aistudio/` | Application preview images |
| `docs/` | Project documentation and banner |
| `vite.config.ts` | Vite configuration |

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

```bash
git clone https://github.com/CoderSoham345/Mumbai_commute-disruption.git
cd Mumbai_commute-disruption
npm install
```

### Development

```bash
npm run dev
```

### Production build

```bash
npm run build
```

## API

### Health check

`GET /api/health`

Checks whether the API service is available.

### Commute analysis

`POST /api/analyze`

Accepts commute details and returns a commute analysis.

## Testing

Run the available project checks with:

```bash
npm test
npm run lint
npm run build
```

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes.
4. Run the relevant checks.
5. Submit a pull request with a clear description of the changes.
