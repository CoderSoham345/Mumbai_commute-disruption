<div align="center">

<!-- Animated Gradient Wave Banner -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:090d16,45:1e1b4b,80:8B5CF6,100:67E8F9&height=210&section=header&text=AURA%20Commute%20Intelligence&fontSize=42&fontColor=ffffff&fontAlignY=38&desc=Mumbai%20Commute%20Disruption%20Analysis%20%26%20Reroute%20Simulator&descAlignY=60&descSize=18&animation=fadeIn" width="100%" alt="AURA Commute Intelligence Banner" />

<!-- Animated Typing Tagline -->
<a href="https://auramumbaicommute.vercel.app/">
  <img src="https://readme-typing-svg.demolab.com?font=Inter&weight=600&size=20&duration=3000&pause=1000&color=67E8F9&center=true&vCenter=true&width=680&lines=Plan+smarter.+Navigate+Mumbai+with+confidence.;Central+%E2%80%A2+Western+%E2%80%A2+Harbour+%E2%80%A2+Trans-Harbour+%E2%80%A2+BEST;Real-time+disruption+analysis+%26+smart+rerouting" alt="Typing SVG" />
</a>

<br />

<p align="center">
  <a href="https://auramumbaicommute.vercel.app/">
    <img src="https://img.shields.io/badge/Live_Demo-auramumbaicommute.vercel.app-8B5CF6?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
  </a>
  <a href="https://github.com/CoderSoham345/Mumbai_commute-disruption/stargazers">
    <img src="https://img.shields.io/github/stars/CoderSoham345/Mumbai_commute-disruption?style=for-the-badge&color=C084FC&logo=github" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/CoderSoham345/Mumbai_commute-disruption/network/members">
    <img src="https://img.shields.io/github/forks/CoderSoham345/Mumbai_commute-disruption?style=for-the-badge&color=EC4899&logo=github" alt="GitHub Forks" />
  </a>
  <a href="https://github.com/CoderSoham345/Mumbai_commute-disruption/issues">
    <img src="https://img.shields.io/github/issues/CoderSoham345/Mumbai_commute-disruption?style=for-the-badge&color=A5B4FC" alt="Open Issues" />
  </a>
</p>

<p align="center">
  <a href="#-overview">Overview</a> •
  <a href="#-key-features">Features</a> •
  <a href="#-how-it-works">How It Works</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-environment-configuration--api-reference">API</a> •
  <a href="docs/ARCHITECTURE.md">Architecture</a> •
  <a href="#-contributors">Contributors</a> •
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

</div>

---

## ✨ Overview

Navigating Mumbai's public transport network can be challenging when railway disruptions, mega-blocks, service changes, and bus connectivity affect everyday journeys.

**AURA (Commute Intelligence)** brings Mumbai suburban railway corridors (**Central**, **Western**, **Harbour**, **Trans-Harbour**) and **BEST feeder-bus** information together into one calm, actionable workspace. Enter your origin, destination, departure time, and travel preferences—AURA validates your input, filters unrelated noise, evaluates matching advisories, and presents practical reroutes, time adjustments, WhatsApp summaries, and `.ics` calendar exports.

> **Project Goals**
> - Make transit disruption information clear and immediately actionable.
> - Cut through alert fatigue with corridor- and commute-specific filtering.
> - Present realistic alternate routes and departure-time windows.
> - Make commute plans effortless to share and save to calendars.

---

## 🚀 Key Features

| Feature | Description |
| :--- | :--- |
| **Commute Analysis** | Analyze journeys using origin, destination, and departure time. |
| **Time Validation** | Validate departure times using the `HH:MM AM/PM` format. |
| **Transit Matching** | Match relevant transit information directly to your selected commute. |
| **Railway Corridors** | Filter advisories across Central, Western, Harbour, and Trans-Harbour lines. |
| **BEST Feeder Routes** | Incorporate relevant BEST bus connectivity options into journeys. |
| **Disruption Filtering** | Surface matching alerts while filtering out unrelated noise. |
| **Reroute Suggestions** | Compare practical alternate commute paths when blocks occur. |
| **Time Adjustments** | Explore alternative departure-time windows and buffer ranges. |
| **Commute Presets** | One-click built-in scenarios: *Sunday Mega-Block Test*, *Morning Rush Peak*, *BEST Feeder Commute*. |
| **WhatsApp Summaries** | Generate crisp, shareable plain-text commute briefs. |
| **Calendar Export** | Download `.ics` calendar files with a built-in 15-minute reminder. |
| **Transit Map** | Explore corridors and disruptions through interactive map views. |

### 📸 Application Preview

