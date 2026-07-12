import psycopg2
import math
import logging
from datetime import datetime, timezone, timedelta
import redis
import json
import time
import os
import random
import uuid

# ==========================================
# 1. ENTERPRISE LOGGING SETUP
# ==========================================
logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger(__name__)

# ==========================================
# 2. CONFIGURATION
# ==========================================
db_host = os.environ.get("DB_HOST", "localhost")
DB_CONFIG = {"dbname": "postgres", "user": "postgres", "password": "Raja@333", "host": db_host, "port": "5432"}
REDIS_URL = "rediss://default:gQAAAAAAAl7FAAIgcDE5ZDY4N2E3OTUxMmI0NzIyOGZiYjE2MWNiYjAxODE3ZQ@enabling-raven-155333.upstash.io:6379"

MUMBAI_LAT, MUMBAI_LNG, CITY_RADIUS_DEG = 19.1235, 72.9125, 0.05
WAREHOUSES = ["Andheri Hub", "Bandra Terminal", "Navi Mumbai Depot", "Thane Central"]
CARGO_TYPES = ["Electronics Pallets", "Pharmaceuticals (Refrigerated)", "Auto Parts", "FMCG Goods", "Textiles"]

# ==========================================
# 3. OBJECT-ORIENTED VEHICLE CLASS
# ==========================================
class Vehicle:
    def __init__(self, vehicle_id, license_plate, start_lat, start_lng):
        self.vehicle_id = str(vehicle_id)
        self.license_plate = license_plate
        self.lat, self.lng = start_lat, start_lng
        self.heading_degrees = random.uniform(0, 360)
        
        self.speed_kmh = 0.0
        self.fuel_level_percent = random.uniform(50.0, 100.0)
        self.anomaly_status = "NORMAL"
        
        # Health & Maintenance
        self.health = {"tires": random.uniform(80.0, 100.0), "brakes": random.uniform(70.0, 100.0), "oil": random.uniform(60.0, 100.0)}
        self.pending_safety_events = []
        
        self.consecutive_driving_seconds = random.randint(0, 3 * 3600)
        self.resting_time_remaining = 0
        
        # Route & Logistics
        self.source = random.choice(WAREHOUSES)
        self.dest = random.choice([w for w in WAREHOUSES if w != self.source])
        self.cargo = random.choice(CARGO_TYPES)
        self.total_distance_km = random.uniform(15.0, 75.0)
        self.distance_left_km = self.total_distance_km
        self.trip_start_time = time.time() - random.randint(1000, 7200)
        self.pending_fuel_bill = None
        self.refuel_timer = 0
        
        self.target_speed = 60.0
        self.is_active = True

    def update_state_machine(self):
        if self.anomaly_status == "REFUELING":
            if self.refuel_timer > 0:
                self.refuel_timer -= 1
                self.speed_kmh = 0.0
                return
            else:
                liters, cost = random.uniform(40.0, 80.0), 0
                cost = liters * 96.50
                self.fuel_level_percent = 100.0
                self.pending_fuel_bill = {"liters": round(liters, 2), "cost_inr": round(cost, 2)}
                self.anomaly_status = "NORMAL"

        if self.fuel_level_percent <= 10.0 and self.anomaly_status != "REST_STOP":
            self.anomaly_status = "REFUELING"
            self.refuel_timer = 15
            self.speed_kmh = 0.0
            return

        if self.fuel_level_percent <= 0.0:
            self.fuel_level_percent, self.speed_kmh, self.anomaly_status, self.is_active = 0.0, 0.0, "OUT_OF_FUEL", False
            return

        ist_time = datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)
        if (8 <= ist_time.hour < 11) or (17 <= ist_time.hour < 21):
            self.anomaly_status, self.speed_kmh = "PEAK_HOUR_RESTRICTION", 0.0
            return

        if self.resting_time_remaining > 0:
            self.resting_time_remaining -= 1
            self.anomaly_status, self.speed_kmh = "REST_STOP", 0.0
            return
            
        if self.consecutive_driving_seconds > (4 * 3600):
            self.resting_time_remaining, self.consecutive_driving_seconds, self.anomaly_status, self.speed_kmh = 1800, 0, "REST_STOP", 0.0
            return

        dist_to_center = math.sqrt((self.lat - MUMBAI_LAT)**2 + (self.lng - MUMBAI_LNG)**2)
        if dist_to_center < CITY_RADIUS_DEG:
            self.target_speed = 40.0
            if random.random() < 0.05:
                self.anomaly_status, self.target_speed = "TRAFFIC_JAM", 10.0
            else:
                self.anomaly_status = "NORMAL"
        else:
            self.target_speed, self.anomaly_status = 80.0, "NORMAL"
            
        if random.random() < 0.005: self.anomaly_status = "GPS_LOST"

    def move(self):
        if not self.is_active: return
        self.update_state_machine()
        if self.speed_kmh == 0.0 and self.anomaly_status in ["REST_STOP", "PEAK_HOUR_RESTRICTION", "OUT_OF_FUEL", "REFUELING"]: return

        old_speed = self.speed_kmh

        # Acceleration / Deceleration
        if self.speed_kmh < self.target_speed: self.speed_kmh += 2.0
        elif self.speed_kmh > self.target_speed: self.speed_kmh -= 2.0
        self.speed_kmh = max(0.0, min(self.speed_kmh, self.target_speed))

        # Driver Safety Detection
        speed_diff = old_speed - self.speed_kmh
        if speed_diff >= 15.0: # Harsh Braking!
            self.pending_safety_events.append({"type": "HARSH_BRAKING", "severity": "HIGH", "speed": old_speed})
            self.health["brakes"] = max(0.0, self.health["brakes"] - 0.2) # Burn brake pads
        
        if self.speed_kmh > 75.0:
            if random.random() < 0.1: # Don't spam, just sample overspeeding
                self.pending_safety_events.append({"type": "OVERSPEEDING", "severity": "MEDIUM", "speed": self.speed_kmh})

        if self.speed_kmh > 0:
            self.consecutive_driving_seconds += 1
            distance_covered_km = self.speed_kmh / 3600.0
            self.distance_left_km = max(0.0, self.distance_left_km - distance_covered_km)
            
            # Predictive Maintenance Wear & Tear
            self.health["tires"] = max(0.0, self.health["tires"] - (distance_covered_km * 0.005))
            self.health["oil"] = max(0.0, self.health["oil"] - (distance_covered_km * 0.002))
            
            # Destination Reached
            if self.distance_left_km <= 0.1:
                self.source, self.dest = self.dest, random.choice([w for w in WAREHOUSES if w != self.dest])
                self.cargo = random.choice(CARGO_TYPES)
                self.total_distance_km = random.uniform(15.0, 75.0)
                self.distance_left_km, self.trip_start_time = self.total_distance_km, time.time()
            
            # Fuel Math
            self.fuel_level_percent = max(0.0, self.fuel_level_percent - (0.001 * (self.speed_kmh / 40.0)))
            self.heading_degrees = (self.heading_degrees + random.uniform(-5, 5)) % 360
            speed_deg_per_sec = (self.speed_kmh / 3600) / 111.32
            rad = math.radians(self.heading_degrees)
            self.lat += speed_deg_per_sec * math.cos(rad)
            self.lng += speed_deg_per_sec * math.sin(rad)
            
            if not (19.00 < self.lat < 19.25): self.heading_degrees = (self.heading_degrees + 180) % 360
            if not (72.80 < self.lng < 73.05): self.heading_degrees = (self.heading_degrees + 180) % 360

    def get_telemetry_payload(self):
        time_elapsed_mins = (time.time() - self.trip_start_time) / 60.0
        eta_mins = (self.distance_left_km / max(1.0, self.speed_kmh)) * 60.0 if self.speed_kmh > 0 else 999.0

        payload = {
            "vehicle_id": self.vehicle_id,
            "license_plate": self.license_plate,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "location": {"lat": round(self.lat, 6), "lng": round(self.lng, 6)} if self.anomaly_status != "GPS_LOST" else None,
            "telemetry": {
                "speed_kmh": round(self.speed_kmh, 1),
                "fuel_percent": round(self.fuel_level_percent, 2),
                "heading": round(self.heading_degrees, 1),
                "status": self.anomaly_status
            },
            "route": {
                "source": self.source, "destination": self.dest, "cargo": self.cargo,
                "distance_left_km": round(self.distance_left_km, 1), "eta_minutes": round(eta_mins, 1), "time_elapsed_minutes": round(time_elapsed_mins, 1)
            },
            "health": {
                "tires": round(self.health["tires"], 2), "brakes": round(self.health["brakes"], 2), "oil": round(self.health["oil"], 2)
            }
        }
        
        if self.pending_fuel_bill:
            payload["fuel_bill"] = self.pending_fuel_bill
            self.pending_fuel_bill = None
            
        if self.pending_safety_events:
            payload["safety_events"] = self.pending_safety_events.copy()
            self.pending_safety_events.clear()
            
        return payload

