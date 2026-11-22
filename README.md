# Last-Mile Cold-Chain Tracker 🌡️

This is a college minor project focused on Database Management Systems (DBMS) and Data Integrity. It tracks the temperature of medical shipments (like vaccines) and automatically locks them out if the temperature exceeds safe limits.

## 📂 Project Structure
*   **`/database`**: Contains `schema.sql` (The PostgreSQL database tables and the automatic Trigger).
*   **`/backend`**: Contains `main.py` (The FastAPI Python server) and `database.py`.
*   **`/frontend`**: Contains `index.html` (The Nurse Verification web app).
*   **`/simulator`**: Contains `simulator.py` (The script that acts as the IoT temperature sensor).

---

## 🚀 How to Run the Project (Step-by-Step)

If you have just turned on your computer, here is exactly how to start your project.

### Step 1: Start the Backend Server (The API)
The backend needs to be running so the frontend and simulator can talk to the database.
1. Open **Command Prompt** (cmd).
2. Type the following command and press Enter:
   ```cmd
   cd C:\Users\DELL\ColdChainProject\backend
   ```
3. Then type this command and press Enter:
   ```cmd
   uvicorn main:app --reload
   ```
4. *Leave this black window open in the background!*

### Step 2: Open the Nurse Verification App (Frontend)
1. Open your File Explorer.
2. Go to `C:\Users\DELL\ColdChainProject\frontend\`
3. **Double-click** on `index.html`. It will open in your web browser. 

### Step 3: Run a Live Simulation (The IoT Truck)
When you are ready to show your evaluators how the medicine gets spoiled during a delivery:
1. Open a **NEW** Command Prompt window.
2. Type the following command and press Enter:
   ```cmd
   python C:\Users\DELL\ColdChainProject\simulator\simulator.py
   ```
3. Watch the terminal print the temperatures. On the 6th reading, it will simulate a failure.
4. Go back to your Nurse App (`index.html`) in the browser, type `BATCH-POLIO-001`, and click Verify to see it instantly update to SPOILED!

---
*Note: PostgreSQL runs automatically in the background on Windows, so you do not need to manually start it every time.*
