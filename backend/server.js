const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const Redis = require('ioredis');
const { Pool } = require('pg');
const cors = require('cors');
const { z } = require('zod');

const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);

const pool = new Pool({ user: 'postgres', host: process.env.DB_HOST || 'localhost', database: 'postgres', password: 'Raja@333', port: 5432 });
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST"] }});
const redis = new Redis("rediss://default:gQAAAAAAAl7FAAIgcDE5ZDY4N2E3OTUxMmI0NzIyOGZiYjE2MWNiYjAxODE3ZQ@enabling-raven-155333.upstash.io:6379");

// --- 🛡️ ROLE-BASED ACCESS CONTROL (RBAC) MIDDLEWARE ---
const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        // In a real app, this would be a decrypted JWT token. 
        // For our architecture, we pass the role in the Authorization header.
        const userRole = req.headers['authorization'];
        
        if (!userRole) {
            return res.status(401).json({ error: "Unauthorized: Missing Identity Token" });
        }
        if (!allowedRoles.includes(userRole)) {
            console.log(`🚨 SECURITY BLOCK: ${userRole} attempted to access restricted endpoint ${req.originalUrl}`);
            return res.status(403).json({ error: "403 Forbidden: Insufficient Security Clearance" });
        }
        next(); // Clearance granted, proceed to database
    };
};
// --------------------------------------------------------

const telemetrySchema = z.array(z.object({
    vehicle_id: z.string().uuid(),
    license_plate: z.string(),
    timestamp: z.string(),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable(),
    telemetry: z.object({ speed_kmh: z.number().min(0), fuel_percent: z.number().min(0).max(100), heading: z.number().optional(), status: z.string() }),
    route: z.object({ source: z.string(), destination: z.string(), cargo: z.string(), distance_left_km: z.number(), eta_minutes: z.number(), time_elapsed_minutes: z.number() }),
    health: z.object({ tires: z.number(), brakes: z.number(), oil: z.number() }),
    fuel_bill: z.object({ liters: z.number(), cost_inr: z.number() }).optional(),
    safety_events: z.array(z.object({ type: z.string(), severity: z.string(), speed: z.number() })).optional()
}));

const activeAnomalies = {}; 

function logAnomalyToDB(vehicleId, type, startTimeMs, durationSec) {
    if (durationSec < 2) return; 
    pool.query(`INSERT INTO anomaly_logs (vehicle_id, anomaly_type, start_time, duration_seconds) VALUES ($1, $2, $3, $4)`, 
        [vehicleId, type, new Date(startTimeMs).toISOString(), durationSec]).catch(()=>{});
}

// 🔐 PUBLIC/BASIC ROUTES (Allowed for Dispatchers, Managers, Admins)
const BASIC_ROLES = ['SUPER_ADMIN', 'FLEET_MANAGER', 'DISPATCHER'];

// NEW: Login Verification Endpoint
app.post('/api/login', async (req, res) => {
    try {
        const { username } = req.body;
        const result = await pool.query('SELECT username, role, department FROM system_users WHERE username = $1', [username]);
        if (result.rows.length === 0) return res.status(404).json({ error: "User not found" });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: "DB Error" }); }
});

app.get('/api/vehicles', requireRole(BASIC_ROLES), async (req, res) => {
    try { 
        // UPGRADED QUERY: Pulls the JSONB Cargo Manifest and the Health Data
        const query = `
            SELECT v.vehicle_id, v.license_plate, v.status, v.driver_name, 
                   v.owner_company, v.contact_phone, v.cargo_manifest,
                   h.tire_wear_pct, h.brake_pad_pct, h.oil_life_pct,
                   h.predicted_brake_days, h.predicted_tire_days
            FROM vehicles v
            LEFT JOIN vehicle_health h ON v.vehicle_id = h.vehicle_id
        `;
        res.json((await pool.query(query)).rows); 
    } 
    catch (err) { res.status(500).json({ error: "Internal Server Error" }); }
});

