import os
import asyncio
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from database import get_db_connection
from psycopg2.extras import RealDictCursor

app = FastAPI(title="Last-Mile Cold-Chain API", description="API for tracking vaccine temperatures.")

# Allow the frontend HTML file to talk to this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Pydantic Models for Data Validation ---
class TemperatureLog(BaseModel):
    batch_id: str
    temperature: float

from typing import List

class BatchTelemetry(BaseModel):
        readings: List[TemperatureLog] 

class BatchRegistration(BaseModel):
    batch_id: str
    medicine_id: int
    origin_id: int
    destination_id: int

# --- API Endpoints ---

@app.get("/")
def read_root():
    return {"message": "Cold-Chain Tracker API is running."}

@app.post("/sensor/data")
def receive_temperature_data(log: TemperatureLog):
    """Receives data from the IoT Simulator and saves it to the DB."""
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    
    try:
        cur = conn.cursor()
        # Insert the reading. The Database Trigger will automatically handle SPOILED logic!
        cur.execute(
            "INSERT INTO temperature_logs (batch_id, recorded_temperature) VALUES (%s, %s)",
            (log.batch_id, log.temperature)
        )
        conn.commit()
        cur.close()
        return {"status": "success", "message": "Temperature logged successfully"}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()
        
@app.post("/sensor/batch")
def receive_batch_temperature_data(batch: BatchTelemetry):
        """Receives all 10 cooler readings simultaneously and commits them in one transaction."""
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Database connection failed")
        try:
            cur = conn.cursor()
            for log in batch.readings:
                cur.execute(
                    "INSERT INTO temperature_logs (batch_id, recorded_temperature) VALUES (%s, %s)",
                    (log.batch_id, log.temperature)
                )
            conn.commit()  # All 10 rows committed to PostgreSQL at the exact same microsecond!
            cur.close()
            return {"status": "success", "count": len(batch.readings)}
        except Exception as e:
            conn.rollback()
            raise HTTPException(status_code=400, detail=str(e))
        finally:
            conn.close()

@app.get("/shipment/{batch_id}/status")
def check_shipment_status(batch_id: str):
    """Used by the Nurse Scanner App to check if a batch is safe."""
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            """
            SELECT v.batch_id, v.status, m.name as medicine_name,
                   m.min_temp_celsius, m.max_temp_celsius,
                   o.name as origin_name, d.name as destination_name,
                   (SELECT recorded_temperature FROM temperature_logs 
                    WHERE batch_id = v.batch_id 
                    ORDER BY recorded_at DESC LIMIT 1) as current_temperature
            FROM vaccine_batches v
            JOIN medicine_catalogue m ON v.medicine_id = m.medicine_id
            JOIN facilities o ON v.origin_id = o.facility_id
            JOIN facilities d ON v.destination_id = d.facility_id
            WHERE v.batch_id = %s
            """, 
            (batch_id,)
        )
        result = cur.fetchone()
        cur.close()
        
        if result:
            return result
        else:
            raise HTTPException(status_code=404, detail="Batch not found")
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()

@app.get("/shipments")
def get_all_shipments():
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("""
            SELECT v.batch_id as id, m.name as product, f.name as destination, v.status,
                   m.min_temp_celsius, m.max_temp_celsius,
                   COALESCE((SELECT recorded_temperature FROM temperature_logs 
                    WHERE batch_id = v.batch_id 
                    ORDER BY recorded_at DESC LIMIT 1), 0.0) as temperature
            FROM vaccine_batches v
            JOIN medicine_catalogue m ON v.medicine_id = m.medicine_id
            JOIN facilities f ON v.destination_id = f.facility_id
            ORDER BY v.batch_id ASC
        """)
        shipments = cur.fetchall()
        cur.close()
        return shipments
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()

