-- ==========================================
-- LAST-MILE COLD-CHAIN TRACKER
-- PostgreSQL Database Schema & Triggers
-- ==========================================

-- 1. ENUM TYPES
-- Defines specific allowed values for statuses to ensure data integrity
CREATE TYPE batch_status AS ENUM ('SAFE', 'SPOILED', 'DELIVERED');
CREATE TYPE facility_type AS ENUM ('CENTRAL_HOSPITAL', 'REGIONAL_CLINIC', 'VILLAGE_PHC');

-- 2. TABLES

-- Stores the rules for different medicines
CREATE TABLE medicine_catalogue (
    medicine_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    min_temp_celsius DECIMAL(5,2) NOT NULL,
    max_temp_celsius DECIMAL(5,2) NOT NULL,
    description TEXT
);

-- Stores locations (hospitals and clinics)
CREATE TABLE facilities (
    facility_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    type facility_type NOT NULL,
    location_address TEXT
);

-- Tracks a specific box of medicine currently on the road
CREATE TABLE vaccine_batches (
    batch_id VARCHAR(50) PRIMARY KEY, -- e.g., 'BATCH-CV19-001'
    medicine_id INTEGER REFERENCES medicine_catalogue(medicine_id),
    origin_id INTEGER REFERENCES facilities(facility_id),
    destination_id INTEGER REFERENCES facilities(facility_id),
    status batch_status DEFAULT 'SAFE',
    dispatch_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- The high-volume table that stores sensor readings every minute
CREATE TABLE temperature_logs (
    log_id SERIAL PRIMARY KEY,
    batch_id VARCHAR(50) REFERENCES vaccine_batches(batch_id),
    recorded_temperature DECIMAL(5,2) NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 3. THE "MAGIC" TRIGGERS (DBMS FOCUS)
-- ==========================================

-- A function that runs automatically to check if a temperature is out of bounds
CREATE OR REPLACE FUNCTION check_temperature_violation()
RETURNS TRIGGER AS $$
DECLARE
    allowed_min DECIMAL(5,2);
    allowed_max DECIMAL(5,2);
BEGIN
    -- 1. Find the allowed temperature range for the medicine in this specific batch
    SELECT m.min_temp_celsius, m.max_temp_celsius 
    INTO allowed_min, allowed_max
    FROM vaccine_batches b
    JOIN medicine_catalogue m ON b.medicine_id = m.medicine_id
    WHERE b.batch_id = NEW.batch_id;

    -- 2. Check if the new temperature reading violates the rules
    IF NEW.recorded_temperature < allowed_min OR NEW.recorded_temperature > allowed_max THEN
        -- 3. If violated, automatically lock the batch by marking it SPOILED
        UPDATE vaccine_batches 
        SET status = 'SPOILED' 
        WHERE batch_id = NEW.batch_id;
        
        -- Note: We do NOT delete the bad reading. We keep it as proof of failure (Audit Trail).
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach the function to the temperature_logs table
CREATE TRIGGER trigger_temp_validation
AFTER INSERT ON temperature_logs
FOR EACH ROW
EXECUTE FUNCTION check_temperature_violation();

-- ==========================================
-- 4. INITIAL TEST DATA (Seed Data)
-- ==========================================
INSERT INTO medicine_catalogue (name, min_temp_celsius, max_temp_celsius) VALUES 
('Pfizer COVID-19 Vaccine', -80.00, -60.00),
('Polio Vaccine (OPV)', 2.00, 8.00),
('Insulin (Unopened)', 2.00, 8.00);

INSERT INTO facilities (name, type) VALUES 
('City General Hospital', 'CENTRAL_HOSPITAL'),
('Rural Health Clinic Sector 4', 'VILLAGE_PHC');