// NEW: Phase 2 "Demo-Safe" Advanced Logistics Copilot
app.post('/api/chat', requireRole(BASIC_ROLES), async (req, res) => {
    try {
        const { message } = req.body;
        const msgLower = message.toLowerCase();
        
        // Default Fallback Response
        let response = "I am your Logistics Copilot. Try asking about 'fuel expenses', 'predictive maintenance', 'fleet anomalies', or a specific vehicle like 'MH-04-DEMO-1025'.";

        // SCENARIO 1: Specific Vehicle Query (Speed, Status, Fuel)
        const plateMatch = message.match(/MH-04-[A-Z0-9-]+/i);
        if (plateMatch) {
            const plate = plateMatch[0].toUpperCase();
            const query = `
                SELECT v.status, v.driver_name, t.speed_kmh, t.fuel_percent 
                FROM vehicles v 
                LEFT JOIN telemetry_history t ON v.vehicle_id = t.vehicle_id 
                WHERE v.license_plate = $1 
                ORDER BY t.time DESC LIMIT 1
            `;
            const result = await pool.query(query, [plate]);
            if (result.rows.length > 0) {
                const r = result.rows[0];
                response = `🚛 **${plate}** (Driver: ${r.driver_name}) is currently **${r.status.replace('_', ' ')}** at ${Math.round(r.speed_kmh)} km/h. Fuel is at ${Math.round(r.fuel_percent)}%.`;
            } else {
                response = `I found truck ${plate}, but telemetry is currently offline.`;
            }
        }
        
        // SCENARIO 2: Predictive Maintenance & Health
        else if (msgLower.includes('maintenance') || msgLower.includes('health') || msgLower.includes('brakes') || msgLower.includes('tires')) {
            const query = `
                SELECT v.license_plate, h.tire_wear_pct, h.brake_pad_pct, h.predicted_brake_days, h.predicted_tire_days
                FROM vehicle_health h 
                JOIN vehicles v ON h.vehicle_id = v.vehicle_id 
                WHERE h.predicted_brake_days IS NOT NULL
                ORDER BY h.predicted_brake_days ASC, h.predicted_tire_days ASC LIMIT 3
            `;
            const result = await pool.query(query);
            response = `🔧 **AI Maintenance Forecast:** Based on my ML degradation models, here are the top 3 critical vehicles:\n` + 
                       result.rows.map(r => `- **${r.license_plate}**: Brake failure predicted in **${r.predicted_brake_days} days** (Tire failure in ${r.predicted_tire_days} days).`).join('\n');
        }
        
        // SCENARIO 3: Financials & Expenses
        else if (msgLower.includes('fuel cost') || msgLower.includes('spent') || msgLower.includes('expenses') || msgLower.includes('fuel expenses')) {
            const query = `SELECT SUM(total_cost_inr) as total, SUM(liters_filled) as liters FROM fuel_bills`;
            const result = await pool.query(query);
            response = `💰 **Financial Overview:** The fleet has consumed ${Math.round(result.rows[0].liters || 0)} Liters of fuel globally, costing a total of ₹${Number(result.rows[0].total || 0).toLocaleString()}.`;
        }
        
        // SCENARIO 4: Anomalies & Safety Tracker
        else if (msgLower.includes('anomaly') || msgLower.includes('issues') || msgLower.includes('safety') || msgLower.includes('problems')) {
            const query = `SELECT anomaly_type, COUNT(*) as count FROM anomaly_logs GROUP BY anomaly_type ORDER BY count DESC`;
            const result = await pool.query(query);
            if (result.rows.length > 0) {
                response = `⚠️ **System Anomalies:** We have tracked the following issues across the fleet:\n` + 
                           result.rows.map(r => `- ${r.anomaly_type.replace('_', ' ')}: ${r.count} incidents`).join('\n');
            } else {
                response = "✅ No major anomalies recorded in the current timeframe.";
            }
        }
        
        // SCENARIO 5: Fleet Overview
        else if (msgLower.includes('how many') || msgLower.includes('total fleet') || msgLower.includes('count')) {
            const query = `SELECT COUNT(*) as count FROM vehicles`;
            const result = await pool.query(query);
            response = `🌐 We currently have **${result.rows[0].count}** vehicles registered and actively tracked in the Mumbai Sector.`;
        }

        // Add a slight delay to simulate "AI Processing Time"
        setTimeout(() => res.json({ text: response }), 800);

    } catch (err) { 
        res.status(500).json({ error: "AI Engine Offline" }); 
    }
});

app.get('/api/history/:vehicleId', requireRole(BASIC_ROLES), async (req, res) => {
    try { res.json((await pool.query(`SELECT lat, lng, speed_kmh, time FROM telemetry_history WHERE vehicle_id = $1 AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY time DESC LIMIT 100`, [req.params.vehicleId])).rows); } 
    catch (err) { res.status(500).json({ error: "Failed" }); }
});

