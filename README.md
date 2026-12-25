# AURA Commute Intelligence

### Mumbai Commute Disruption Analysis & Reroute Simulator

**Plan smarter. Navigate Mumbai with confidence.**

AURA Commute Intelligence helps Mumbai commuters understand transit disruptions and make better journey decisions. It analyzes commute details, identifies relevant railway and BEST bus advisories, and presents useful route alternatives, time adjustments, and commute summaries.

\<p align="center">   \<a href="[https://auramumbaicommute.vercel.app/](https://auramumbaicommute.vercel.app/)">     \<strong>🚀 Explore Live Demo\</strong>   \</a>   \&nbsp; · \&nbsp;   \<a href="#getting-started">Get Started\</a>   \&nbsp; · \&nbsp;   \<a href="CONTRIBUTING.md">Contribute\</a> \</p>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Application Preview](#application-preview)
- [How It Works](#how-it-works)
- [Supported Transit Corridors](#supported-transit-corridors)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)

---

## Overview

Navigating Mumbai's public transport network can be challenging when railway disruptions, service changes, and bus connectivity affect everyday journeys.

**AURA (Commute Intelligence)** is designed to make commute planning more informed by bringing relevant transit information together in one place.

Users can provide their origin, destination, departure time, and travel preferences. AURA validates the input, analyzes relevant transit information, and generates a structured commute analysis.

The project supports Mumbai suburban railway corridors and BEST feeder-bus information, helping commuters understand potential disruptions and explore alternative travel options.

**Project Goals**

- Make transit disruption information easier to understand.
- Help commuters identify relevant alerts for their journeys.
- Present alternative commute and departure-time options.
- Reduce information overload through filtered advisories.
- Make commute results easier to share and save.

## Key Features

| Feature              | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| Commute Analysis     | Analyze journeys using origin, destination, and departure time.           |
| Time Validation      | Validate departure times using the `HH:MM AM/PM` format.                  |
| Transit Matching     | Match relevant transit information with the selected commute.             |
| Railway Corridors    | Filter information across supported Mumbai railway corridors.             |
| BEST Feeder Routes   | Include relevant BEST bus connectivity information.                       |
| Disruption Filtering | Identify relevant alerts and filter unrelated information.                |
| Reroute Suggestions  | Present alternative commute options.                                      |
| Time Adjustments     | Explore alternative departure-time windows.                               |
| Commute Presets      | Try predefined commute scenarios.                                         |
| WhatsApp Summaries   | Generate convenient, shareable commute summaries.                         |
| Calendar Export      | Export commute schedules as `.ics` calendar files with a 15-minute alert. |
| Transit Map          | Explore commute information through map-based interfaces.                 |

### Built-in Commute Presets

AURA includes predefined scenarios to help users explore different commute situations:

- **Sunday Mega-Block Test**
- **Morning Rush Peak**
- **BEST Feeder Commute**

## Application Preview

Explore the application interface and its different screens through the repository's screenshot collection.

[**View All Application Screenshots**](public/assets/aistudio/)

The screenshots are maintained in `public/assets/aistudio/`.

## How It Works

AURA follows a structured commute-analysis workflow:

```mermaid
flowchart TD
    A["Enter Commute Details"] --> B["Validate User Input"]
    B --> C{"Input Valid?"}
    C -->|No| D["Display Validation Feedback"]
    C -->|Yes| E["Identify Transit Corridor"]
    E --> F["Match Relevant Transit Information"]
    F --> G["Filter Unrelated Advisories"]
    G --> H["Analyze Commute Options"]
    H --> I["Generate Commute Results"]
    I --> J["Share or Export Itinerary"]
```

### Analysis Process

1. **Input:** The user enters the origin, destination, departure time, and optional commute preferences.
2. **Validation:** The application validates the supplied details and time format.
3. **Transit Matching:** Relevant railway and BEST transit information is identified.
4. **Disruption Analysis:** Matching advisories are evaluated while unrelated information is filtered.
5. **Alternative Options:** The application generates relevant reroute and departure-time options.
6. **Results:** The commute analysis is presented with sharing and calendar-export capabilities.

## Supported Transit Corridors

AURA supports information across the following Mumbai suburban railway corridors:

- Central Line
- Western Line
- Harbour Line
- Trans-Harbour Line

BEST feeder-bus information is also incorporated into the commute experience.

## Technology Stack

The project uses a modern TypeScript-based web stack.

| Technology       | Purpose                              |
| ---------------- | ------------------------------------ |
| React 19         | Frontend user interface              |
| TypeScript       | Type-safe application development    |
| Vite             | Development server and build tooling |
| Tailwind CSS 4   | Utility-first styling                |
| Express.js       | Backend API server                   |
| Google GenAI SDK | AI integration dependency            |
| Lucide React     | Interface icons                      |
| Motion           | UI animations                        |
| Node.js          | JavaScript runtime                   |

## Getting Started

Follow these instructions to run AURA locally.

### Prerequisites

Make sure you have installed:

- [Node.js](https://nodejs.org/) — Version 20.19+ or 22.12+.
- npm — Included with Node.js.
- [Git](https://git-scm.com/) — For cloning and version control.

Verify your installations:

```bash
node -v
npm -v
git --version
```

### 1. Clone the Repository

```bash
git clone https://github.com/CoderSoham345/Mumbai_commute-disruption.git
```

### 2. Navigate to the Project

```bash
cd Mumbai_commute-disruption
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a local `.env` file using the provided example:

```bash
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

Update the values in `.env` according to the services you intend to use.

See [Environment Configuration](#environment-configuration) for details.

### 5. Start the Development Server

```bash
npm run dev
```

Open the local development address:

```text
http://localhost:3000
```

The application runs with the Express server and Vite development middleware.

### 6. Create a Production Build

```bash
npm run build
```

The production frontend build is generated in the `dist/` directory.

## Environment Configuration

AURA provides an `.env.example` file containing the supported environment variables.

| Variable                    | Description                                           |
| --------------------------- | ----------------------------------------------------- |
| `KV_REST_API_URL`           | Upstash Redis REST endpoint                           |
| `KV_REST_API_TOKEN`         | Upstash Redis authentication token                    |
| `CRON_SECRET`               | Secret used for cron and manual ingest authorization  |
| `TRANSIT_FEED_URLS`         | Comma-separated upstream transit advisory feed URLs   |
| `CACHE_TTL_SECONDS`         | Cache time-to-live in seconds                         |
| `RATE_LIMIT_MAX_REQUESTS`   | Maximum requests allowed within the rate-limit window |
| `RATE_LIMIT_WINDOW_SECONDS` | Rate-limit window duration in seconds                 |

### Example Configuration

```env
KV_REST_API_URL=https://your-instance.upstash.io
KV_REST_API_TOKEN=your_upstash_rest_token

CRON_SECRET=replace_with_a_strong_random_secret

TRANSIT_FEED_URLS=https://example.com/feed1,https://example.com/feed2

CACHE_TTL_SECONDS=600
RATE_LIMIT_MAX_REQUESTS=60
RATE_LIMIT_WINDOW_SECONDS=60
```

**Important:**

- Use `.env.example` as the source of truth for environment configuration.
- Replace placeholder values with valid credentials where required.
- Never commit your actual `.env` file.
- Never expose API keys, tokens, or other sensitive credentials.

## API Reference

AURA exposes API endpoints through its Express server.

### 1. Health Check

Checks whether the API service is available.

| Property | Value         |
| -------- | ------------- |
| Method   | `GET`         |
| Endpoint | `/api/health` |

**Example:**

```http
GET /api/health
```

**Response:**

```json
{
  "status": "healthy"
}
```

### 2. Commute Analysis

Analyzes the supplied commute details and returns the commute analysis.

| Property     | Value              |
| ------------ | ------------------ |
| Method       | `POST`             |
| Endpoint     | `/api/analyze`     |
| Content-Type | `application/json` |

**Example Request:**

```json
{
  "origin": "Dadar",
  "destination": "Andheri",
  "departure_time": "08:45 AM",
  "buffer_minutes": 30,
  "mode": "All",
  "advisories_text": "",
  "tone": "casual"
}
```

**Request Parameters:**

| Parameter         | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `origin`          | Starting location (required)                              |
| `destination`     | Destination (required)                                    |
| `departure_time`  | Departure time in `HH:MM AM/PM` format (required)         |
| `buffer_minutes`  | Optional buffer between 0 and 240 minutes; defaults to 30 |
| `mode`            | Optional transport filter: `All`, `Train`, or `BEST`      |
| `advisories_text` | Optional advisory text                                    |
| `tone`            | Response tone: `casual` or `formal`                       |

**Validation:**

The API validates required locations, departure-time formatting, buffer limits, transport mode, and advisory input before processing the request.

## Project Structure

The repository is organized into separate areas for application code, API functionality, documentation, assets, and tests.

```text
Mumbai_commute-disruption/
│
├── .github/
│   └── workflows/          # GitHub Actions workflows
│
├── api/                    # API-related modules
│
├── docs/                   # Project documentation and assets
│
├── public/
│   └── assets/
│       └── aistudio/       # Application preview images
│
├── src/                    # Frontend application source
│
├── tests/                  # Automated tests
│
├── .env.example            # Environment variable template
├── .gitignore              # Git ignored files
├── CONTRIBUTING.md         # Contribution guidelines
├── index.html              # Application HTML entry point
├── metadata.json           # Application metadata
├── package.json            # Dependencies and npm scripts
├── package-lock.json       # Dependency lockfile
├── server.ts               # Express and Vite server
├── tsconfig.json           # TypeScript configuration
├── vercel.json             # Vercel deployment configuration
└── vite.config.ts          # Vite configuration
```

## Testing

Run the available project checks before submitting changes.

### Run Tests

```bash
npm test
```

### Run TypeScript Checks

```bash
npm run lint
```

### Verify Production Build

```bash
npm run build
```

Make sure your changes do not introduce new errors and that existing functionality continues to work.

## Contributing

Contributions, bug reports, and feature suggestions are welcome!

If you would like to contribute:

1. Read the project's contribution guidelines.
2. Check existing issues before starting work.
3. Get an issue assigned or discuss your proposed changes with the maintainers.
4. Fork the repository and create a dedicated branch.
5. Make your changes and run the relevant checks.
6. Submit a pull request with a clear description.

For detailed instructions, branch naming conventions, commit message guidelines, and the pull request checklist, see [**CONTRIBUTING.md**](CONTRIBUTING.md).

## Acknowledgements

Thank you to everyone who contributes to improving AURA Commute Intelligence.

Whether you report an issue, suggest an improvement, improve documentation, or contribute code, every effort helps make the project better.

---

\<p align="center">
&#x20; \<strong>AURA Commute Intelligence\</strong>
&#x20; \<br />
&#x20; Making Mumbai commutes more informed, one journey at a time.
\</p>
