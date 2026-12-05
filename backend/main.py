import asyncio
import json
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional

from database import get_db, init_db
from seeder import seed_database
from solvers.gate_allocator import solve_gate_allocations
from solvers.turnaround_cpm import solve_turnaround_cpm
from solvers.apron_deadlock import solve_apron_deadlock, reset_alley_mutex, ALLEYWAY_MUTEX
from solvers.cargo_trim import compute_aircraft_trim_and_dg
from solvers.baggage_triage import solve_baggage_triage

# Global Simulation State
class SimEngine:
    def __init__(self):
        self.sim_minute = 360  # Starts at 06:00
        self.tick_counter = 0
        self.is_running = True
        self.speed_multiplier = 1  # 1x, 2x, 5x
        self.connected_clients: List[WebSocket] = []
        self.state_version = 1

    def get_time_str(self) -> str:
        hh = (self.sim_minute // 60) % 24
        mm = self.sim_minute % 60
        return f"{hh:02d}:{mm:02d}"

sim = SimEngine()

async def simulation_tick_loop():
    """Background simulation ticker delivering updates every second."""
    while True:
        await asyncio.sleep(1.0)
        if sim.is_running:
            sim.tick_counter += 1
            # At 1x: advance 1 sim-min every 3 seconds; 2x: 1 min every 1s; 5x: 2 min every 1s
            if sim.speed_multiplier == 1:
                step = 1 if (sim.tick_counter % 3 == 0) else 0
            elif sim.speed_multiplier == 2:
                step = 1
            else:
                step = 2

            if step > 0:
                sim.sim_minute += step
                # Auto-cycle wave if simulation exceeds 10:30 (630m) so twin stays active
                if sim.sim_minute >= 630:
                    sim.sim_minute = 360
                    reset_alley_mutex()
                    seed_database()
                    sim.state_version += 1

                time_str = sim.get_time_str()
                try:
                    conn = get_db()
                    solve_apron_deadlock(conn, time_str, sim.sim_minute, tick_advance=step)
                    solve_baggage_triage(conn, time_str)
                    conn.close()
                except Exception as e:
                    print("Error in background solvers:", e)

            await broadcast_state()

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_database()
    reset_alley_mutex()
    task = asyncio.create_task(simulation_tick_loop())
    yield
    task.cancel()

app = FastAPI(title="Airport Operations Control Center (AOCC) Digital Twin API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic Request Models
class GateLockRequest(BaseModel):
    gate_id: str
    is_locked: int
    flight_id: Optional[str] = None

class CargoMoveRequest(BaseModel):
    item_id: str
    flight_id: str
    target_hold: str

class ChaosTriggerRequest(BaseModel):
    chaos_type: str  # 'STORM', 'FUEL_DELAY', 'PUSHBACK_GRIDLOCK', 'CARGO_HAZARD', 'LATE_BAG'

async def broadcast_state():
    if not sim.connected_clients:
        return

    state = get_full_aocc_state()
    msg = json.dumps(state)
    for client in list(sim.connected_clients):
        try:
            await client.send_text(msg)
        except Exception:
            if client in sim.connected_clients:
                sim.connected_clients.remove(client)

def get_full_aocc_state():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM gates")
    gates = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT * FROM flights ORDER BY estimated_arr ASC")
    flights = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT * FROM audit_logs ORDER BY log_id DESC LIMIT 50")
    audit_logs = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT * FROM transfer_bags")
    transfer_bags = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT * FROM cargo_items")
    cargo_items = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT * FROM turnaround_tasks")
    turnaround_tasks = [dict(r) for r in cursor.fetchall()]

    conn.close()

    return {
        "sim_minute": sim.sim_minute,
        "sim_time": sim.get_time_str(),
        "is_running": sim.is_running,
        "speed": sim.speed_multiplier,
        "state_version": sim.state_version,
        "alley_mutex": {
            "ALLEY_A": ALLEYWAY_MUTEX['ALLEY_A']['flight_id'] if ALLEYWAY_MUTEX['ALLEY_A'] else None,
            "ALLEY_B": ALLEYWAY_MUTEX['ALLEY_B']['flight_id'] if ALLEYWAY_MUTEX['ALLEY_B'] else None,
        },
        "gates": gates,
        "flights": flights,
        "audit_logs": audit_logs,
        "transfer_bags": transfer_bags,
        "cargo_items": cargo_items,
        "turnaround_tasks": turnaround_tasks,
    }

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    sim.connected_clients.append(websocket)
    await websocket.send_text(json.dumps(get_full_aocc_state()))
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in sim.connected_clients:
            sim.connected_clients.remove(websocket)

@app.get("/api/state")
def get_state():
    return get_full_aocc_state()

@app.post("/api/sim/control")
async def control_sim(action: str, speed: Optional[int] = None):
    if action == "play":
        sim.is_running = True
    elif action == "pause":
        sim.is_running = False
    elif action == "speed" and speed in [1, 2, 5]:
        sim.speed_multiplier = speed
    sim.state_version += 1
    await broadcast_state()
    return {"status": "ok", "is_running": sim.is_running, "speed": sim.speed_multiplier}

@app.post("/api/reset")
async def reset_simulation():
    sim.sim_minute = 360
    sim.is_running = True
    sim.speed_multiplier = 1
    reset_alley_mutex()
    seed_database()
    sim.state_version += 1
    await broadcast_state()
    return {"status": "reset_successful"}

@app.post("/api/gates/lock")
async def toggle_gate_lock(req: GateLockRequest):
    conn = get_db()
    cursor = conn.cursor()

    if req.flight_id:
        cursor.execute("SELECT flight_id FROM flights WHERE flight_id = ?", (req.flight_id,))
    else:
        # Pick the currently active or earliest unresolved flight at this gate
        cursor.execute("""
            SELECT flight_id FROM flights
            WHERE assigned_gate = ? AND status != 'RESOLVED'
            ORDER BY CASE WHEN estimated_arr <= ? THEN 0 ELSE 1 END, estimated_arr ASC
            LIMIT 1
        """, (req.gate_id, sim.sim_minute))
    row = cursor.fetchone()

    if row:
        flight_id = row['flight_id']
        cursor.execute("UPDATE flights SET is_gate_locked = ? WHERE flight_id = ?", (req.is_locked, flight_id))
        lock_status = "LOCKED (Human override — solvers cannot move)" if req.is_locked else "UNLOCKED"
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'GATE_SOLVER', 'INFO', ?)
        """, (sim.get_time_str(), f"Gate {req.gate_id} manual override: {flight_id} {lock_status}."))
    conn.commit()
    conn.close()
    sim.state_version += 1
    await broadcast_state()
    return {"status": "ok", "gate_id": req.gate_id, "is_locked": req.is_locked}

@app.get("/api/turnaround/cpm/{flight_id}")
def get_flight_cpm(flight_id: str):
    conn = get_db()
    res = solve_turnaround_cpm(conn, flight_id, sim.get_time_str())
    conn.close()
    return res

@app.get("/api/cargo/trim/{flight_id}")
def get_cargo_trim(flight_id: str, log: bool = False):
    conn = get_db()
    res = compute_aircraft_trim_and_dg(conn, flight_id, sim.get_time_str(), log_violations=log)
    conn.close()
    return res

@app.post("/api/cargo/move")
async def move_cargo(req: CargoMoveRequest):
    conn = get_db()
    cursor = conn.cursor()
    arm_meters = 14.2 if req.target_hold == 'FWD_HOLD' else (29.8 if req.target_hold == 'AFT_HOLD' else 38.5)
    cursor.execute("""
        UPDATE cargo_items
        SET hold_zone = ?, arm_meters = ?
        WHERE item_id = ? AND flight_id = ?
    """, (req.target_hold, arm_meters, req.item_id, req.flight_id))
    conn.commit()

    res = compute_aircraft_trim_and_dg(conn, req.flight_id, sim.get_time_str(), log_violations=True)

    msg = f"Cargo shifted: {req.item_id} -> {req.target_hold} (Arm {arm_meters}m). Computed % MAC = {res['percent_mac']}% ({'SAFE' if res['is_loadsheet_cleared'] else 'LOCKED OUT'})."
    cursor.execute("""
        INSERT INTO audit_logs (sim_time, module, severity, message)
        VALUES (?, 'CARGO_TRIM', ?, ?)
    """, (sim.get_time_str(), 'INFO' if res['is_loadsheet_cleared'] else 'WARNING', msg))
    conn.commit()
    conn.close()
    sim.state_version += 1
    await broadcast_state()
    return res

@app.post("/api/chaos")
async def trigger_chaos(req: ChaosTriggerRequest):
    conn = get_db()
    cursor = conn.cursor()
    sim_time = sim.get_time_str()

    if req.chaos_type == 'STORM':
        storm_flights = ['6E-204', 'SG-412', 'AI-102', 'UK-814']
        for f in storm_flights:
            cursor.execute("UPDATE flights SET estimated_arr = estimated_arr + 30, status = 'DELAYED' WHERE flight_id = ?", (f,))

        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CHAOS_SIM', 'CRITICAL', 'CHAOS INJECTED: 30m Convective Weather Storm cell over approach corridor. Applied +30m arrival delay to 6E-204, SG-412, AI-102, UK-814.')
        """, (sim_time,))
        conn.commit()

        solve_gate_allocations(conn, sim_time)
        solve_baggage_triage(conn, sim_time)

    elif req.chaos_type == 'FUEL_DELAY':
        cursor.execute("""
            UPDATE turnaround_tasks
            SET delay_min = delay_min + 18, status = 'DELAYED'
            WHERE flight_id = 'SG-412' AND task_name = 'REFUELING'
        """)
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CHAOS_SIM', 'WARNING', 'CHAOS INJECTED: Fuel hydrant pump fault on SG-412 (Gate A2). Added +18m delay to REFUELING task.')
        """, (sim_time,))
        conn.commit()

        solve_turnaround_cpm(conn, 'SG-412', sim_time)

    elif req.chaos_type == 'PUSHBACK_GRIDLOCK':
        cursor.execute("UPDATE flights SET status = 'CONFLICT' WHERE flight_id IN ('AI-102', 'UK-814')")
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CHAOS_SIM', 'CRITICAL', 'CHAOS INJECTED: Simultaneous pushback requested by AI-102 and UK-814 into single-lane cul-de-sac ALLEY_B.')
        """, (sim_time,))
        conn.commit()

        solve_apron_deadlock(conn, sim_time, sim.sim_minute, tick_advance=0)

    elif req.chaos_type == 'CARGO_HAZARD':
        # Move ULD-104 (DRY_ICE) into BULK_HOLD with ULD-106 (LIVE_ANIMAL) AND push ULD-101 aft if needed
        cursor.execute("""
            UPDATE cargo_items
            SET hold_zone = 'BULK_HOLD', arm_meters = 38.5
            WHERE item_id = 'ULD-104' AND flight_id = 'AI-102'
        """)
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CHAOS_SIM', 'CRITICAL', 'CHAOS INJECTED: Unauthorized ramp load transfer: ULD-104 (DRY_ICE) placed in BULK_HOLD alongside ULD-106 (LIVE_ANIMAL) on AI-102.')
        """, (sim_time,))
        conn.commit()

        compute_aircraft_trim_and_dg(conn, 'AI-102', sim_time, log_violations=True)

    elif req.chaos_type == 'LATE_BAG':
        # Delay inbound AI-652 by +18m so BAG-8843 (AI-652 -> EK-501) MCT slack drops from 25m to 7m (<15m)
        cursor.execute("""
            UPDATE flights
            SET estimated_arr = estimated_arr + 18, status = 'DELAYED'
            WHERE flight_id = 'AI-652'
        """)
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CHAOS_SIM', 'WARNING', 'CHAOS INJECTED: Late inbound baggage arrival on AI-652 (+18m). Connecting BAG-8843 (AI-652 -> EK-501) MCT slack fell below 15m.')
        """, (sim_time,))
        conn.commit()

        solve_baggage_triage(conn, sim_time)

    conn.commit()
    conn.close()
    sim.state_version += 1
    await broadcast_state()
    return {"status": "chaos_injected", "type": req.chaos_type}