def fetch_vehicles():
    try:
        conn = psycopg2.connect(**DB_CONFIG)
        cursor = conn.cursor()
        cursor.execute("SELECT vehicle_id, license_plate FROM vehicles LIMIT 50;")
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        return [Vehicle(r[0], r[1], MUMBAI_LAT + random.uniform(-0.05, 0.05), MUMBAI_LNG + random.uniform(-0.05, 0.05)) for r in rows]
    except Exception as e:
        logger.warning(f"Database offline. Running local generator.")
        return [Vehicle(uuid.uuid4(), f"OFFLINE-{1000+i}", MUMBAI_LAT + random.uniform(-0.05, 0.05), MUMBAI_LNG + random.uniform(-0.05, 0.05)) for i in range(50)]

def run_simulation():
    try:
        redis_client = redis.Redis.from_url(REDIS_URL, decode_responses=True)
        redis_client.ping()
    except Exception as e: return

    fleet = fetch_vehicles()
    if not fleet: return

    logger.info(f"Starting Mega-Simulation for {len(fleet)} vehicles...")

    while True:
        start_time = time.time()
        payloads = [v.get_telemetry_payload() for v in fleet if not v.move()] # trick to call move and append
        
        # Re-generating payloads properly (above was an inline hack attempt)
        payloads = []
        for v in fleet:
            v.move()
            payloads.append(v.get_telemetry_payload())

        redis_client.publish('vehicle_telemetry', json.dumps(payloads))
        time.sleep(max(0, 1.0 - (time.time() - start_time)))

if __name__ == "__main__":
    run_simulation()