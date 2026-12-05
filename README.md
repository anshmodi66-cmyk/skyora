# Airport Operations Control Center (AOCC) Digital Twin

An industrial-grade, full-stack, zero-cost digital twin for modern airport operations. It provides real-time apron monitoring, mathematical and physics solvers for turnaround critical paths, apron cul-de-sac deadlock prevention, IATA dangerous goods segregation & % MAC center-of-gravity calculations, and Minimum Connect Time (MCT) baggage triage.

---

## 🚀 Quick Start Commands (Windows PowerShell)

### 1. Start the Backend Server (FastAPI + WebSockets + SQLite3)
Open a PowerShell terminal and run:
```powershell
cd C:\Users\_7ansh_\.antigravity\skyora\airport-management-aocc\backend
.\venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
- API Base: `http://127.0.0.1:8000`
- API Docs: `http://127.0.0.1:8000/docs`
- WebSocket: `ws://127.0.0.1:8000/ws`

### 2. Start the Frontend Application (React + Vite + Tailwind + Recharts)
Open a second PowerShell terminal and run:
```powershell
cd C:\Users\_7ansh_\.antigravity\skyora\airport-management-aocc\frontend
npm run dev
```
- Web Application UI: `http://127.0.0.1:5173`

---

## 🏛️ System Architecture & 5 Algorithmic Solvers

1. **Gate Allocator (`solvers/gate_allocator.py`)**:
   - Enforces Hard Constraints: wingspan limits (36m Pier A Domestic, 65m Pier B International), customs zone matching, and 20-minute turnaround clearance buffer.
   - Respects human supervisor override: flights with `is_gate_locked = 1` are permanently anchored and cannot be moved by automated reallocations.
   - Evaluates Soft Constraints: Minimizes apron walking distance penalty for connecting transfer baggage.

2. **Turnaround CPM Tracker (`solvers/turnaround_cpm.py`)**:
   - Models turnaround tasks as a Directed Acyclic Graph (DAG) with forward (ES, EF) and backward (LS, LF) passes.
   - Computes slack (`LS - ES`); marks zero-slack tasks as `is_critical = 1`.
   - Automatically detects delays on critical tasks and dispatches Reserve Ground Crew G-04 to slash delay by up to 50%.

3. **Apron Cul-de-Sac Deadlock Guard (`solvers/apron_deadlock.py`)**:
   - Prevents nose-to-nose deadlocks in single-lane terminal cul-de-sacs (`ALLEY_A` and `ALLEY_B`).
   - Prioritizes earlier scheduled departures (`PUSHBACK_ACTIVE`) and holds conflicting aircraft at the gate (`HOLDING_ALLEY`).

4. **Belly-Cargo Hazard & Physics CG Trim Auditor (`solvers/cargo_trim.py`)**:
   - Enforces IATA Dangerous Goods segregation rules (blocks `DRY_ICE` + `LIVE_ANIMAL` co-loading due to CO2 asphyxiation risks; blocks `FLAMMABLE` + `OXIDIZER` or `LITHIUM_BAT`).
   - Calculates moment arms and real-time Center of Gravity (% MAC) against certified takeoff boundaries (14.0% to 32.5% MAC).
   - Any breach triggers an immediate LOADSHEET LOCKOUT, blocking flight dispatch.

5. **Predictive Baggage Hot-Router (`solvers/baggage_triage.py`)**:
   - Computes live Minimum Connect Time slack: `MCT Slack = outbound.dep - inbound.arr - 15m`.
   - When slack falls below 15 minutes, automatically marks luggage as hot transfer, changes checkpoint to `EXPRESS_CART`, and bypasses conveyor sorting with direct tarmac runners.

---

## 🎮 Presentation Chaos Injection Buttons
Located persistently at the top of the application:
1. **30m Weather Storm**: Delays 4 inbound flights, triggering the Gate Allocator to resolve buffer overlaps and Baggage Router alerts.
2. **Delay Fuel (+18m)**: Injects refueling delay on SG-412, activating CPM recalculations and backup crew dispatch.
3. **Pushback Gridlock**: Simulates simultaneous pushback requests for AI-102 and UK-814 in Alley B, triggering the cul-de-sac mutex hold.
4. **Cargo Hazard / Trim Test**: Moves Dry Ice next to Live Animals in the bulk hold, triggering an instant Loadsheet Lockout.
5. **Late Inbound Bag (<15m)**: Drops baggage slack to 8 minutes, dispatching an express tarmac runner.
