import os
import asyncio
import hmac
import hashlib
import json
import base64
import time
from typing import List
from fastapi import FastAPI, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from database import get_db_connection
from psycopg2.extras import RealDictCursor

app = FastAPI(title="Last-Mile Cold-Chain API", description="API for tracking vaccine temperatures.")

# Security API Token for IoT Ingestion & Fleet Reset
COLDCHAIN_API_KEY = os.environ.get("COLDCHAIN_API_KEY", "COLDCHAIN_SECURE_2026")

def verify_api_key(x_api_key: str = Header(default="")):
    """Validates secret device/admin key on sensitive endpoints."""
    if x_api_key != COLDCHAIN_API_KEY:
        raise HTTPException(
            status_code=403, 
            detail="Forbidden: Invalid or missing x-api-key security header."
        )

# =====================================================================
# CRYPTOGRAPHIC AUTHENTICATION & TOKEN SECURITY
# =====================================================================
JWT_SECRET = os.environ.get("JWT_SECRET", "COLDCHAIN_SUPER_SECRET_SIGNING_KEY_2026")

STAFF_ACCOUNTS = {
    "Urwal": {
        "hash": hashlib.sha256(os.environ["OFFICER1"].encode()).hexdigest(),
        "name": "Urwal",
        "role": "HEAD"
    },

    "Lavanya": {
        "hash": hashlib.sha256(os.environ["OFFICER2"].encode()).hexdigest(),
        "name": "Lavanya",
        "role": "HEAD"
    },

    "Anita": {
        "hash": hashlib.sha256(os.environ["NURSE1"].encode()).hexdigest(),
        "name": "Staff Nurse Anita",
        "role": "NURSE"
    },
    "WHO": {
        "hash": hashlib.sha256(os.environ["AUDIT1"].encode()).hexdigest(),
        "name": "Dr. K. Rao (WHO)",
        "role": "AUDITOR"
    }
}

def create_access_token(data: dict):
    payload = data.copy()
    payload["exp"] = int(time.time()) + 7200  # Valid for 2 hours
    payload_bytes = json.dumps(payload, separators=(',', ':')).encode('utf-8')
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode('utf-8').rstrip('=')
    signature = hmac.new(JWT_SECRET.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{signature}"

DASHBOARD_ROLES = ("HEAD", "LOGISTICS_HEAD", "AUDITOR")
VERIFICATION_ROLES = ("HEAD", "LOGISTICS_HEAD", "AUDITOR", "NURSE")

def verify_user_token(authorization: str = Header(default=""), allowed_roles: tuple = None):
    """Security Guard: Blocks any request lacking a valid signed bearer token or required role."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized: Access token missing or invalid.")
    
    token = authorization.split("Bearer ")[1].strip()
    try:
        parts = token.split(".")
        if len(parts) != 2:
            raise HTTPException(status_code=401, detail="Malformed security token.")
        
        payload_b64, signature = parts[0], parts[1]
        expected_sig = hmac.new(JWT_SECRET.encode('utf-8'), payload_b64.encode('utf-8'), hashlib.sha256).hexdigest()
        
        if not hmac.compare_digest(signature, expected_sig):
            raise HTTPException(status_code=401, detail="Invalid token signature.")
        
        padded = payload_b64 + '=' * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode('utf-8'))
        
        if payload.get("exp", 0) < int(time.time()):
            raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Unauthorized access token.")

    if allowed_roles and payload.get("role") not in allowed_roles:
        raise HTTPException(status_code=403, detail="Forbidden: Insufficient role permissions for this resource.")

    return payload

# Hardened CORS Policy
ALLOWED_ORIGINS = [
    "http://localhost",
    "http://localhost:5500",
    "http://localhost:8000",
    "http://127.0.0.1",
    "http://127.0.0.1:5500",
    "http://127.0.0.1:8000",
    "https://coldchain-tracker-1-4kr4.onrender.com",
    "https://coldchain-tracker-3k66.onrender.com",
    "null"  # Required for local file:// execution
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.onrender\.com|file://.*",
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# OWASP Recommended Security Response Headers
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

# --- Pydantic Models for Data Validation ---
class LoginRequest(BaseModel):
    username: str
    password: str

class TemperatureLog(BaseModel):
    batch_id: str
    temperature: float

class BatchTelemetry(BaseModel):
    readings: List[TemperatureLog] 

class BatchRegistration(BaseModel):
    batch_id: str
    medicine_id: int
    origin_id: int
    destination_id: int

class ErrorLog(BaseModel):
    message: str
    source: str
    lineno: int
    colno: int
    error: str

# --- API Endpoints ---

@app.get("/")
def read_root():
    return {"message": "Cold-Chain Tracker API is running."}

@app.post("/auth/login")
def login_for_access_token(credentials: LoginRequest):
    """Authenticates staff with exact case-sensitive username matching and hashed password check."""
    username = credentials.username.strip()
    user = STAFF_ACCOUNTS.get(username)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid staff credentials.")

    typed_hash = hashlib.sha256(credentials.password.encode('utf-8')).hexdigest()
    if not hmac.compare_digest(typed_hash, user["hash"]):
        raise HTTPException(status_code=401, detail="Invalid staff credentials.")

    token = create_access_token({"sub": username, "role": user["role"], "name": user["name"]})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"name": user["name"], "role": user["role"]}
    }

@app.post("/sensor/data")
def receive_temperature_data(log: TemperatureLog, x_api_key: str = Header(default="")):
    """Receives data from the IoT Simulator and saves it to the DB."""
    verify_api_key(x_api_key)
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
def receive_batch_temperature_data(batch: BatchTelemetry, x_api_key: str = Header(default="")):
        """Receives all 10 cooler readings simultaneously and commits them in one transaction."""
        verify_api_key(x_api_key)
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
def check_shipment_status(batch_id: str, authorization: str = Header(default="")):
    """Used by the Nurse Verification Portal to check if a batch is safe."""
    verify_user_token(authorization, allowed_roles=VERIFICATION_ROLES)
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
def get_all_shipments(authorization: str = Header(default="")):
    verify_user_token(authorization, allowed_roles=DASHBOARD_ROLES)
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
def get_recent_alerts(authorization: str = Header(default="")):
    verify_user_token(authorization, allowed_roles=DASHBOARD_ROLES)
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
                "message": "Temperature went outside safe range (Batch locked)",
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
def get_dashboard_stats(batch_id: str = "BATCH-RABIES-01", authorization: str = Header(default="")):
    verify_user_token(authorization, allowed_roles=DASHBOARD_ROLES)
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
def get_analytics(batch_id: str = "BATCH-RABIES-01", authorization: str = Header(default="")):
    verify_user_token(authorization, allowed_roles=DASHBOARD_ROLES)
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
async def reset_demo_fleet(x_api_key: str = Header(default="")):
    """Resets all batches to SAFE, clears old logs, and launches a fresh 1-cycle delivery journey."""
    verify_api_key(x_api_key)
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


