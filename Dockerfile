# Use a slim Python image
FROM python:3.12-slim

# Install system dependencies required for psycopg2 (PostgreSQL driver)
RUN apt-get update && apt-get install -y \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Set the working directory
WORKDIR /app

# Copy requirements file (You will need to create a requirements.txt with: psycopg2-binary, redis)
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy the simulation scripts
COPY fleet_simulator.py .
COPY db_seeder.py .

# Command to run the simulator
CMD ["python", "fleet_simulator.py"]