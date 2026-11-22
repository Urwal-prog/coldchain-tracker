import os
import csv
import psycopg2
from database import get_db_connection

def import_real_dataset():
    csv_path = os.path.join(os.path.dirname(__file__), "..", "data", "coldchain_telemetry_dataset.csv")
    if not os.path.exists(csv_path):
        print(f"Dataset CSV not found at: {csv_path}")
        return False

    conn = get_db_connection()
    if not conn:
        print("Database connection failed. Ensure PostgreSQL service is running.")
        return False

    try:
        cur = conn.cursor()
        print("--- Step 1: Cleaning Old Telemetry Data ---")
        cur.execute("TRUNCATE TABLE alerts RESTART IDENTITY CASCADE;")
        cur.execute("TRUNCATE TABLE temperature_logs RESTART IDENTITY CASCADE;")
        cur.execute("TRUNCATE TABLE vaccine_batches RESTART IDENTITY CASCADE;")

        print("--- Step 2: Ensuring Facilities & Medicines ---")
        # Ensure standard facility entries
        cur.execute("""
            INSERT INTO facilities (facility_id, name, location, facility_type)
            VALUES 
                (1, 'Central Medical Depot', 'Mumbai Regional Hub', 'WAREHOUSE'),
                (2, 'Rural Health Clinic A', 'Nashik District', 'CLINIC'),
                (3, 'City General Hospital', 'Pune Urban Center', 'HOSPITAL'),
                (4, 'Emergency Medical Camp', 'Satara Sub-center', 'CAMP')
            ON CONFLICT (facility_id) DO UPDATE SET name = EXCLUDED.name;
        """)

        # Ensure standard medicine catalogue
        cur.execute("""
            INSERT INTO medicine_catalogue (medicine_id, name, min_temp_celsius, max_temp_celsius)
            VALUES 
                (1, 'Comirnaty mRNA Vaccine', -80.0, -60.0),
                (2, 'Oral Polio Vaccine', 2.0, 8.0),
                (3, 'Human Regular Insulin', 2.0, 8.0),
                (4, 'Hepatitis B Vaccine', 2.0, 8.0),
                (5, 'Tetanus Toxoid Vaccine', 2.0, 8.0)
            ON CONFLICT (medicine_id) DO UPDATE 
            SET name = EXCLUDED.name, 
                min_temp_celsius = EXCLUDED.min_temp_celsius, 
                max_temp_celsius = EXCLUDED.max_temp_celsius;
        """)

        print("--- Step 3: Registering Active Batches ---")
        batches = [
            ("BATCH-POLIO-001", 2, 1, 2, 'SAFE'),
            ("BATCH-INSULIN-202", 3, 1, 3, 'SAFE'),
            ("BATCH-HEPB-303", 4, 1, 2, 'SAFE'),
            ("BATCH-MMR-404", 2, 1, 3, 'SAFE'),
            ("BATCH-TETANUS-505", 5, 1, 4, 'SAFE')
        ]
        for b in batches:
            cur.execute(
                "INSERT INTO vaccine_batches (batch_id, medicine_id, origin_id, destination_id, status) VALUES (%s, %s, %s, %s, %s)",
                b
            )

        print("--- Step 4: Ingesting Real Historical Telemetry ---")
        inserted_count = 0
        with open(csv_path, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                batch_id = row['batch_id']
                temp = float(row['recorded_temperature'])
                timestamp = row['timestamp']

                # For BATCH-POLIO-001, seed the first 14 normal points into DB history.
                # The subsequent readings (including the failure spike) are streamed live by simulator.py!
                if batch_id == 'BATCH-POLIO-001' and temp > 6.8:
                    continue

                cur.execute(
                    "INSERT INTO temperature_logs (batch_id, recorded_temperature, recorded_at) VALUES (%s, %s, %s)",
                    (batch_id, temp, timestamp)
                )
                inserted_count += 1

        conn.commit()
        cur.close()
        print(f"SUCCESS: Ingested {inserted_count} real-world sensor logs into PostgreSQL.")
        return True

    except Exception as e:
        conn.rollback()
        print(f"ERROR: Dataset ingestion failed: {e}")
        return False
    finally:
        conn.close()

if __name__ == "__main__":
    import_real_dataset()
