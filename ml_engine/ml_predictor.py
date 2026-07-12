import time
import psycopg2
import pandas as pd
import numpy as np
from sklearn.linear_model import LinearRegression
import os

DB_CONFIG = {
    "dbname": "postgres", "user": "postgres", "password": "Raja@333",
    "host": os.environ.get("DB_HOST", "localhost"), "port": "5432"
}

# ==========================================
# 1. TRAIN THE AI MODEL
# ==========================================
# Synthetic training data representing our fleet's historical degradation
# Features (X): [Current Health %, Average Speed, Harsh Braking Events]
# Target (y): [Estimated Days to Failure]
X_train = np.array([
    [100, 40, 0], [90, 50, 2], [80, 55, 5], [70, 60, 10], 
    [60, 65, 15], [50, 70, 20], [40, 75, 25], [30, 80, 30], 
    [20, 85, 40], [10, 90, 50]
])
y_train = np.array([300, 260, 220, 180, 140, 110, 80, 50, 20, 5])

print("🤖 Initializing Machine Learning Engine...")
model = LinearRegression()
model.fit(X_train, y_train)
print(f"✅ Model Trained. AI Confidence (R^2 Score): {model.score(X_train, y_train):.2f}")

# ==========================================
# 2. CONTINUOUS PREDICTION LOOP
# ==========================================
def run_predictions():
    try:
        conn = psycopg2.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        # Inject new AI forecast columns into the database schema
        cursor.execute("ALTER TABLE vehicle_health ADD COLUMN IF NOT EXISTS predicted_brake_days INT;")
        cursor.execute("ALTER TABLE vehicle_health ADD COLUMN IF NOT EXISTS predicted_tire_days INT;")
        conn.commit()
        
        print("📊 Fetching live fleet health & telemetry data...")
        
        # Cross-reference current health with telemetry speed and safety events
        cursor.execute("""
            SELECT v.vehicle_id, h.brake_pad_pct, h.tire_wear_pct,
                   COALESCE((SELECT AVG(speed_kmh) FROM telemetry_history t WHERE t.vehicle_id = v.vehicle_id), 50) as avg_speed,
                   (SELECT COUNT(*) FROM safety_events s WHERE s.vehicle_id = v.vehicle_id AND s.event_type = 'HARSH_BRAKING') as braking_events
            FROM vehicles v
            JOIN vehicle_health h ON v.vehicle_id = h.vehicle_id
        """)
        
        rows = cursor.fetchall()
        
        for row in rows:
            vehicle_id, brake_pct, tire_pct, avg_speed, braking_events = row
            
            # Predict Brake Life
            features_brake = np.array([[brake_pct, avg_speed, braking_events]])
            pred_brake = max(0, int(model.predict(features_brake)[0]))
            
            # Predict Tire Life (Tires aren't as affected by harsh braking, so we halve that feature weight)
            features_tire = np.array([[tire_pct, avg_speed, braking_events * 0.5]])
            pred_tire = max(0, int(model.predict(features_tire)[0]))
            
            # Save AI Forecasts back to DB
            cursor.execute("""
                UPDATE vehicle_health 
                SET predicted_brake_days = %s, predicted_tire_days = %s, last_updated = CURRENT_TIMESTAMP 
                WHERE vehicle_id = %s
            """, (pred_brake, pred_tire, vehicle_id))
            
        conn.commit()
        print(f"🎯 Forecast complete: AI Predictions updated for {len(rows)} active vehicles.")
        
    except Exception as e:
        print(f"🚨 ML Engine Error: {e}")
    finally:
        if 'cursor' in locals() and cursor: cursor.close()
        if 'conn' in locals() and conn: conn.close()

if __name__ == "__main__":
    # Run the AI forecasting loop continuously
    while True:
        run_predictions()
        time.sleep(30) # Recalculate every 30 seconds