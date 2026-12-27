# ❄️ Last Mile Cold Chain Tracker

[![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Neon](https://img.shields.io/badge/Database-Neon-00E599.svg)](https://neon.tech)
[![Render](https://img.shields.io/badge/Live%20on-Render-46E3B7.svg)](https://render.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A simple, reliable web system that tracks vaccine and medicine temperatures during delivery—from main hospitals to village clinics—and helps nurses quickly check if a batch is safe before giving it to a patient.

---

## 🌐 Live Links

* 🖥️ **Website (Overview & Login):** [https://coldchain-tracker-1-4kr4.onrender.com](https://coldchain-tracker-1-4kr4.onrender.com)
* ⚙️ **Backend API:** [https://coldchain-tracker-3k66.onrender.com](https://coldchain-tracker-3k66.onrender.com)
* 📖 **API Docs:** [https://coldchain-tracker-3k66.onrender.com/docs](https://coldchain-tracker-3k66.onrender.com/docs)

---

## ❓ What Problem Does It Solve?

Vaccines and medicines must stay inside a safe temperature range while travelling.
* **Too hot (above 8°C):** Heat destroys vaccines like Oral Polio and Rotavirus.
* **Too cold (below 2°C):** Freezing permanently ruins Hepatitis B, Tetanus, and Insulin.
* **No visible sign:** Even if a cooler warms up on the road and cools down again later, the bottle still looks completely normal at the clinic.

Without a permanent temperature record, nurses cannot tell whether a vaccine stayed safe during the whole journey.

---

## 💡 How This Project Solves It

1. **Live Temperature Tracking:** Monitors 10 cooler boxes every 3 seconds—covering normal cold storage (`2°C to 8°C`), deep freeze (`-25°C to -15°C`), and ultra-cold vaccines (`-80°C to -60°C`).
2. **Automatic Safety Lock (Database Level):** A built-in PostgreSQL trigger checks every new reading automatically. If a batch ever goes outside its safe temperature limit, the database permanently marks it **`SPOILED`**—even if it cools down again later.
3. **Three Simple Web Pages:**
   * **`index.html` (Public Overview):** Explains the project with an interactive delivery truck animation, a live heat-spike demo graph, and a sample batch-check preview (no real data shown).
   * **`dashboard.html` (Staff Dashboard):** Login-protected dashboard for the **Head** and **WHO Auditor** with live graphs, danger alerts, and downloadable PDF safety reports.
   * **`nurse-verification.html` (Nurse Batch Check):** Clean, simple clinic page where a **Nurse** (or Head/Auditor) types a Batch Number and gets an instant **`SAFE TO USE`** or **`DO NOT USE — SPOILED`** result.
4. **Built-in Security:** Password login checked on the server, role-based access (nurses cannot open the main dashboard), case-sensitive usernames, and automatic lock whenever the page is refreshed.

---

## 🏗️ How Everything Connects

```text
[ 10 Cooler Sensors (Simulator) ]
              │
              ▼  (Sends readings every 3 seconds)
[ Python FastAPI Backend (Render) ]
              │
              ▼
[ PostgreSQL Database (Neon) ]
   ├── Safe temperature rules for each medicine
   ├── Batch status (SAFE / SPOILED)
   ├── Full temperature history
   └── Automatic safety trigger (locks bad batches permanently)
              │
              ├──────────────────────────────┐
              ▼                              ▼
[ Staff Dashboard (dashboard.html) ]   [ Nurse Batch Check (nurse-verification.html) ]
   Live charts, alerts & PDF reports      Simple safe / spoiled check by batch number
```

---

## 🧪 Tracked Medicines & Safe Ranges

| Batch ID | Medicine Name | Safe Range | Test Example |
| :--- | :--- | :--- | :--- |
| `BATCH-RABIES-01` | Anti-Rabies Vaccine (ARV) | `2°C to 8°C` | Normal safe trip (`4.5°C`) |
| `BATCH-POLIO-02` | Oral Polio Vaccine (bOPV) | `2°C to 8°C` | Heat failure (`12.5°C`) |
| `BATCH-HEPB-03` | Hepatitis B (Birth Dose) | `2°C to 8°C` | Freeze failure (`-1.5°C`) |
| `BATCH-INSULIN-04` | Human Regular Insulin | `2°C to 8°C` | Normal safe trip (`5.0°C`) |
| `BATCH-TETANUS-05` | Tetanus Toxoid (Td) | `2°C to 8°C` | Normal safe trip (`4.2°C`) |
| `BATCH-BCG-06` | BCG (Tuberculosis) | `2°C to 8°C` | Normal safe trip (`4.1°C`) |
| `BATCH-MR-07` | Measles-Rubella (MR) | `2°C to 8°C` | Normal safe trip (`4.6°C`) |
| `BATCH-ROTA-08` | Rotavirus Oral Vaccine | `2°C to 8°C` | Normal safe trip (`5.1°C`) |
| `BATCH-VARICELLA-09` | Varicella (Frozen Vaccine) | `-25°C to -15°C` | Deep freeze (`-20.1°C`) |
| `BATCH-COVID-10` | Comirnaty mRNA Vaccine | `-80°C to -60°C` | Ultra-cold (`-73.0°C`) |

---

## 🛠️ Tech Stack

* **Frontend:** HTML, CSS, JavaScript
* **Backend:** Python, FastAPI, Uvicorn
* **Database:** PostgreSQL (Neon Cloud) with PL/pgSQL Triggers
* **Hosting:** Render (Website + Backend API)

---

## 🚀 How to Run Locally (Windows)

### Easy Way (1-Click)
Double-click **`1_Start_Project.bat`** to start the backend and open the website automatically in your browser.

### Manual Way
```bash
# 1. Download the project
git clone https://github.com/Urwal-prog/coldchain-tracker.git
cd coldchain-tracker

# 2. Install backend packages
cd backend
pip install -r requirements.txt

# 3. Start the backend server
uvicorn main:app --reload

# 4. Open frontend/index.html in your browser
```

---

## 📄 License

This project is open-source under the [MIT License](LICENSE).
