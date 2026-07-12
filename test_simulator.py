import pytest
from fleet_simulator import Vehicle

# ==========================================
# UNIT TESTS FOR VEHICLE CLASS
# ==========================================

def test_vehicle_initialization():
    """Test if a vehicle initializes with correct default values"""
    v = Vehicle("uuid-123", "MH-01-TEST", 19.1235, 72.9125)
    
    assert v.vehicle_id == "uuid-123"
    assert v.license_plate == "MH-01-TEST"
    assert v.is_active is True
    assert v.gps_signal_lost is False
    assert 40.0 <= v.fuel_level_percent <= 100.0

def test_vehicle_normal_movement():
    """Test if moving actually changes the GPS coordinates"""
    v = Vehicle("uuid-123", "MH-01-TEST", 19.1235, 72.9125)
    
    initial_lat = v.lat
    initial_lng = v.lng
    
    # Force a normal state
    v.gps_signal_lost = False
    v.speed_kmh = 50.0 
    
    v.move()
    
    # After moving, coordinates should NOT be exactly the same
    assert v.lat != initial_lat or v.lng != initial_lng

def test_vehicle_out_of_fuel_logic():
    """Test if the vehicle shuts down when fuel reaches 0"""
    v = Vehicle("uuid-123", "MH-01-TEST", 19.1235, 72.9125)
    
    # Artificially drain fuel to just above 0
    v.fuel_level_percent = 0.001 
    
    v.move() # This move should drain the last bit of fuel
    
    assert v.fuel_level_percent == 0
    assert v.is_active is False
    assert v.anomaly_status == "OUT_OF_FUEL"
    
def test_gps_loss_payload():
    """Test if the payload hides location data when GPS is lost"""
    v = Vehicle("uuid-123", "MH-01-TEST", 19.1235, 72.9125)
    
    # Force GPS signal loss
    v.gps_signal_lost = True
    v.anomaly_status = "GPS_LOST"
    
    payload = v.get_telemetry_payload()
    
    # The location field should be None (null in JSON) if GPS is lost
    assert payload["location"] is None
    assert payload["telemetry"]["status"] == "GPS_LOST"