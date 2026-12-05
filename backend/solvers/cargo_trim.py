import sqlite3
from typing import Dict, Any, List

# Boeing 777-300ER Weight & Balance Constants
BOEING_OEW_KG = 52000.0   # Operational Empty Weight (baseline)
BOEING_OEW_ARM_M = 24.5   # Base CG Arm
LEMAC_M = 22.9            # Leading Edge Mean Aerodynamic Chord (balanced baseline -> ~22.0% MAC)
MAC_M = 7.0               # Mean Aerodynamic Chord length
MIN_SAFE_MAC = 14.0       # Minimum certified safe takeoff % MAC
MAX_SAFE_MAC = 32.5       # Maximum certified safe takeoff % MAC

HOLD_ARMS = {
    'FWD_HOLD': 14.2,
    'AFT_HOLD': 29.8,
    'BULK_HOLD': 38.5
}

def compute_aircraft_trim_and_dg(conn: sqlite3.Connection, flight_id: str, sim_time: str, log_violations: bool = True) -> Dict[str, Any]:
    """
    Module 4: Belly-Cargo Hazard Matrix & Physics CG Auditor
    - Enforces IATA Dangerous Goods segregation rules:
      * BLOCK DRY_ICE + LIVE_ANIMAL in same hold (IATA 9.3 Asphyxiation hazard)
      * BLOCK FLAMMABLE + OXIDIZER or LITHIUM_BAT + FLAMMABLE in same hold
    - Calculates real-time Center of Gravity (% MAC):
      * CG_datum = Sum(W_i * A_i) / Sum(W_i)
      * % MAC = ((CG_datum - LEMAC) / MAC) * 100
      * Safe range: 14.0% <= % MAC <= 32.5%
    - Violations trigger LOADSHEET LOCKOUT with explainable audit log.
    """
    cursor = conn.cursor()
    cursor.execute("""
        SELECT item_id, flight_id, hold_zone, hazard_class, weight_kg, arm_meters
        FROM cargo_items
        WHERE flight_id = ?
        ORDER BY item_id ASC
    """, (flight_id,))
    items = [dict(row) for row in cursor.fetchall()]

    violations = []

    # 1. IATA Dangerous Goods Segregation Check
    holds: Dict[str, List[Dict[str, Any]]] = {'FWD_HOLD': [], 'AFT_HOLD': [], 'BULK_HOLD': []}
    for item in items:
        zone = item['hold_zone']
        if zone in holds:
            holds[zone].append(item)

    for zone, z_items in holds.items():
        hazards = [it['hazard_class'] for it in z_items]

        if 'DRY_ICE' in hazards and 'LIVE_ANIMAL' in hazards:
            violations.append(
                f"IATA DG VIOLATION in {zone}: DRY_ICE and LIVE_ANIMAL co-loaded. "
                f"CO2 sublimation asphyxiation hazard (IATA Rule 9.3)."
            )

        if 'FLAMMABLE' in hazards and 'OXIDIZER' in hazards:
            violations.append(
                f"IATA DG VIOLATION in {zone}: Incompatible FLAMMABLE (Class 3) and OXIDIZER (Class 5.1) co-loaded."
            )

        if 'LITHIUM_BAT' in hazards and 'FLAMMABLE' in hazards:
            violations.append(
                f"IATA DG VIOLATION in {zone}: Class 9 LITHIUM_BAT (UN3480) co-loaded with Class 3 FLAMMABLE."
            )

    # 2. Physics Weight & Balance (% MAC) Calculation
    total_weight = BOEING_OEW_KG
    total_moment = BOEING_OEW_KG * BOEING_OEW_ARM_M

    for item in items:
        w = item['weight_kg']
        a = item['arm_meters']
        total_weight += w
        total_moment += (w * a)

    cg_datum = total_moment / total_weight if total_weight > 0 else BOEING_OEW_ARM_M
    percent_mac = round(((cg_datum - LEMAC_M) / MAC_M) * 100, 2)

    is_trim_safe = (MIN_SAFE_MAC <= percent_mac <= MAX_SAFE_MAC)
    if not is_trim_safe:
        trim_status = (
            "AFT LIMIT EXCEEDED (Tail Heavy - Loss of Pitch Authority)"
            if percent_mac > MAX_SAFE_MAC
            else "FWD LIMIT EXCEEDED (Nose Heavy - Insufficient Rotation Authority)"
        )
        violations.append(
            f"AERODYNAMIC TRIM BREACH: Takeoff % MAC = {percent_mac}%. {trim_status}. Safe limits: {MIN_SAFE_MAC}% - {MAX_SAFE_MAC}%."
        )

    is_loadsheet_cleared = (len(violations) == 0)

    if not is_loadsheet_cleared and log_violations:
        msg = f"LOADSHEET LOCKOUT on {flight_id}: " + " | ".join(violations)
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CARGO_TRIM', 'CRITICAL', ?)
        """, (sim_time, msg))
        conn.commit()

    return {
        'flight_id': flight_id,
        'total_weight_kg': round(total_weight, 1),
        'cg_datum_m': round(cg_datum, 3),
        'percent_mac': percent_mac,
        'min_safe_mac': MIN_SAFE_MAC,
        'max_safe_mac': MAX_SAFE_MAC,
        'is_trim_safe': is_trim_safe,
        'is_loadsheet_cleared': is_loadsheet_cleared,
        'violations': violations,
        'items': items
    }
