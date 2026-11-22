import os
import time
import requests

API_URL = "http://127.0.0.1:8000/sensor/batch"

COOLERS = [
        {"batch_id": "BATCH-RABIES-01",  "name": "Anti-Rabies (ARV)",     "probe": "DS18B20-01", "range": " 2°C to  8°C", "temps": [4.5, 4.6, 4.5, 4.7,
        4.6, 4.8, 4.7, 4.6, 4.5, 4.6]},
        {"batch_id": "BATCH-POLIO-02",   "name": "Oral Polio (bOPV)",     "probe": "DS18B20-02", "range": " 2°C to  8°C", "temps": [5.5, 6.0, 6.5, 7.2,
        7.8, 8.4, 9.2, 10.5, 11.8, 12.5]},
        {"batch_id": "BATCH-HEPB-03",    "name": "Hepatitis B (Birth)",   "probe": "DS18B20-03", "range": " 2°C to  8°C", "temps": [3.5, 2.8, 2.2, 1.8,
        1.2, 0.5, -0.2, -0.8, -1.2, -1.5]},
        {"batch_id": "BATCH-INSULIN-04", "name": "Human Insulin",         "probe": "DS18B20-04", "range": " 2°C to  8°C", "temps": [4.8, 4.9, 5.0, 5.1,
        5.0, 4.9, 5.0, 5.1, 5.0, 4.9]},
        {"batch_id": "BATCH-TETANUS-05", "name": "Tetanus Toxoid",        "probe": "DS18B20-05", "range": " 2°C to  8°C", "temps": [4.2, 4.3, 4.1, 4.4,
        4.2, 4.3, 4.5, 4.2, 4.1, 4.3]},
        {"batch_id": "BATCH-BCG-06",     "name": "BCG Vaccine",           "probe": "DS18B20-06", "range": " 2°C to  8°C", "temps": [4.0, 4.1, 4.2, 4.0,
        4.1, 4.3, 4.2, 4.1, 4.0, 4.2]},
        {"batch_id": "BATCH-MR-07",      "name": "Measles-Rubella (MR)",  "probe": "DS18B20-07", "range": " 2°C to  8°C", "temps": [4.6, 4.7, 4.8, 4.6,
        4.5, 4.7, 4.8, 4.6, 4.5, 4.7]},
        {"batch_id": "BATCH-ROTA-08",    "name": "Rotavirus Oral",        "probe": "DS18B20-08", "range": " 2°C to  8°C", "temps": [5.1, 5.2, 5.0, 5.3,
        5.1, 5.2, 5.0, 5.2, 5.1, 5.3]},
        {"batch_id": "BATCH-VARICELLA-09","name": "Varicella (Frozen)",   "probe": "DS18B20-09", "range": "-25°C to -15°C", "temps": [-20.5, -20.2,
        -19.8, -20.4, -20.1, -19.9, -20.3, -20.0, -20.2, -20.1]},
        {"batch_id": "BATCH-COVID-10",   "name": "Comirnaty mRNA ULT",    "probe": "DS18B20-10", "range": "-80°C to -60°C", "temps": [-73.2, -72.8,
        -72.5, -73.0, -72.6, -72.9, -73.1, -72.7, -72.8, -73.0]}
    ]

total_steps = len(COOLERS[0]["temps"])

def clear_screen():
        # Clears terminal on Windows (cls) or Mac/Linux (clear)
        os.system('cls' if os.name == 'nt' else 'clear')

try:
        for step in range(total_steps):
            current_time = time.strftime("%H:%M:%S")

            # 1. Package ALL 10 readings into a single simultaneous payload
            payload = {
                "readings": [
                    {"batch_id": c["batch_id"], "temperature": c["temps"][step]}
                    for c in COOLERS
                ]
            }

            # 2. Transmit all 10 at the exact same instant to FastAPI
            network_status = "ONLINE (Sync 200 OK)"
            try:
                requests.post(API_URL, json=payload, timeout=3)
            except requests.exceptions.ConnectionError:
                network_status = "OFFLINE (Start 1_Start_Project.bat)"

            # 3. Render the stationary table in-place (No Scrolling!)
            clear_screen()
            print("=========================================================================================")
            print(f"   LAST-MILE COLD-CHAIN: LIVE FLEET TELEMETRY  |  Cycle #{step + 1}/{total_steps} at {current_time}")
            print(f"   Gateway Status: {network_status}  |  Refresh Interval: 3.0s")
            print("=========================================================================================")
            print("  #   | BATCH ID           | MEDICINE NAME          | TEMP      | SAFE LIMITS    | STATUS")
            print("-----------------------------------------------------------------------------------------")

            for idx, c in enumerate(COOLERS, start=1):
                temp = c["temps"][step]
                batch_id = c["batch_id"]

                # Excursion evaluation
                if batch_id == "BATCH-POLIO-02" and temp > 8.0:
                    status_badge = "🚨 SPOILED (HEAT)"
                elif batch_id == "BATCH-HEPB-03" and temp < 2.0:
                    status_badge = "🚨 SPOILED (FREEZE)"
                else:
                    status_badge = "✅ SAFE (OPTIMAL)"

                print(f"  {idx:02d}  | {batch_id:<18} | {c['name']:<22} | {temp:7.1f}°C | {c['range']} | {status_badge}")

            print("=========================================================================================")
            print("  [Ctrl + C to Stop Telemetry Stream]")

            time.sleep(3)

        print("\nTelemetry stream completed all 10 cycles.")

except KeyboardInterrupt:
        print("\nSimulation stopped.")