# Use a slim Python image
FROM python:3.12-slim

# Install system dependencies required for ML libraries and PostgreSQL
RUN apt-get update && apt-get install -y \
    libpq-dev \
    gcc \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy ML Dependencies
COPY requirements.txt .

# Upgrade pip first, then install requirements
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy ML Script
COPY ml_predictor.py .

# Use -u for unbuffered output so we see the prints in Docker logs
CMD ["python", "-u", "ml_predictor.py"]