@app.get("/alerts")
def get_recent_alerts():
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        # Find shipments that are SPOILED and their last temperature
        cur.execute("""
            SELECT v.batch_id as shipment, 
                   COALESCE((SELECT recorded_temperature FROM temperature_logs 
                    WHERE batch_id = v.batch_id 
                    ORDER BY recorded_at DESC LIMIT 1), 0.0) as temperature,
                   (SELECT to_char(recorded_at, 'HH24:MI') FROM temperature_logs 
                    WHERE batch_id = v.batch_id 
                    ORDER BY recorded_at DESC LIMIT 1) as time
            FROM vaccine_batches v
            WHERE v.status = 'SPOILED'
        """)
        alerts = cur.fetchall()
        cur.close()
        
        formatted_alerts = []
        for alert in alerts:
            formatted_alerts.append({
                "time": alert["time"],
                "message": "Temperature exceeded safe range (Trigger activated)",
                "shipment": alert["shipment"],
                "temperature": f"{alert['temperature']}°C",
                "severity": "Critical",
                "status": "Active"
            })
        return formatted_alerts
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()

@app.get("/stats")
def get_dashboard_stats(batch_id: str = "BATCH-RABIES-01"):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("SELECT COUNT(*) as total FROM vaccine_batches WHERE status = 'SAFE'")
        active = cur.fetchone()["total"]
        
        cur.execute("SELECT COUNT(*) as total FROM vaccine_batches WHERE status = 'SPOILED'")
        alerts = cur.fetchone()["total"]
        
        cur.execute(
            "SELECT MIN(recorded_temperature) as min_temp, MAX(recorded_temperature) as max_temp FROM temperature_logs WHERE batch_id = %s",
            (batch_id,)
        )
        temps = cur.fetchone()
        
        cur.close()
        return {
            "active_shipments": active,
            "active_alerts": alerts,
            "min_temp": temps["min_temp"] if temps and temps["min_temp"] is not None else 0.0,
            "max_temp": temps["max_temp"] if temps and temps["max_temp"] is not None else 0.0
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()

from pydantic import BaseModel
class ErrorLog(BaseModel):
    message: str
    source: str
    lineno: int
    colno: int
    error: str

@app.post("/log_error")
def log_client_error(log: ErrorLog):
    with open("client_errors.txt", "a") as f:
        f.write(f"ERROR: {log.message} at {log.source}:{log.lineno}:{log.colno} - {log.error}\n")
    return {"status": "logged"}

@app.get("/analytics")
def get_analytics(batch_id: str = "BATCH-RABIES-01"):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        # Get monitored shipments count
        cur.execute("SELECT COUNT(*) as total FROM vaccine_batches")
        shipments = cur.fetchone()["total"]
        
        # Get total anomalies (SPOILED)
        cur.execute("SELECT COUNT(*) as total FROM vaccine_batches WHERE status = 'SPOILED'")
        anomalies = cur.fetchone()["total"]
        
        # Get history for the requested batch (defaults to BATCH-POLIO-001)
        cur.execute("SELECT recorded_temperature FROM temperature_logs WHERE batch_id = %s ORDER BY recorded_at DESC LIMIT 15", (batch_id,))
        rows = cur.fetchall()
        rows.reverse()
        
        if rows:
            history = [r["recorded_temperature"] for r in rows]
        else:
            history = [5.8] * 15
            
        avg_temp = sum(history) / len(history) if history else 0
        max_temp = max(history) if history else 0
        
        safe_count = sum(1 for temp in history if 2.0 <= temp <= 8.0)
        safe_time = f"{int((safe_count / len(history)) * 100)}%" if history else "100%"
        
        return {
            "avg_temp": avg_temp,
            "max_temp": max_temp,
            "anomalies": anomalies,
            "safe_time": safe_time,
            "history": history,
            "uptime": "99.9%",
            "monitored_shipments": shipments
        }
    finally:
        conn.close()


# =====================================================================
# CLOUD TELEMETRY ENGINE (Auto-streams when deployed on Cloud / Render)
# =====================================================================
AUTO_COOLERS = [
    {"batch_id": "BATCH-RABIES-01",  "temps": [4.5, 4.6, 4.5, 4.7, 4.6, 4.8, 4.7, 4.6, 4.5, 4.6]},
    {"batch_id": "BATCH-POLIO-02",   "temps": [5.5, 6.0, 6.5, 7.2, 7.8, 8.4, 9.2, 10.5, 11.8, 12.5]},
    {"batch_id": "BATCH-HEPB-03",    "temps": [3.5, 2.8, 2.2, 1.8, 1.2, 0.5, -0.2, -0.8, -1.2, -1.5]},
    {"batch_id": "BATCH-INSULIN-04", "temps": [4.8, 4.9, 5.0, 5.1, 5.0, 4.9, 5.0, 5.1, 5.0, 4.9]},
    {"batch_id": "BATCH-TETANUS-05", "temps": [4.2, 4.3, 4.1, 4.4, 4.2, 4.3, 4.5, 4.2, 4.1, 4.3]},
    {"batch_id": "BATCH-BCG-06",     "temps": [4.0, 4.1, 4.2, 4.0, 4.1, 4.3, 4.2, 4.1, 4.0, 4.2]},
    {"batch_id": "BATCH-MR-07",      "temps": [4.6, 4.7, 4.8, 4.6, 4.5, 4.7, 4.8, 4.6, 4.5, 4.7]},
    {"batch_id": "BATCH-ROTA-08",    "temps": [5.1, 5.2, 5.0, 5.3, 5.1, 5.2, 5.0, 5.2, 5.1, 5.3]},
    {"batch_id": "BATCH-VARICELLA-09","temps": [-20.5, -20.2, -19.8, -20.4, -20.1, -19.9, -20.3, -20.0, -20.2, -20.1]},
    {"batch_id": "BATCH-COVID-10",   "temps": [-73.2, -72.8, -72.5, -73.0, -72.6, -72.9, -73.1, -72.7, -72.8, -73.0]}
]

is_simulation_running = False

async def cloud_telemetry_loop():
    global is_simulation_running
    if is_simulation_running:
        return
    is_simulation_running = True
    try:
        total = len(AUTO_COOLERS[0]["temps"])
        # Play exactly 1 delivery journey (10 steps = 30s) then stop at destination
        for step in range(total):
            conn = get_db_connection()
            if conn:
                cur = conn.cursor()
                for c in AUTO_COOLERS:
                    cur.execute(
                        "INSERT INTO temperature_logs (batch_id, recorded_temperature) VALUES (%s, %s)",
                        (c["batch_id"], c["temps"][step])
                    )
                conn.commit()
                cur.close()
                conn.close()
            await asyncio.sleep(3)
        print("Cloud delivery journey completed (1 cycle). Fleet arrived at destination clinic.")
    except Exception as e:
        print(f"Cloud telemetry stream error: {e}")
    finally:
        is_simulation_running = False

@app.get("/reset")
async def reset_demo_fleet():
    """Resets all batches to SAFE, clears old logs, and launches a fresh 1-cycle delivery journey."""
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cur = conn.cursor()
        cur.execute("UPDATE vaccine_batches SET status = 'SAFE';")
        cur.execute("TRUNCATE TABLE temperature_logs RESTART IDENTITY CASCADE;")
        conn.commit()
        cur.close()
        conn.close()
        # Launch a fresh journey
        asyncio.create_task(cloud_telemetry_loop())
        return {"status": "success", "message": "All 10 coolers reset to SAFE! New delivery journey initiated."}
    except Exception as e:
        if conn:
            conn.rollback()
            conn.close()
        raise HTTPException(status_code=500, detail=str(e))

@app.on_event("startup")
async def start_background_simulation():
    # Runs 1 delivery cycle on cloud startup
    if os.environ.get("DATABASE_URL"):
        asyncio.create_task(cloud_telemetry_loop())


