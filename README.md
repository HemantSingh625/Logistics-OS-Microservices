PROJECT Logistics OS - Enterprise Fleet Tracking & Analytics

📌 Project Overview

A distributed, microservices-based enterprise logistics platform. Designed to simulate, track, store, and analyze a fleet of tens of thousands of delivery vehicles in real-time across Mumbai.

Target Scale: 10,000+ Vehicles | 1M+ Data Points per Hour

🏗️ Architecture & Tech Stack

Simulation Engine (Python): Python 3.12, psycopg2, redis, Waypoint Navigation Math

API Gateway & CEP Engine (Node.js): Express.js, Socket.io, ioredis, pg, Advanced AI Rule Engine

Machine Learning Microservice: Python, pandas, scikit-learn (Linear Regression), numpy

Message Broker: Upstash Cloud Redis (Pub/Sub Stream)

Big Data Database: PostgreSQL 16 + TimescaleDB (Hypertables), B-Tree Indexing

Frontend Command Center: React.js (Vite), Native Leaflet.js, Tailwind CSS, Glassmorphism UI

DevOps & Infrastructure: Docker, Docker Compose, Nginx, pgAdmin 4

📖 Day-by-Day Engineering Log

🟢 Day 1 & 2: Data Layer & Geospatial Simulation

Focus: Creating a realistic, math-heavy telemetry generator.

Database Seeding: Designed the base vehicles PostgreSQL table. Used ON CONFLICT DO NOTHING for idempotent dummy data generation.

Physics Engine: Built an Object-Oriented Vehicle class initialized around Mumbai. Implemented trigonometry to physically move vehicles based on speed and heading.

Chaos Engineering: Programmed randomized fault injections (Traffic Jams, GPS Loss, Fuel Drain).

🟢 Day 3: Event-Driven API Gateway

Focus: Decoupling the architecture using a Message Broker.

Redis Pub/Sub: Provisioned an Upstash Redis cluster. Python batches payloads and publishes to vehicle_telemetry.

Node.js Gateway: Built a non-blocking WebSocket server (Socket.io) subscribing to the Redis stream.

🟢 Day 4: Real-Time UI Initialization

Focus: Building a dashboard capable of 60FPS marker movements.

React + Vite: Initialized the frontend and connected to the Node.js REST API.

DOM Optimization: Bypassed bulky React-Leaflet wrappers. Used native Leaflet.js to directly manipulate DOM markers, preventing React re-render lag.

🟢 Day 5: Microservices & Big Data

Focus: Containerization and stateful tracking.

TimescaleDB & Big Data: Replaced standard Postgres with TimescaleDB. Converted telemetry_history into a Hypertable.

Complex Event Processing (CEP): Upgraded Node.js with stateful memory tracking (activeAnomalies). Backend now measures the exact start time and resolution time of issues, logging it to anomaly_logs.

🟢 Day 6: Logistics Routing & Automated Billing

Focus: Supply chain routing and financial expense tracking.

Dynamic Routing: Python simulator modified to select origin and destination warehouses, calculating live ETAs.

Automated Fuel Receipts: Created a strict state machine where trucks below 10% fuel stop to refuel, generating a financial receipt mathematically.

🟢 Day 7 & 8: The Mega-Schema, IAM & DB Finalization

Focus: Relational schema expansion and enterprise production readiness.

The Mega-Schema: Added warehouses, shipments, vehicle_health, and safety_events tables.

Role-Based Access Control (RBAC): Built custom Node.js middleware for SUPER_ADMIN, FLEET_MANAGER, and DISPATCHER roles.

DB Optimization: Added B-Tree indexes for lightning-fast queries and configured a TimescaleDB 30-day data retention policy to prevent disk bloat.

🟢 Day 9: The Glassmorphism Overhaul & AI Phase 1

Focus: UI modernization, Physics Engine patch, and Logistics Copilot introduction.

UI Redesign: Completely replaced the dark UI with a light, vibrant "Glassmorphism" theme featuring frosted glass panels and a rainbow mesh canvas.

Waypoint Navigation: Fixed the "ocean driving" bug. Python engine now uses exact coordinates of 5 Mumbai land hubs and mathematically calculates exact headings to drive strictly point-to-point.

AI Copilot (Phase 1): Built a sliding chat window in React. Added a POST /api/chat Node.js endpoint with a Rule-Based Engine using Regex to dynamically query the database for speeds and fuel costs.

🟢 Day 10: The Machine Learning Brain (Phase 3 Complete)

Focus: Finalizing the architecture with Predictive Analytics.

AI Copilot (Phase 2): Upgraded the Node.js backend to a "Demo-Safe" Advanced Heuristics Engine capable of answering 5 distinct business queries flawlessly.

ML Microservice (scikit-learn): Built a dedicated Python Docker container that runs a Linear Regression model. It continually reads historical degradation curves and safety events from TimescaleDB, predicts exact failure timelines for tires and brakes, and writes the predicted_days_remaining forecasts back into the database for the Fleet Manager.

STATUS: V1.0 PRODUCTION READY. END OF ENGINEERING LOG.
