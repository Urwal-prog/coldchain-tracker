# ❄️ Last-Mile Cold-Chain Telemetry & Patient Safety Assurance System

[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Neon](https://img.shields.io/badge/Database-Neon%20Serverless-00E599.svg)](https://neon.tech)
[![Render](https://img.shields.io/badge/Deployed%20on-Render-46E3B7.svg)](https://render.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An enterprise-grade, cloud-deployed IoT telemetry and vaccine safety assurance platform. Built to monitor, enforce, and audit the cold chain across last-mile delivery vehicles in real time.

---

## 🌐 Live Cloud Deployments

* 🖥️ **Live Operations Dashboard:** [https://coldchain-tracker-1-4kr4.onrender.com/](https://coldchain-tracker-1-4kr4.onrender.com/)
* ⚙️ **Cloud API Service:** [https://coldchain-tracker-3k66.onrender.com](https://coldchain-tracker-3k66.onrender.com)
* 📖 **Interactive Swagger API Docs:** [https://coldchain-tracker-3k66.onrender.com/docs](https://coldchain-tracker-3k66.onrender.com/docs)

---

## 🎯 The Problem

According to the **World Health Organization (WHO)**, up to **50% of temperature-sensitive vaccines and biologics are discarded globally** during last-mile transit due to thermal breaches:
* **Heat Excursions (> +8.0°C):** Active antigens degrade, destroying vaccine potency (e.g., Oral Polio, Rotavirus).
* **Freeze Excursions (< +2.0°C):** Adsorbed aluminum adjuvants form irreversible aggregates, ruining vaccine efficacy and causing adverse reactions (e.g., Hepatitis B, Tetanus Toxoid).
* **The "Invisible Breach" Dilemma:** Frontline clinicians receive vials that appear physically intact. Without real-time, tamper-proof telemetric audit logs, spoiled vaccines risk being administered to patients.

---

## 💡 The Solution

This system provides continuous telemetric monitoring, database-level constraint enforcement, and point-of-care clinical verification:

1. **Multi-Cooler IoT Telemetry:** Tracks 10 distinct biological profiles simultaneously—from standard refrigerated biologics (+2° to +8°C) to frozen vaccines (-20°C) and ultra-cold mRNA (-80° to -60°C).
2. **Immutable PostgreSQL Safety Triggers:** Enforces two-sided temperature safety at the **database layer** via PL/pgSQL triggers (`check_temperature_safety()`), immutably locking out compromised batches into `SPOILED` state upon any breach.
3. **Operations Command Center:** A lightweight, responsive dashboard with dynamic Y-axis charting (adaptive cryogenic sub-zero scaling), atomic millisecond DOM repaints, and active fleet tracking.
4. **Point-of-Care Nurse Verification Scanner:** Allows healthcare workers at rural clinics to scan/enter a batch ID before injection, giving an instant, unambiguous clearance (**"SAFE TO ADMINISTER"**) or quarantine lockout (**"QUARANTINED - DO NOT USE"**).

---

## 🏗️ Architecture Overview

```
[ 10x Edge IoT Thermal Probes ] 
              │
              ▼ (Every 3s via REST JSON)
[ FastAPI Cloud Ingestion Engine (Render) ]
              │
              ▼ (Atomic Transaction Commits)
[ Neon Serverless PostgreSQL Database ]
       ├── medicine_catalogue (Dynamic safe range rules)
       ├── vaccine_batches (SAFE / SPOILED status)
       ├── temperature_logs (Immutable audit trail)
       └── TRIGGER trg_check_temperature (Two-sided heat/freeze enforcement)
              │
              ├──────────────────────────────┐
              ▼                              ▼
[ Operations Dashboard ]      [ Frontline Nurse Scanner ]
(Real-time telemetry chart)   (Pre-injection safety audit)
```

---

## 🧪 Tracked Vaccine Catalogue

| Batch ID | Medicine Name | Safe Storage Range | Test Profile |
| :--- | :--- | :--- | :--- |
| `BATCH-RABIES-01` | Anti-Rabies Vaccine (ARV) | `+2.0°C to +8.0°C` | Optimal In-Transit (4.5°C) |
| `BATCH-POLIO-02` | Oral Polio Vaccine (bOPV) | `+2.0°C to +8.0°C` | **Heat Excursion Breach (12.5°C)** |
| `BATCH-HEPB-03` | Hepatitis B (Birth Dose) | `+2.0°C to +8.0°C` | **Freeze Excursion Breach (-1.5°C)** |
| `BATCH-INSULIN-04`| Human Regular Insulin | `+2.0°C to +8.0°C` | Safe Baseline (5.0°C) |
| `BATCH-TETANUS-05`| Tetanus Toxoid (Td) | `+2.0°C to +8.0°C` | Safe Baseline (4.2°C) |
| `BATCH-BCG-06` | BCG (Tuberculosis) | `+2.0°C to +8.0°C` | Safe Baseline (4.1°C) |
| `BATCH-MR-07` | Measles-Rubella (MR) | `+2.0°C to +8.0°C` | Safe Baseline (4.6°C) |
| `BATCH-ROTA-08` | Rotavirus Oral Vaccine | `+2.0°C to +8.0°C` | Safe Baseline (5.1°C) |
| `BATCH-VARICELLA-09`| Varicella (Frozen Vaccine) | `-25.0°C to -15.0°C` | Deep Freeze Range (-20.1°C) |
| `BATCH-COVID-10` | Comirnaty mRNA Vaccine | `-80.0°C to -60.0°C` | **Ultra-Cold Cryogenic (-73.0°C)** |

---

## 🛠️ Tech Stack

* **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic, Psycopg2
* **Database:** PostgreSQL 16 (Neon Serverless), PL/pgSQL Triggers
* **Frontend:** Vanilla HTML5, CSS3 (Modern Flex/Grid, Mobile Responsive), ES6+ JavaScript
* **Cloud Infrastructure:** Render (Web Service + Static Site CDN), Neon.tech (Managed Cloud Postgres)

---

## 🚀 Running the Project Locally

### Prerequisites
* Python 3.10+
* PostgreSQL installed locally (or connect to a remote database URL)

### 1-Click Launch (Windows)
1. Double-click **`1_Start_Project.bat`** — Starts the local FastAPI server and opens the dashboard in your default browser.
2. Double-click **`2_Run_Simulator.bat`** — Starts the real-time IoT multi-cooler telemetry feed.
3. Double-click **`3_Reset_Demo.bat`** — Resets all coolers back to `SAFE` state anytime you want to re-run your presentation.

### Manual Setup
```bash
# 1. Clone repository
git clone https://github.com/Urwal-prog/coldchain-tracker.git
cd coldchain-tracker

# 2. Install backend dependencies
cd backend
pip install -r requirements.txt

# 3. Start API server
uvicorn main:app --reload

# 4. Open frontend
# Open frontend/index.html in any modern web browser
```

---

## 📄 License
This project is open-source and available under the [MIT License](LICENSE).
