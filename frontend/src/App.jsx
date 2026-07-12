import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import axios from 'axios';
import { 
  Car, Map as MapIcon, List, Settings, Battery, Server, ShieldCheck, 
  Layers, Search, ArrowUpDown, User, Route, IndianRupee, Lock, Package, 
  CheckSquare, Gauge, AlertTriangle, Activity, LayoutDashboard, X, ActivitySquare,
  Headset, Send, ToggleLeft, ToggleRight, MessageCircle, Bot
} from 'lucide-react';

const SOCKET_URL = 'http://localhost:4000';
const MUMBAI_CENTER = [19.1235, 72.9125];

const MAP_THEMES = {
  light: { url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', name: 'Light Mode' },
  street: { url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', name: 'Google Street' },
  dark: { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', name: 'Dark Mode' }
};

export default function App() {
  const [isTailwindLoaded, setIsTailwindLoaded] = useState(false);
  
  const [authUser, setAuthUser] = useState(null); 
  const [loginInput, setLoginInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [vehicles, setVehicles] = useState({});
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);
  const [currentView, setCurrentView] = useState('map'); 
  const [rosterFilter, setRosterFilter] = useState('ALL'); 
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('plate');
  
  const [anomalyLogs, setAnomalyLogs] = useState([]);
  const [fuelBills, setFuelBills] = useState([]);
  const [mapTheme, setMapTheme] = useState('light'); 
  const [leafletLoaded, setLeafletLoaded] = useState(false);

  const [tickets, setTickets] = useState([{ id: 1, text: "System Boot Initialized. Core logistics engine online.", status: "RESOLVED", time: new Date().toLocaleTimeString() }]);
  const [ticketInput, setTicketInput] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  
  // --- NEW: AI CHATBOT STATE ---
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { id: 1, sender: 'bot', text: 'Hello! I am your Logistics Copilot. Ask me about fleet speeds, statuses, or today\'s fuel costs.' }
  ]);
  const chatScrollRef = useRef(null);

  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const tileLayerRef = useRef(null);
  const markersRef = useRef({});
  const polylineRef = useRef(null);

  useEffect(() => {
    if (!document.getElementById('tailwind-cdn')) {
      const script = document.createElement('script'); 
      script.id = 'tailwind-cdn'; 
      script.src = 'https://cdn.tailwindcss.com'; 
      script.onload = () => setIsTailwindLoaded(true); 
      document.head.appendChild(script);
    } else {
      setIsTailwindLoaded(true);
    }

    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link'); link.id = 'leaflet-css'; link.rel = 'stylesheet'; link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(link);
    }
    if (!document.getElementById('leaflet-js')) {
      const script = document.createElement('script'); script.id = 'leaflet-js'; script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => setLeafletLoaded(true); document.head.appendChild(script);
    } else setLeafletLoaded(true);
  }, []);

  // Auto-scroll chat window to bottom when new messages arrive
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, isChatOpen]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${SOCKET_URL}/api/login`, { username: loginInput.toLowerCase() });
      axios.defaults.headers.common['Authorization'] = res.data.role;
      setAuthUser(res.data);
      setLoginError('');
    } catch (err) {
      setLoginError('Invalid Credential. (Try: admin_raja, manager_ops, dispatcher_01)');
    }
  };

  const handleSendTicket = (e) => {
    e.preventDefault();
    if (!ticketInput.trim()) return;
    const newId = Date.now();
    setTickets(prev => [...prev, { id: newId, text: ticketInput, status: 'PENDING', time: new Date().toLocaleTimeString() }]);
    setTicketInput('');
    setTimeout(() => setTickets(prev => prev.map(t => t.id === newId ? { ...t, status: 'INVESTIGATING' } : t)), 3000);
  };

  // --- NEW: AI CHAT HANDLER ---
  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    
    const userMsg = { id: Date.now(), sender: 'user', text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');

    try {
      const res = await axios.post(`${SOCKET_URL}/api/chat`, { message: userMsg.text });
      setChatMessages(prev => [...prev, { id: Date.now() + 1, sender: 'bot', text: res.data.text }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { id: Date.now() + 1, sender: 'bot', text: "Connection to AI Engine failed. Is the backend running?" }]);
    }
  };

  useEffect(() => {
    if (!authUser) return; 

    const socket = io(SOCKET_URL);
    axios.get(`${SOCKET_URL}/api/vehicles`).then(res => {
      const initial = {}; 
      res.data.forEach(v => { 
        initial[v.vehicle_id] = { 
          ...v, 
          isLive: false,
          health: { tires: v.tire_wear_pct || 100, brakes: v.brake_pad_pct || 100, oil: v.oil_life_pct || 100 }
        }; 
      });
      setVehicles(initial);
    }).catch(err => console.error("API Offline"));

    socket.on('connect', () => setConnectionStatus('SYSTEM ONLINE'));
    socket.on('disconnect', () => setConnectionStatus('CONNECTION LOST'));
    socket.on('live_update', (batch) => {
      if (!autoRefresh) return;
      setVehicles(prev => {
        const updated = { ...prev };
        batch.forEach(data => updated[data.vehicle_id] = { ...(updated[data.vehicle_id] || {}), ...data, isLive: true });
        return updated;
      });
    });
    return () => socket.disconnect();
  }, [authUser, autoRefresh]);

  useEffect(() => {
    if (!authUser || currentView !== 'map' || !leafletLoaded || !mapRef.current) return;
    if (!mapInstance.current) {
      mapInstance.current = window.L.map(mapRef.current, { zoomControl: false, attributionControl: false }).setView(MUMBAI_CENTER, 13);
    }
    if (tileLayerRef.current) mapInstance.current.removeLayer(tileLayerRef.current);
    tileLayerRef.current = window.L.tileLayer(MAP_THEMES[mapTheme].url).addTo(mapInstance.current);
  }, [authUser, leafletLoaded, currentView, mapTheme]);

  useEffect(() => {
    if (!authUser || currentView !== 'map' || !mapInstance.current || !window.L || !leafletLoaded) return;
    const currentIds = new Set(Object.keys(vehicles));
    
    Object.values(vehicles).forEach((vehicle) => {
      if (!vehicle.isLive || !vehicle.location) return;
      const isAnomaly = vehicle.telemetry?.status !== 'NORMAL';
      const isSelected = vehicle.vehicle_id === selectedVehicleId;
      const colorHex = isAnomaly ? '#ef4444' : (isSelected ? '#8b5cf6' : '#3b82f6'); // Violet for selected in light mode
      const size = isSelected ? 42 : 30;
      const heading = vehicle.telemetry?.heading || 0;

      const truckSvg = `
        <div style="transform: rotate(${heading}deg); transition: transform 0.5s linear; width: ${size}px; height: ${size}px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.2));">
          <svg viewBox="0 0 24 24" fill="${colorHex}" xmlns="http://www.w3.org/2000/svg">
            <path d="M20 8h-3V6c0-1.1-.9-2-2-2H3C1.9 4 1 4.9 1 6v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l2-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM17 12V9.5h2.5l1.96 2.5H17z" stroke="white" stroke-width="2"/>
          </svg>
        </div>
      `;
      
      const icon = window.L.divIcon({ className: 'custom-leaflet-marker', html: truckSvg, iconSize: [size, size], iconAnchor: [size/2, size/2] });
      if (markersRef.current[vehicle.vehicle_id]) { markersRef.current[vehicle.vehicle_id].setLatLng([vehicle.location.lat, vehicle.location.lng]).setIcon(icon); } 
      else { markersRef.current[vehicle.vehicle_id] = window.L.marker([vehicle.location.lat, vehicle.location.lng], { icon }).addTo(mapInstance.current).on('click', () => setSelectedVehicleId(vehicle.vehicle_id)); }
    });
    
    Object.keys(markersRef.current).forEach(id => { if (!currentIds.has(id)) { mapInstance.current.removeLayer(markersRef.current[id]); delete markersRef.current[id]; } });
  }, [vehicles, leafletLoaded, selectedVehicleId, currentView, authUser]);

  useEffect(() => {
    if (!authUser || currentView !== 'map' || !mapInstance.current || !window.L) return;
    if (polylineRef.current) { mapInstance.current.removeLayer(polylineRef.current); polylineRef.current = null; }
    
    if (selectedVehicleId && vehicles[selectedVehicleId]?.location) {
      const loc = vehicles[selectedVehicleId].location;
      mapInstance.current.flyTo([loc.lat, loc.lng], 15, { animate: true, duration: 1.0 });
      
      axios.get(`${SOCKET_URL}/api/history/${selectedVehicleId}`).then(res => {
        if (res.data?.length > 0) {
          const latlngs = res.data.map(pt => [pt.lat, pt.lng]);
          latlngs.unshift([loc.lat, loc.lng]);
          polylineRef.current = window.L.polyline(latlngs, { color: '#8b5cf6', weight: 4, opacity: 0.8, dashArray: '8, 8' }).addTo(mapInstance.current);
        }
      }).catch(() => {});
      
      if (authUser.role === 'SUPER_ADMIN' || authUser.role === 'FLEET_MANAGER') {
        axios.get(`${SOCKET_URL}/api/fuel-bills/${selectedVehicleId}`).then(res => setFuelBills(res.data)).catch(() => setFuelBills([]));
      }
    }
  }, [selectedVehicleId, currentView, authUser]);

  useEffect(() => {
    if (currentView === 'analytics' && authUser && (authUser.role === 'SUPER_ADMIN' || authUser.role === 'FLEET_MANAGER')) {
      axios.get(`${SOCKET_URL}/api/anomaly-logs`).then(res => setAnomalyLogs(res.data)).catch(() => {});
    }
  }, [currentView, authUser]);

  const vehicleList = Object.values(vehicles).filter(v => v.isLive);
  const selectedVehicle = vehicles[selectedVehicleId];
  let processedRoster = vehicleList.filter(v => {
    if (rosterFilter === 'ALL') return true;
    const status = v.telemetry?.status || 'NORMAL';
    if (rosterFilter === 'NORMAL') return status === 'NORMAL';
    if (rosterFilter === 'WARNING') return status.includes('TRAFFIC') || status.includes('REST');
    return status !== 'NORMAL' && !status.includes('TRAFFIC') && !status.includes('REST');
  });

  if (searchTerm) {
    const lowerSearch = searchTerm.toLowerCase();
    processedRoster = processedRoster.filter(v => v.license_plate.toLowerCase().includes(lowerSearch) || (v.driver_name && v.driver_name.toLowerCase().includes(lowerSearch)));
  }

  processedRoster.sort((a, b) => {
    if (sortBy === 'plate') return a.license_plate.localeCompare(b.license_plate);
    if (sortBy === 'status') return (a.telemetry?.status || '').localeCompare(b.telemetry?.status || '');
    if (sortBy === 'speed') return (b.telemetry?.speed_kmh || 0) - (a.telemetry?.speed_kmh || 0);
    if (sortBy === 'fuel') return (a.telemetry?.fuel_percent || 0) - (b.telemetry?.fuel_percent || 0);
    return 0;
  });

  const handleSelectVehicle = (id) => { setSelectedVehicleId(id); setCurrentView('map'); };

  const CircularGauge = ({ percentage, color, label, icon: Icon, unit }) => {
    const radius = 35;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;
    return (
      <div className="flex flex-col items-center gap-2 w-1/2">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <svg className="transform -rotate-90 w-24 h-24">
            <circle cx="48" cy="48" r="35" stroke="#e2e8f0" strokeWidth="8" fill="transparent" />
            <circle cx="48" cy="48" r="35" stroke={color} strokeWidth="8" fill="transparent" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} className="transition-all duration-500 ease-out"/>
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="font-black text-xl text-slate-800 font-mono">{percentage}</span>
            <span className="text-[9px] text-slate-500 font-bold -mt-1">{unit}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-slate-500 uppercase font-black tracking-widest"><Icon size={12}/> {label}</div>
      </div>
    );
  };

  const ProgressBar = ({ label, value, colorClass, forecast }) => (
    <div className="mb-3 last:mb-0">
      <div className="flex justify-between text-xs mb-1 font-bold">
        <span className="text-slate-600 uppercase tracking-wider flex items-center gap-2">
          {label}
          {forecast !== undefined && forecast !== null && (
            <span className="text-[9px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded border border-violet-200 normal-case tracking-normal shadow-sm">
              ✨ AI Forecast: {forecast} Days
            </span>
          )}
        </span>
        <span className="font-mono text-slate-800">{value.toFixed(1)}%</span>
      </div>
      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
        <div className={`h-full ${colorClass} transition-all duration-1000`} style={{width: `${value}%`}}></div>
      </div>
    </div>
  );

  if (!isTailwindLoaded) {
    return (
      <div style={{ backgroundColor: '#f8fafc', height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6', fontFamily: 'monospace', letterSpacing: '0.1em' }}>
        <div>INITIALIZING OS STYLESHEETS...</div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center font-sans relative overflow-hidden bg-slate-50 text-slate-800">
        
        {/* NEW RAINBOW MESH BACKGROUND */}
        <div className="absolute inset-0 z-0 pointer-events-none" style={{
          backgroundImage: `
            radial-gradient(at 40% 20%, hsla(28,100%,74%,0.4) 0px, transparent 50%),
            radial-gradient(at 80% 0%, hsla(189,100%,56%,0.4) 0px, transparent 50%),
            radial-gradient(at 0% 50%, hsla(355,100%,93%,0.6) 0px, transparent 50%),
            radial-gradient(at 80% 50%, hsla(340,100%,76%,0.4) 0px, transparent 50%),
            radial-gradient(at 0% 100%, hsla(22,100%,77%,0.4) 0px, transparent 50%),
            radial-gradient(at 80% 100%, hsla(242,100%,70%,0.4) 0px, transparent 50%),
            radial-gradient(at 0% 0%, hsla(343,100%,76%,0.4) 0px, transparent 50%)
          `
        }}></div>

        <div className="bg-white/60 backdrop-blur-2xl border border-white p-10 rounded-3xl w-[450px] shadow-2xl z-10">
          <div className="flex justify-center mb-8">
            <div className="p-4 bg-white/80 rounded-2xl border border-white shadow-sm">
              <ShieldCheck size={56} className="text-violet-600 animate-pulse" />
            </div>
          </div>
          <h1 className="text-3xl font-black text-center mb-1 tracking-widest bg-gradient-to-r from-violet-600 to-cyan-500 bg-clip-text text-transparent">PROJECT OS</h1>
          <p className="text-slate-500 text-center text-xs mb-10 uppercase tracking-widest font-bold">Secure Gateway Portal</p>
          
          <form onSubmit={handleLogin} className="flex flex-col gap-5">
            <div>
              <label className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-2 block">Authorized Identity</label>
              <input 
                type="text" 
                className="w-full bg-white/70 border border-white rounded-xl py-3 px-4 text-slate-800 focus:outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 transition-all font-mono shadow-sm placeholder-slate-400"
                placeholder="Enter ID..." value={loginInput} onChange={(e) => setLoginInput(e.target.value)} autoFocus
              />
            </div>
            {loginError && <div className="text-red-500 text-xs font-bold bg-red-50 p-3 rounded-lg border border-red-100 text-center">{loginError}</div>}
            
            <button type="submit" className="mt-2 w-full bg-gradient-to-r from-violet-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-400 text-white font-black tracking-widest py-3.5 rounded-xl transition-all shadow-lg shadow-violet-500/30">
              INITIATE UPLINK
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-white">
            <div className="text-[10px] text-slate-500 mb-3 uppercase font-black tracking-widest text-center">Test Credentials</div>
            <div className="grid grid-cols-1 gap-2 text-xs font-mono text-slate-600 text-center">
              <div className="bg-white/50 p-2 rounded-lg border border-white shadow-sm">admin_raja (Level 3)</div>
              <div className="bg-white/50 p-2 rounded-lg border border-white shadow-sm">manager_ops (Level 2)</div>
              <div className="bg-white/50 p-2 rounded-lg border border-white shadow-sm">dispatcher_01 (Level 1)</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen text-slate-800 font-sans overflow-hidden bg-slate-50 relative">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap');
        * { font-family: 'Inter', sans-serif; }
        .custom-leaflet-marker { background: transparent; border: none; }
        
        .glass-panel {
          background: rgba(255, 255, 255, 0.65);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255, 255, 255, 0.8);
          box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.05);
        }

        .glass-card {
          background: rgba(255, 255, 255, 0.5);
          border: 1px solid rgba(255, 255, 255, 0.7);
          box-shadow: 0 4px 16px rgba(0,0,0,0.03);
        }

        /* Advanced Scrollbar */
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>

      {/* RAINBOW MESH BACKGROUND */}
      <div className="absolute inset-0 z-0 pointer-events-none" style={{
        backgroundImage: `
          radial-gradient(at 40% 20%, hsla(28,100%,74%,0.3) 0px, transparent 50%),
          radial-gradient(at 80% 0%, hsla(189,100%,56%,0.3) 0px, transparent 50%),
          radial-gradient(at 0% 50%, hsla(355,100%,93%,0.5) 0px, transparent 50%),
          radial-gradient(at 80% 50%, hsla(340,100%,76%,0.3) 0px, transparent 50%),
          radial-gradient(at 0% 100%, hsla(22,100%,77%,0.3) 0px, transparent 50%),
          radial-gradient(at 80% 100%, hsla(242,100%,70%,0.3) 0px, transparent 50%),
          radial-gradient(at 0% 0%, hsla(343,100%,76%,0.3) 0px, transparent 50%)
        `
      }}></div>

      {/* --- SIDEBAR --- */}
      <aside className="w-[260px] flex flex-col glass-panel border-r border-white z-50">
        <div className="h-[70px] flex items-center px-6 border-b border-white gap-3 bg-white/30">
          <ActivitySquare size={28} className="text-violet-600" />
          <span className="text-xl font-black text-slate-800 tracking-widest">PROJECT</span>
        </div>
        
        {/* User Identity Plate */}
        <div className="p-5 border-b border-white bg-white/20">
          <div className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-3">Active Session</div>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg shadow-sm ${authUser.role === 'SUPER_ADMIN' ? 'bg-red-100 text-red-600 border border-red-200' : (authUser.role === 'FLEET_MANAGER' ? 'bg-amber-100 text-amber-600 border border-amber-200' : 'bg-violet-100 text-violet-600 border border-violet-200')}`}>
              {authUser.username.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="font-bold text-sm text-slate-800 leading-tight">{authUser.username}</div>
              <div className={`text-[10px] font-mono font-bold mt-1 ${authUser.role === 'SUPER_ADMIN' ? 'text-red-500' : (authUser.role === 'FLEET_MANAGER' ? 'text-amber-500' : 'text-violet-500')}`}>
                {authUser.role.replace('_', ' ')}
              </div>
            </div>
          </div>
        </div>

        <nav className="p-4 flex flex-col gap-1.5 flex-1 overflow-y-auto">
          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-2 mb-2 px-3">Operations</div>
          <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'map' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('map')}><MapIcon size={18} /> Live Map</button>
          <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'fleet' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('fleet')}><List size={18} /> Fleet Roster</button>
          
          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-6 mb-2 px-3">Administration</div>
          
          {authUser.role === 'DISPATCHER' ? (
            <>
              <div className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-slate-400 cursor-not-allowed opacity-50"><LayoutDashboard size={18} /> Analytics <Lock size={14} className="ml-auto"/></div>
              <div className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-slate-400 cursor-not-allowed opacity-50"><Settings size={18} /> Settings <Lock size={14} className="ml-auto"/></div>
            </>
          ) : authUser.role === 'FLEET_MANAGER' ? (
            <>
              <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'analytics' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('analytics')}><LayoutDashboard size={18} /> Analytics Logs</button>
              <div className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-slate-400 cursor-not-allowed opacity-50"><Settings size={18} /> Settings <Lock size={14} className="ml-auto"/></div>
            </>
          ) : (
            <>
              <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'analytics' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('analytics')}><LayoutDashboard size={18} /> Analytics Logs</button>
              <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'settings' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('settings')}><Settings size={18} /> System Config</button>
            </>
          )}

          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-6 mb-2 px-3">Support</div>
          <button className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${currentView === 'contact' ? 'bg-white shadow-sm text-violet-600 border border-white' : 'text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} onClick={() => setCurrentView('contact')}>
            <Headset size={18} /> NOC Center
          </button>
          
          <button onClick={() => setAuthUser(null)} className="mt-auto w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-slate-500 hover:bg-red-50 hover:text-red-600 border border-transparent transition-all">
            <X size={18} /> End Session
          </button>
        </nav>
      </aside>

      {/* --- RIGHT PANEL (HEADER + MAIN CONTENT) --- */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        
        {/* Header */}
        <header className="h-[70px] glass-panel border-b border-white flex justify-between items-center px-8 z-40 absolute w-full rounded-none">
          <div className="flex items-center gap-4">
            <div className="h-8 w-1 bg-violet-500 rounded-full shadow-[0_0_10px_rgba(139,92,246,0.5)]"></div>
            <div>
              <h1 className="font-black text-lg text-slate-800 tracking-wide">MUMBAI SECTOR</h1>
              <div className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{authUser.department.replace('_', ' ')}</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-700 bg-white/60 px-4 py-2 rounded-xl border border-white shadow-sm">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]"></div>
              {vehicleList.length} Units Online
            </div>
          </div>
        </header>

        <main className="flex-1 relative pt-[70px]">
          
          {/* VIEW: MAP */}
          <div className="w-full h-full relative flex" style={{ display: currentView === 'map' ? 'flex' : 'none' }}>
            
            <div className="absolute top-6 right-6 z-[400] flex gap-2 glass-panel p-1.5 rounded-xl shadow-md">
              {Object.entries(MAP_THEMES).map(([key, theme]) => (
                <button key={key} className={`px-4 py-1.5 rounded-lg text-xs font-black tracking-widest uppercase transition-all ${mapTheme === key ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'}`} onClick={() => setMapTheme(key)}>{theme.name}</button>
              ))}
            </div>
            
            <div ref={mapRef} className="flex-1 z-0 bg-transparent" />
            
            {/* GLASSMORPHISM TELEMETRY PANEL */}
            <aside className={`w-[480px] glass-panel border-l border-white flex flex-col z-[500] absolute right-0 h-full transform transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] rounded-none shadow-[-10px_0_30px_rgba(0,0,0,0.05)] ${!selectedVehicle ? 'translate-x-full' : 'translate-x-0'}`}>
              {selectedVehicle && selectedVehicle.telemetry && (
                <>
                  <div className="p-8 border-b border-white flex justify-between items-start bg-white/30">
                    <div>
                      <div className="text-[10px] text-violet-600 mb-1 tracking-widest font-black uppercase">UNIT ID: {selectedVehicle.vehicle_id?.substring(0,8)}</div>
                      <h2 className="text-4xl font-black text-slate-800 tracking-tight">{selectedVehicle.license_plate}</h2>
                      <div className="flex items-center gap-2 mt-3 text-sm text-slate-500 font-bold"><User size={14}/> {selectedVehicle.driver_name}</div>
                    </div>
                    <button onClick={() => setSelectedVehicleId(null)} className="text-slate-400 hover:text-slate-800 bg-white hover:bg-slate-50 p-2.5 rounded-full transition-all border border-slate-200 shadow-sm"><X size={20}/></button>
                  </div>
                  
                  <div className="p-8 overflow-y-auto space-y-6 flex-1">
                    
                    {/* Routing */}
                    <div className="glass-card rounded-2xl p-5">
                      <div className="flex items-center gap-3 mb-5">
                        <Route size={18} className="text-violet-500"/>
                        <h4 className="text-slate-800 text-sm font-black uppercase tracking-widest">Active Route</h4>
                      </div>
                      <div className="flex items-center gap-4 bg-white/60 p-4 rounded-xl border border-white shadow-sm">
                        <div className="flex-1"><div className="text-[10px] text-slate-500 uppercase font-bold mb-1 tracking-wider">Origin</div><div className="text-slate-800 font-bold">{selectedVehicle.route?.source || 'Warehouse A'}</div></div>
                        <div className="text-slate-400 font-black">➔</div>
                        <div className="flex-1 text-right"><div className="text-[10px] text-slate-500 uppercase font-bold mb-1 tracking-wider">Destination</div><div className="text-violet-600 font-bold">{selectedVehicle.route?.destination || 'Warehouse B'}</div></div>
                      </div>
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <div className="bg-white/60 p-3 rounded-xl border border-white shadow-sm"><div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Distance Left</div><div className="text-lg font-mono text-slate-800 font-bold">{selectedVehicle.route?.distance_left_km} <span className="text-xs text-slate-500">km</span></div></div>
                        <div className="bg-white/60 p-3 rounded-xl border border-white shadow-sm"><div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Live ETA</div><div className="text-lg font-mono text-amber-600 font-bold">{selectedVehicle.route?.eta_minutes === 999 ? '--' : selectedVehicle.route?.eta_minutes} <span className="text-xs text-amber-500/80">min</span></div></div>
                      </div>
                    </div>

                    {/* Cargo Manifest Checklist */}
                    {selectedVehicle.cargo_manifest && (
                      <div className="glass-card rounded-2xl p-5">
                        <div className="flex items-center gap-3 mb-5">
                          <Package size={18} className="text-emerald-500"/>
                          <h4 className="text-slate-800 text-sm font-black uppercase tracking-widest flex-1">Cargo Manifest</h4>
                          {selectedVehicle.cargo_manifest.sealed && <div className="text-[9px] bg-emerald-100 text-emerald-700 px-2 py-1 rounded border border-emerald-200 font-black tracking-widest uppercase shadow-sm">Seal Intact</div>}
                        </div>
                        <div className="bg-white/60 rounded-xl border border-white p-4 space-y-3 shadow-sm">
                          {selectedVehicle.cargo_manifest.items?.map((item, idx) => (
                            <div key={idx} className="flex items-center gap-3 text-sm text-slate-700 font-medium">
                              <div className="w-5 h-5 rounded bg-blue-100 border border-blue-200 flex items-center justify-center"><CheckSquare size={12} className="text-blue-600"/></div>
                              {item}
                            </div>
                          ))}
                        </div>
                        <div className="flex justify-between items-center mt-4 px-2">
                          <div><div className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Total Weight</div><div className="text-slate-800 font-mono font-bold text-sm">{selectedVehicle.cargo_manifest.total_weight_kg} kg</div></div>
                          <div className="text-right"><div className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Authorized By</div><div className="text-violet-600 font-bold text-sm">{selectedVehicle.cargo_manifest.manager_signoff}</div></div>
                        </div>
                      </div>
                    )}

                    {/* Dials & Gauges */}
                    <div className="flex gap-4">
                      <div className="flex-1 glass-card rounded-2xl p-5 flex items-center justify-center">
                        <CircularGauge percentage={Math.min(100, Math.round((selectedVehicle.telemetry.speed_kmh / 120) * 100))} label="Speed" color="#8b5cf6" icon={Gauge} unit="KM/H" />
                      </div>
                      <div className="flex-1 glass-card rounded-2xl p-5 flex items-center justify-center">
                        <CircularGauge percentage={Math.round(selectedVehicle.telemetry.fuel_percent)} label="Fuel" color={selectedVehicle.telemetry.fuel_percent < 20 ? "#ef4444" : "#10b981"} icon={Battery} unit="LITERS" />
                      </div>
                    </div>

                    {/* Predictive Maintenance */}
                    <div className="glass-card rounded-2xl p-5">
                       <div className="flex items-center gap-3 mb-5">
                        <Activity size={18} className="text-blue-500"/>
                        <h4 className="text-slate-800 text-sm font-black uppercase tracking-widest">Health & Degradation</h4>
                      </div>
                      <ProgressBar label="Tire Tread Life" value={selectedVehicle.health?.tires || 100} colorClass="bg-blue-500" forecast={selectedVehicle.predicted_tire_days} />
                      <ProgressBar label="Brake Pad Integrity" value={selectedVehicle.health?.brakes || 100} colorClass="bg-amber-500" forecast={selectedVehicle.predicted_brake_days} />
                      <ProgressBar label="Engine Oil Viscosity" value={selectedVehicle.health?.oil || 100} colorClass="bg-fuchsia-500" />
                    </div>

                    {/* Security RBAC - Financials */}
                    {authUser.role !== 'DISPATCHER' ? (
                      <div className="bg-emerald-50 rounded-2xl p-5 border border-emerald-100 shadow-sm">
                        <div className="flex items-center gap-3 mb-4">
                          <IndianRupee size={18} className="text-emerald-600"/>
                          <h4 className="text-emerald-700 text-sm font-black uppercase tracking-widest">Financial Bills</h4>
                        </div>
                        {fuelBills.length === 0 ? (
                          <div className="text-slate-500 text-xs font-bold uppercase tracking-widest text-center py-4 bg-white/60 rounded-xl">No active receipts</div>
                        ) : (
                          <div className="space-y-2">
                            {fuelBills.map((bill, i) => (
                              <div key={i} className="flex justify-between items-center bg-white p-3.5 rounded-xl border border-emerald-100 shadow-sm">
                                <div><div className="text-emerald-600 font-black text-sm">+ {bill.liters_filled.toFixed(1)} L</div><div className="text-[10px] text-slate-500 font-bold">{new Date(bill.timestamp).toLocaleTimeString()}</div></div>
                                <div className="text-slate-800 font-mono font-bold text-lg">₹{bill.total_cost_inr.toLocaleString()}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-white/60 border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                        <Lock className="mx-auto text-slate-400 mb-3" size={28} />
                        <div className="text-slate-600 font-black text-xs uppercase tracking-widest">Financials Restricted</div>
                        <div className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-2">Requires FLEET_MANAGER Clearance</div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>

          {/* VIEW: FLEET ROSTER */}
          {currentView === 'fleet' && (
            <div className="absolute top-[70px] inset-x-0 bottom-0 p-10 overflow-y-auto">
              <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                  <h2 className="text-4xl font-black mb-2 text-slate-800 tracking-tight">Fleet Roster</h2>
                  <p className="text-slate-600 font-bold">Search, filter, and monitor all active units across sectors.</p>
                </div>
                
                <div className="flex justify-between items-center glass-panel p-3 rounded-2xl mb-8 gap-4 shadow-sm">
                  <div className="relative flex-1 max-w-md ml-2">
                    <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                    <input type="text" placeholder="Search by Plate or Driver Name..." className="w-full bg-white/70 border border-slate-200 rounded-xl py-2.5 pl-10 pr-4 text-slate-800 focus:outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 transition-colors font-medium text-sm shadow-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                  </div>
                  <div className="flex gap-2 mr-2">
                    {['ALL', 'NORMAL', 'WARNING', 'CRITICAL'].map(f => (
                      <button key={f} onClick={() => setRosterFilter(f)} className={`px-4 py-2 rounded-xl text-xs font-black tracking-widest transition-all border ${rosterFilter === f ? 'bg-violet-600 text-white border-violet-500 shadow-md shadow-violet-500/20' : 'bg-white/60 text-slate-500 border-white hover:text-slate-800 hover:bg-white'}`}>{f}</button>
                    ))}
                  </div>
                </div>
                
                <div className="glass-panel rounded-3xl overflow-hidden shadow-xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white/40 border-b border-white">
                        <th className="p-5 cursor-pointer hover:text-slate-800 text-slate-500 transition-colors" onClick={() => setSortBy('plate')}><div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest">Vehicle Identity <ArrowUpDown size={14}/></div></th>
                        <th className="p-5 cursor-pointer hover:text-slate-800 text-slate-500 transition-colors" onClick={() => setSortBy('status')}><div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest">System State <ArrowUpDown size={14}/></div></th>
                        <th className="p-5 cursor-pointer hover:text-slate-800 text-slate-500 transition-colors" onClick={() => setSortBy('speed')}><div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest">Speed <ArrowUpDown size={14}/></div></th>
                        <th className="p-5 cursor-pointer hover:text-slate-800 text-slate-500 transition-colors" onClick={() => setSortBy('fuel')}><div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest">Fuel Level <ArrowUpDown size={14}/></div></th>
                      </tr>
                    </thead>
                    <tbody>
                      {processedRoster.length === 0 ? (
                        <tr><td colSpan="4" className="text-center p-12 text-slate-500 font-bold uppercase tracking-widest text-sm">No vehicles match current filters.</td></tr>
                      ) : processedRoster.map(v => {
                        const status = v.telemetry?.status || 'NORMAL';
                        let badgeStyle = "bg-emerald-50 text-emerald-600 border-emerald-200";
                        if (status.includes('TRAFFIC') || status.includes('REST')) badgeStyle = "bg-amber-50 text-amber-600 border-amber-200";
                        else if (status !== 'NORMAL') badgeStyle = "bg-red-50 text-red-600 border-red-200";
                        
                        return (
                          <tr key={v.vehicle_id} className="border-b border-white/50 hover:bg-white/60 cursor-pointer transition-colors" onClick={() => handleSelectVehicle(v.vehicle_id)}>
                            <td className="p-5">
                              <div className="font-black text-slate-800 text-lg tracking-wide">{v.license_plate}</div>
                              <div className="text-xs text-slate-500 mt-1.5 flex items-center gap-1.5 font-bold"><User size={12}/> {v.driver_name || 'Unknown'}</div>
                            </td>
                            <td className="p-5"><span className={`inline-flex items-center px-3 py-1 rounded-md text-[10px] font-black tracking-widest uppercase border ${badgeStyle}`}>{status.replace('_', ' ')}</span></td>
                            <td className="p-5 font-mono text-violet-600 font-bold text-lg">{v.telemetry?.speed_kmh} <span className="text-xs text-slate-400">km/h</span></td>
                            <td className="p-5 font-mono text-emerald-600 font-bold text-lg">{v.telemetry?.fuel_percent}%</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          
          {/* VIEW: ANALYTICS */}
          {currentView === 'analytics' && authUser.role !== 'DISPATCHER' && (
            <div className="absolute top-[70px] inset-x-0 bottom-0 p-10 overflow-y-auto">
               <div className="max-w-6xl mx-auto">
                <div className="mb-8">
                  <h2 className="text-4xl font-black mb-2 text-slate-800 tracking-tight">Anomaly Analytics</h2>
                  <p className="text-slate-600 font-bold">Stateful Complex Event Processing (CEP) engine logs.</p>
                </div>
                <div className="glass-panel rounded-3xl overflow-hidden shadow-xl">
                  <table className="w-full text-left border-collapse">
                    <thead><tr className="bg-white/40 border-b border-white"><th className="p-5 text-slate-500 text-[11px] font-black uppercase tracking-widest">Time Resolved</th><th className="p-5 text-slate-500 text-[11px] font-black uppercase tracking-widest">Vehicle</th><th className="p-5 text-slate-500 text-[11px] font-black uppercase tracking-widest">Recorded Issue</th><th className="p-5 text-slate-500 text-[11px] font-black uppercase tracking-widest">Duration</th></tr></thead>
                    <tbody>
                      {anomalyLogs.map(log => (
                        <tr key={log.id} className="border-b border-white/50 hover:bg-white/60 cursor-pointer transition-colors" onClick={() => handleSelectVehicle(log.vehicle_id)}>
                          <td className="p-5 font-mono text-sm text-slate-600">{new Date(log.resolved_at).toLocaleTimeString()}</td>
                          <td className="p-5 font-black text-slate-800">{log.license_plate}</td>
                          <td className="p-5"><span className="inline-flex items-center px-3 py-1 rounded-md text-[10px] font-black tracking-widest uppercase border bg-red-100 text-red-700 border-red-200 shadow-sm">{log.anomaly_type.replace('_', ' ')}</span></td>
                          <td className="p-5 font-mono text-amber-600 font-bold text-lg">{log.duration_seconds} <span className="text-xs text-slate-400">sec</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: NOC CONTACT */}
          {currentView === 'contact' && (
            <div className="absolute top-[70px] inset-x-0 bottom-0 p-10 overflow-y-auto">
              <div className="max-w-7xl mx-auto flex gap-8">
                
                {/* Left Column: Ticketing System */}
                <div className="flex-1 flex flex-col h-[calc(100vh-140px)]">
                  <div className="mb-6">
                    <h2 className="text-4xl font-black mb-2 text-slate-800 tracking-tight">NOC Support Center</h2>
                    <p className="text-slate-600 font-bold">Live ticketing and emergency dispatch coordination.</p>
                  </div>
                  
                  <div className="flex-1 glass-panel rounded-3xl overflow-hidden flex flex-col shadow-xl">
                    <div className="flex-1 p-6 overflow-y-auto space-y-4">
                      {tickets.map(t => (
                        <div key={t.id} className="glass-card p-4 rounded-2xl">
                          <div className="flex justify-between items-center mb-2">
                            <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">{t.time}</span>
                            <span className={`text-[9px] font-black tracking-widest uppercase px-2 py-1 rounded-md border shadow-sm ${t.status === 'PENDING' ? 'bg-amber-50 text-amber-600 border-amber-200' : t.status === 'INVESTIGATING' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'}`}>
                              {t.status}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-slate-800">{t.text}</p>
                        </div>
                      ))}
                    </div>
                    <div className="p-4 bg-white/40 border-t border-white/50">
                      <form onSubmit={handleSendTicket} className="flex gap-3">
                        <input value={ticketInput} onChange={e => setTicketInput(e.target.value)} placeholder="Describe your system issue or dispatch emergency..." className="flex-1 bg-white/70 border border-white rounded-xl py-3 px-4 text-slate-800 focus:outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 text-sm shadow-sm transition-all"/>
                        <button type="submit" className="bg-violet-600 hover:bg-violet-500 text-white p-3 rounded-xl transition-all shadow-md shadow-violet-500/30">
                          <Send size={20}/>
                        </button>
                      </form>
                    </div>
                  </div>
                </div>

                {/* Right Column: Hotline Info */}
                <div className="w-[350px] space-y-6 pt-[88px]">
                  <div className="glass-panel rounded-3xl p-6 shadow-xl">
                    <div className="flex items-center gap-3 mb-5">
                      <ShieldCheck className="text-blue-500" size={24}/>
                      <h3 className="text-slate-800 font-black uppercase tracking-widest">Emergency Hotlines</h3>
                    </div>
                    <div className="space-y-4">
                      <div className="glass-card p-4 rounded-xl">
                        <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Fleet Commander</div>
                        <div className="text-violet-600 font-bold font-mono text-lg">+91 98765-43210</div>
                      </div>
                      <div className="glass-card p-4 rounded-xl">
                        <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Server Infrastructure</div>
                        <div className="text-violet-600 font-bold font-mono text-lg">sysadmin@project.os</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: SETTINGS */}
          {currentView === 'settings' && (
            <div className="absolute top-[70px] inset-x-0 bottom-0 p-10 overflow-y-auto">
              <div className="max-w-5xl mx-auto">
                <div className="mb-8">
                  <h2 className="text-4xl font-black mb-2 text-slate-800 tracking-tight">System Configuration</h2>
                  <p className="text-slate-600 font-bold">Manage global preferences and view infrastructure health.</p>
                </div>
                
                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-8">
                    <div className="glass-panel rounded-3xl p-8 shadow-xl">
                      <h3 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-6 border-b border-white pb-3">User Profile</h3>
                      <div className="flex items-center gap-4 mb-6">
                        <div className="w-16 h-16 rounded-2xl bg-violet-100 flex items-center justify-center font-black text-3xl text-violet-600 border border-violet-200 shadow-sm">
                          {authUser.username.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-2xl font-black text-slate-800">{authUser.username}</div>
                          <div className="text-sm font-mono text-violet-500 font-bold mt-1">{authUser.role.replace('_', ' ')}</div>
                        </div>
                      </div>
                      <div className="glass-card p-4 rounded-xl">
                        <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Assigned Department</div>
                        <div className="text-slate-800 font-bold">{authUser.department.replace('_', ' ')}</div>
                      </div>
                    </div>

                    <div className="glass-panel rounded-3xl p-8 shadow-xl">
                      <h3 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-6 border-b border-white pb-3">Preferences</h3>
                      <div className="space-y-4">
                        <div className="flex justify-between items-center glass-card p-4 rounded-xl cursor-pointer hover:bg-white/60 transition-colors" onClick={() => setAutoRefresh(!autoRefresh)}>
                          <div>
                            <div className="text-slate-800 font-bold text-sm mb-0.5">Live Map Auto-Refresh</div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Sync with Redis Stream</div>
                          </div>
                          {autoRefresh ? <ToggleRight size={28} className="text-violet-600 drop-shadow-sm"/> : <ToggleLeft size={28} className="text-slate-400"/>}
                        </div>
                        <div className="flex justify-between items-center glass-card p-4 rounded-xl cursor-pointer hover:bg-white/60 transition-colors" onClick={() => setAudioEnabled(!audioEnabled)}>
                          <div>
                            <div className="text-slate-800 font-bold text-sm mb-0.5">Audio Alerts</div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Play sound on critical anomaly</div>
                          </div>
                          {audioEnabled ? <ToggleRight size={28} className="text-emerald-500 drop-shadow-sm"/> : <ToggleLeft size={28} className="text-slate-400"/>}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-8">
                    <div className="glass-panel rounded-3xl p-8 shadow-xl">
                      <h3 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-6 border-b border-white pb-3 flex items-center gap-2">
                        <ActivitySquare size={16}/> Infrastructure Health
                      </h3>
                      <div className="space-y-6">
                        <ProgressBar label="TimescaleDB Usage" value={42.5} colorClass="bg-blue-500" />
                        <ProgressBar label="Redis Memory (Upstash)" value={18.2} colorClass="bg-fuchsia-500" />
                        <ProgressBar label="Node.js CPU Load" value={65.8} colorClass="bg-emerald-500" />
                      </div>
                    </div>

                    <div className="glass-panel rounded-3xl p-8 shadow-xl relative overflow-hidden">
                      <h3 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-6 border-b border-white pb-3">Data Retention Policy</h3>
                      
                      {authUser.role !== 'SUPER_ADMIN' ? (
                        <div className="absolute inset-0 bg-white/50 backdrop-blur-md flex flex-col items-center justify-center z-10 text-center p-6 border border-white/80 rounded-3xl">
                          <Lock className="text-slate-500 mb-3" size={32}/>
                          <div className="text-slate-800 font-black text-sm uppercase tracking-widest">Access Restricted</div>
                          <div className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-1">Requires SUPER_ADMIN Clearance</div>
                        </div>
                      ) : null}
                      
                      <div className="space-y-3 opacity-60">
                        <div className="glass-card p-4 rounded-xl">
                          <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Telemetry History</div>
                          <div className="text-slate-800 font-bold text-sm">Delete after 30 days</div>
                        </div>
                        <div className="glass-card p-4 rounded-xl">
                          <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Financial Ledgers</div>
                          <div className="text-slate-800 font-bold text-sm">Keep indefinitely</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* ------------------------------------------------------------------- */}
        {/* NEW: PHASE 1 LOGISTICS COPILOT CHAT UI                               */}
        {/* ------------------------------------------------------------------- */}
        
        {/* Chat Toggle FAB */}
        <button 
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="fixed bottom-8 right-8 z-[600] w-14 h-14 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-full flex items-center justify-center text-white shadow-xl hover:shadow-2xl hover:scale-105 transition-all border border-white/50"
        >
          {isChatOpen ? <X size={24} /> : <MessageCircle size={24} />}
        </button>

        {/* Floating Chat Window */}
        <div className={`fixed bottom-28 right-8 z-[600] w-[400px] h-[500px] glass-panel rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300 origin-bottom-right ${isChatOpen ? 'scale-100 opacity-100' : 'scale-0 opacity-0 pointer-events-none'}`}>
          
          <div className="bg-gradient-to-r from-violet-600 to-cyan-500 p-5 flex items-center gap-3 text-white shadow-md border-b border-white/20">
            <div className="bg-white/20 p-2 rounded-xl border border-white/30 backdrop-blur-md"><Bot size={20}/></div>
            <div>
              <div className="font-black tracking-widest text-sm">LOGISTICS COPILOT</div>
              <div className="text-[10px] text-violet-100 uppercase tracking-widest font-bold">Phase 1 AI Online</div>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white/40" ref={chatScrollRef}>
            {chatMessages.map(msg => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-3.5 rounded-2xl text-sm shadow-sm ${msg.sender === 'user' ? 'bg-violet-600 text-white rounded-br-sm' : 'bg-white border border-slate-200 text-slate-700 rounded-bl-sm font-medium'}`}>
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="p-4 bg-white/70 border-t border-white backdrop-blur-md flex gap-2">
            <input 
              type="text" 
              value={chatInput} 
              onChange={(e) => setChatInput(e.target.value)} 
              placeholder="Ask the AI a question..." 
              className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 focus:outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 shadow-sm"
            />
            <button type="submit" className="bg-violet-100 text-violet-600 hover:bg-violet-600 hover:text-white p-3 rounded-xl transition-all shadow-sm">
              <Send size={18}/>
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}