Explore the interface and screen collection inside [`public/assets/aistudio/`](public/assets/aistudio/).

---

## ⚙️ How It Works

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

    Input — Enter origin, destination, departure time, and optional travel preferences.

Validation — Check required stations, buffer range, mode, and HH:MM AM/PM time format.

Transit Matching — Identify the relevant railway corridors and BEST feeder options.

Disruption Analysis — Evaluate matching advisories and filter out unrelated alerts.

Alternative Options — Generate alternate reroute and departure-time recommendations.

Share & Export — Copy a WhatsApp-ready summary or export an .ics calendar invite.

🛠️ Technology Stack
Layer	Technologies
Frontend	React 19, TypeScript, Vite, Tailwind CSS 4, Lucide React, Motion
Backend	Express.js, Node.js, Google GenAI SDK
Deployment	Vercel
💻 Getting Started
Prerequisites
Node.js 20.19+ or 22.12+ (includes npm)

Git

Bash
# 1. Clone the repository
git clone [https://github.com/CoderSoham345/Mumbai_commute-disruption.git](https://github.com/CoderSoham345/Mumbai_commute-disruption.git)

# 2. Enter the project folder
cd Mumbai_commute-disruption

# 3. Install dependencies
npm install

# 4. Configure environment variables
cp .env.example .env          # macOS / Linux
# Copy-Item .env.example .env # Windows PowerShell

# 5. Start the development server (http://localhost:3000)
npm run dev

# 6. Build for production (outputs to dist/)
npm run build
🔧 Environment Configuration & API Reference
Variable	Description
KV_REST_API_URL	Upstash Redis REST endpoint
KV_REST_API_TOKEN	Upstash Redis authentication token
CRON_SECRET	Secret used for cron and manual ingest authorization
TRANSIT_FEED_URLS	Comma-separated upstream transit advisory feed URLs
CACHE_TTL_SECONDS	Cache time-to-live in seconds
RATE_LIMIT_MAX_REQUESTS	Maximum requests allowed within the rate-limit window
RATE_LIMIT_WINDOW_SECONDS	Rate-limit window duration in seconds
Code snippet
KV_REST_API_URL=[https://your-instance.upstash.io](https://your-instance.upstash.io)
KV_REST_API_TOKEN=your_upstash_rest_token
CRON_SECRET=replace_with_a_strong_random_secret
TRANSIT_FEED_URLS=[https://example.com/feed1,https://example.com/feed2](https://example.com/feed1,https://example.com/feed2)
CACHE_TTL_SECONDS=600
RATE_LIMIT_MAX_REQUESTS=60
RATE_LIMIT_WINDOW_SECONDS=60
Never commit your actual .env file or expose API keys, tokens, or credentials.

1. Health Check — GET /api/health
JSON

Tree

Code
{
  "status": "healthy"
}
2. Commute Analysis — POST /api/analyze
JSON

Tree

Code
{
  "origin": "Dadar",
  "destination": "Andheri",
  "departure_time": "08:45 AM",
  "buffer_minutes": 30,
  "mode": "All",
  "advisories_text": "",
  "tone": "casual"
}
Parameter	Description
origin	Starting location (required)
destination	Destination (required)
departure_time	Departure time in HH:MM AM/PM format (required)
buffer_minutes	Optional buffer between 0 and 240 minutes (default: 30)
mode	Transport filter: All, Train, or BEST
advisories_text	Optional advisory text
tone	Response tone: casual or formal
Directory tree

Tree

Code

Mumbai_commute-disruption/

Copy path

.github/workflows/
GitHub Actions workflows

Copy path

api/
Serverless / API modules

Copy path

docs/
Documentation & banner assets

Copy path

public/assets/aistudio/
Application preview screenshots

Copy path

src/
Frontend application source

Copy path

tests/
Automated test suites

Copy path

.env.example
Environment variable template

Copy path

CONTRIBUTING.md
Contribution guidelines

Copy path

server.ts
Express & Vite server

Copy path

vercel.json
Vercel deployment configuration

Copy path

vite.config.ts
Vite configuration

Copy path

## 📘 Architecture Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the repository structure, application architecture, data flow, development commands, and contributor guidance.

🧪 Testing & Checks
Run all checks locally before opening a pull request:

Bash
npm test       # Automated tests
npm run lint   # TypeScript checks
npm run build  # Production build verification


👥 Contributors

Thank you to everyone who has contributed to improving AURA Commute Intelligence.

Want to contribute? Check out CONTRIBUTING.md and pick an open issue!

Read the contribution guidelines and pick an open issue.

Fork the repo and create a dedicated feature/fix branch.

Run npm test, npm run lint, and npm run build.

Submit a pull request with a clear summary.
