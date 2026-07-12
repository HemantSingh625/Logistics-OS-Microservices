-- ==========================================
-- 1. IDENTITY & ACCESS MANAGEMENT (IAM)
-- ==========================================
CREATE TABLE IF NOT EXISTS system_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('SUPER_ADMIN', 'FLEET_MANAGER', 'DISPATCHER')),
    department VARCHAR(50)
);

-- Seed our 3 security test accounts
INSERT INTO system_users (username, role, department) VALUES 
('admin_raja', 'SUPER_ADMIN', 'IT_INFRASTRUCTURE'),
('manager_ops', 'FLEET_MANAGER', 'OPERATIONS'),
('dispatcher_01', 'DISPATCHER', 'LOGISTICS_CONTROL')
ON CONFLICT DO NOTHING;

-- ==========================================
-- 2. CORE LOGISTICS & VEHICLES
-- ==========================================
CREATE TABLE IF NOT EXISTS vehicles (
    vehicle_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    capacity_kg INT DEFAULT 1000,
    status VARCHAR(20) DEFAULT 'EN_ROUTE',
    driver_name VARCHAR(100),
    owner_company VARCHAR(100),
    contact_phone VARCHAR(20),
    cargo_manifest JSONB -- Stores the dynamic checklist items
);

-- Insert 50 dummy vehicles with realistic Driver, Company names, and a Cargo Manifest
INSERT INTO vehicles (vehicle_id, license_plate, driver_name, owner_company, contact_phone, cargo_manifest)
SELECT 
    gen_random_uuid(), 
    'MH-04-DEMO-' || seq, 
    'Driver ' || (seq % 100), 
    CASE WHEN (seq % 2 = 0) THEN 'Alpha Transport Logistics' ELSE 'Omega Freight Solutions' END, 
    '+91-98765' || (seq * 11),
    '{"items": ["Electronics Pallets", "Auto Parts"], "total_weight_kg": 850, "sealed": true, "manager_signoff": "Approved"}'::jsonb
FROM generate_series(1000, 1049) AS seq
ON CONFLICT DO NOTHING;

-- ==========================================
-- 3. BIG DATA TELEMETRY (TimescaleDB)
-- ==========================================
CREATE TABLE IF NOT EXISTS telemetry_history (
    time TIMESTAMPTZ NOT NULL,
    vehicle_id UUID NOT NULL,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    speed_kmh DOUBLE PRECISION,
    fuel_percent DOUBLE PRECISION,
    status VARCHAR(50)
);

-- Convert to a TimescaleDB Hypertable
SELECT create_hypertable('telemetry_history', by_range('time', INTERVAL '1 day'), if_not_exists => TRUE);

-- ==========================================
-- 4. CEP & FINANCIAL LOGGING
-- ==========================================
CREATE TABLE IF NOT EXISTS anomaly_logs (
    id SERIAL PRIMARY KEY,
    vehicle_id UUID NOT NULL,
    anomaly_type VARCHAR(50) NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    duration_seconds INT NOT NULL,
    resolved_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fuel_bills (
    id SERIAL PRIMARY KEY,
    vehicle_id UUID NOT NULL,
    liters_filled DOUBLE PRECISION NOT NULL,
    total_cost_inr DOUBLE PRECISION NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 5. RELATIONAL SUPPLY CHAIN
-- ==========================================
CREATE TABLE IF NOT EXISTS warehouses (
    id SERIAL PRIMARY KEY, 
    name VARCHAR(100) UNIQUE NOT NULL, 
    lat DOUBLE PRECISION, 
    lng DOUBLE PRECISION
);

-- Seed physical warehouse locations in Mumbai
INSERT INTO warehouses (name, lat, lng) VALUES 
('Andheri Hub', 19.1136, 72.8697), 
('Bandra Terminal', 19.0596, 72.8295), 
('Navi Mumbai Depot', 19.0330, 73.0297), 
('Thane Central', 19.2183, 72.9781)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS shipments (
    shipment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id UUID REFERENCES vehicles(vehicle_id),
    origin_warehouse VARCHAR(100),
    dest_warehouse VARCHAR(100),
    cargo_type VARCHAR(100),
    weight_kg INT,
    status VARCHAR(50) DEFAULT 'IN_TRANSIT'
);

-- ==========================================
-- 6. PREDICTIVE MAINTENANCE & TELEMATICS
-- ==========================================
CREATE TABLE IF NOT EXISTS vehicle_health (
    vehicle_id UUID PRIMARY KEY REFERENCES vehicles(vehicle_id),
    tire_wear_pct DOUBLE PRECISION DEFAULT 100.0,
    brake_pad_pct DOUBLE PRECISION DEFAULT 100.0,
    oil_life_pct DOUBLE PRECISION DEFAULT 100.0,
    last_updated TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS safety_events (
    id SERIAL PRIMARY KEY,
    vehicle_id UUID NOT NULL,
    event_type VARCHAR(50) NOT NULL, -- e.g., 'HARSH_BRAKING', 'OVERSPEEDING'
    severity VARCHAR(20) NOT NULL,   -- 'LOW', 'MEDIUM', 'HIGH'
    speed_at_event DOUBLE PRECISION,
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
-- ==========================================
-- 7. PRODUCTION OPTIMIZATION & INDEXING
-- ==========================================

-- Speed up frontend queries for specific trucks
CREATE INDEX IF NOT EXISTS idx_anomaly_vehicle_time ON anomaly_logs (vehicle_id, resolved_at DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_vehicle_time ON fuel_bills (vehicle_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_safety_vehicle_time ON safety_events (vehicle_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments (status);

-- ==========================================
-- 8. DATA RETENTION POLICY
-- ==========================================
-- Automatically drop raw telemetry data older than 30 days to save disk space
SELECT add_retention_policy('telemetry_history', INTERVAL '30 days');