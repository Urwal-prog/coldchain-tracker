import psycopg2
from database import get_db_connection

RESET_SQL = """
-- 1. Clean old telemetry and batches
TRUNCATE TABLE temperature_logs RESTART IDENTITY CASCADE;
TRUNCATE TABLE vaccine_batches RESTART IDENTITY CASCADE;

-- 2. Configure 10 Authentic Vaccines & Safe Ranges
INSERT INTO medicine_catalogue (medicine_id, name, min_temp_celsius, max_temp_celsius)
VALUES 
    (1,  'Anti-Rabies Vaccine (ARV)',        2.0,   8.0),
    (2,  'Oral Polio Vaccine (bOPV)',        2.0,   8.0),
    (3,  'Hepatitis B (Birth Dose)',         2.0,   8.0),
    (4,  'Human Regular Insulin',            2.0,   8.0),
    (5,  'Tetanus Toxoid (Td)',              2.0,   8.0),
    (6,  'BCG (Tuberculosis)',               2.0,   8.0),
    (7,  'Measles-Rubella (MR)',             2.0,   8.0),
    (8,  'Rotavirus Oral Vaccine',           2.0,   8.0),
    (9,  'Varicella (Frozen Vaccine)',     -25.0, -15.0),
    (10, 'Comirnaty mRNA (Ultra-Cold)',     -80.0, -60.0)
ON CONFLICT (medicine_id) DO UPDATE 
SET name = EXCLUDED.name, 
    min_temp_celsius = EXCLUDED.min_temp_celsius, 
    max_temp_celsius = EXCLUDED.max_temp_celsius;

-- 3. Register 10 Active Coolers (Initial State: SAFE)
INSERT INTO vaccine_batches (batch_id, medicine_id, origin_id, destination_id, status)
VALUES 
    ('BATCH-RABIES-01',    1,  1, 2, 'SAFE'),
    ('BATCH-POLIO-02',     2,  1, 2, 'SAFE'),
    ('BATCH-HEPB-03',      3,  1, 2, 'SAFE'),
    ('BATCH-INSULIN-04',   4,  1, 2, 'SAFE'),
    ('BATCH-TETANUS-05',   5,  1, 2, 'SAFE'),
    ('BATCH-BCG-06',       6,  1, 2, 'SAFE'),
    ('BATCH-MR-07',        7,  1, 2, 'SAFE'),
    ('BATCH-ROTA-08',      8,  1, 2, 'SAFE'),
    ('BATCH-VARICELLA-09', 9,  1, 2, 'SAFE'),
    ('BATCH-COVID-10',     10, 1, 2, 'SAFE');

-- 4. Two-Sided Database Safety Trigger (Heat & Freeze)
CREATE OR REPLACE FUNCTION check_temperature_safety()
RETURNS TRIGGER AS $$
DECLARE
    v_min_temp NUMERIC;
    v_max_temp NUMERIC;
BEGIN
    SELECT mc.min_temp_celsius, mc.max_temp_celsius 
    INTO v_min_temp, v_max_temp
    FROM vaccine_batches vb
    JOIN medicine_catalogue mc ON vb.medicine_id = mc.medicine_id
    WHERE vb.batch_id = NEW.batch_id;

    IF NEW.recorded_temperature < v_min_temp OR NEW.recorded_temperature > v_max_temp THEN
        UPDATE vaccine_batches
        SET status = 'SPOILED'
        WHERE batch_id = NEW.batch_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_temperature ON temperature_logs;
CREATE TRIGGER trg_check_temperature
AFTER INSERT ON temperature_logs
FOR EACH ROW
EXECUTE FUNCTION check_temperature_safety();
"""

def reset_database():
    print("Connecting to PostgreSQL 'coldchain_db'...")
    conn = get_db_connection()
    if not conn:
        print("[ERROR] Could not connect to PostgreSQL. Is the PostgreSQL service running?")
        return False

    try:
        cur = conn.cursor()
        print("Executing reset sequence:")
        print("  • Cleared temperature logs & reset primary keys")
        print("  • Verified 10 vaccines in medicine_catalogue")
        print("  • Initialized 10 vaccine coolers to SAFE state")
        print("  • Attached two-sided safety trigger (Heat + Freeze)")

        cur.execute(RESET_SQL)
        conn.commit()
        cur.close()
        print("\n[SUCCESS] Database reset completed successfully!")
        return True
    except Exception as e:
        conn.rollback()
        print(f"\n[ERROR] Database reset failed: {e}")
        return False
    finally:
        conn.close()

if __name__ == "__main__":
    reset_database()