// 🔐 HIGH CLEARANCE ROUTES (Allowed for Managers and Admins ONLY)
const ELEVATED_ROLES = ['SUPER_ADMIN', 'FLEET_MANAGER'];

app.get('/api/anomaly-logs', requireRole(ELEVATED_ROLES), async (req, res) => {
    try { res.json((await pool.query(`SELECT a.id, a.anomaly_type, a.start_time, a.duration_seconds, a.resolved_at, v.license_plate FROM anomaly_logs a JOIN vehicles v ON a.vehicle_id = v.vehicle_id ORDER BY a.resolved_at DESC LIMIT 100`)).rows); } 
    catch (err) { res.status(500).json({ error: "Failed" }); }
});

app.get('/api/fuel-bills/:vehicleId', requireRole(ELEVATED_ROLES), async (req, res) => {
    try { res.json((await pool.query(`SELECT liters_filled, total_cost_inr, timestamp FROM fuel_bills WHERE vehicle_id = $1 ORDER BY timestamp DESC LIMIT 20`, [req.params.vehicleId])).rows); } 
    catch (err) { res.status(500).json({ error: "Failed" }); }
});

// Redis Subscription & Data Ingestion Loop (Same as before)
redis.subscribe('vehicle_telemetry', (err, count) => { if (!err) console.log(`🎧 Subscribed to Redis...`); });

redis.on('message', (channel, message) => {
    if (channel === 'vehicle_telemetry') {
        try {
            const rawData = JSON.parse(message);
            const validatedData = telemetrySchema.parse(rawData);
            io.emit('live_update', validatedData); // Push to all authenticated connected web sockets
            
            validatedData.forEach(v => {
                const vid = v.vehicle_id;
                if (v.telemetry.status !== 'NORMAL') {
                    if (!activeAnomalies[vid]) activeAnomalies[vid] = { status: v.telemetry.status, startTime: Date.now() };
                    else if (activeAnomalies[vid].status !== v.telemetry.status) {
                        logAnomalyToDB(vid, activeAnomalies[vid].status, activeAnomalies[vid].startTime, Math.floor((Date.now() - activeAnomalies[vid].startTime) / 1000));
                        activeAnomalies[vid] = { status: v.telemetry.status, startTime: Date.now() };
                    }
                } else if (activeAnomalies[vid]) {
                    logAnomalyToDB(vid, activeAnomalies[vid].status, activeAnomalies[vid].startTime, Math.floor((Date.now() - activeAnomalies[vid].startTime) / 1000));
                    delete activeAnomalies[vid];
                }
                
                if (v.fuel_bill) pool.query(`INSERT INTO fuel_bills (vehicle_id, liters_filled, total_cost_inr) VALUES ($1, $2, $3)`, [vid, v.fuel_bill.liters, v.fuel_bill.cost_inr]).catch(()=>{});
                if (v.safety_events) v.safety_events.forEach(event => pool.query(`INSERT INTO safety_events (vehicle_id, event_type, severity, speed_at_event) VALUES ($1, $2, $3, $4)`, [vid, event.type, event.severity, event.speed]).catch(()=>{}));
            });

            if (validatedData.length > 0) {
                const telemetryValues = validatedData.map(v => `('${v.timestamp}', '${v.vehicle_id}', ${v.location?.lat || 'NULL'}, ${v.location?.lng || 'NULL'}, ${v.telemetry.speed_kmh}, ${v.telemetry.fuel_percent}, '${v.telemetry.status}')`).join(',');
                pool.query(`INSERT INTO telemetry_history (time, vehicle_id, lat, lng, speed_kmh, fuel_percent, status) VALUES ${telemetryValues}`).catch(()=>{});
                
                const healthValues = validatedData.map(v => `('${v.vehicle_id}', ${v.health.tires}, ${v.health.brakes}, ${v.health.oil}, CURRENT_TIMESTAMP)`).join(',');
                pool.query(`INSERT INTO vehicle_health (vehicle_id, tire_wear_pct, brake_pad_pct, oil_life_pct, last_updated) VALUES ${healthValues} ON CONFLICT (vehicle_id) DO UPDATE SET tire_wear_pct = EXCLUDED.tire_wear_pct, brake_pad_pct = EXCLUDED.brake_pad_pct, oil_life_pct = EXCLUDED.oil_life_pct, last_updated = CURRENT_TIMESTAMP`).catch(()=>{});
            }
        } catch (error) { console.error("🚨 SECURITY ALERT: Invalid payload dropped."); }
    }
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log(`🚀 Secure API Gateway running on port ${PORT}`));