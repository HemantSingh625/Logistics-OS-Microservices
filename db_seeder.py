import psycopg2
import random

# Database connection details
DB_CONFIG = {
    "dbname": "postgres",
    "user": "postgres",
    "password": "Raja@333", # <-- Change this to your pgAdmin password
    "host": "localhost",
    "port": "5432"
}

def seed_vehicles():
    try:
        # Connect to your PostgreSQL database
        conn = psycopg2.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        print("Connected to PostgreSQL successfully.")
        
        # Insert 50 vehicles
        for i in range(1, 51):
            license_plate = f"MH04-AB-{random.randint(1000, 9999)}"
            capacity = random.choice([500, 1000, 1500, 2000]) # kg
            
            # Using ON CONFLICT to avoid errors if you run this script twice
            insert_query = """
                INSERT INTO vehicles (license_plate, capacity_kg, status)
                VALUES (%s, %s, 'EN_ROUTE')
                ON CONFLICT (license_plate) DO NOTHING;
            """
            cursor.execute(insert_query, (license_plate, capacity))
            
        conn.commit()
        print("Successfully seeded 50 vehicles into the database!")
        
    except Exception as e:
        print(f"Error: {e}")
    finally:
        if conn:
            cursor.close()
            conn.close()

if __name__ == "__main__":
    seed_vehicles()