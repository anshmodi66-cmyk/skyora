import sqlite3
from typing import Dict, Any, List

# Single-lane alleyway lock manager state:
# alley_id -> {'flight_id': str, 'remaining_ticks': int} or None
ALLEYWAY_MUTEX: Dict[str, Any] = {
    'ALLEY_A': None,
    'ALLEY_B': None
}

def reset_alley_mutex():
    ALLEYWAY_MUTEX['ALLEY_A'] = None
    ALLEYWAY_MUTEX['ALLEY_B'] = None

def solve_apron_deadlock(conn: sqlite3.Connection, sim_time: str, sim_minute: int = 360, tick_advance: int = 0) -> List[Dict[str, Any]]:
    """
    Module 3: Apron Cul-de-Sac Alleyway Mutex / Banker's Deadlock Guard
    - Maintains single-lane mutual-exclusion locks per apron_alley_id ('ALLEY_A', 'ALLEY_B').
    - Evaluates flights actively requesting pushback (status in PUSHBACK_ACTIVE, HOLDING_ALLEY, CONFLICT)
      or whose scheduled departure window is active (sim_minute >= scheduled_dep - 3) and not yet RESOLVED.
    - Grants clearance to earlier/higher-priority departure (PUSHBACK_ACTIVE), holds conflicting
      aircraft at gate (HOLDING_ALLEY), and clears the mutex after pushback completes.
    """
    cursor = conn.cursor()
    actions = []

    # Step 1: Advance active pushbacks and release cleared alleyways
    for alley_id in ['ALLEY_A', 'ALLEY_B']:
        cursor.execute("""
            SELECT f.flight_id, f.assigned_gate
            FROM flights f
            JOIN gates g ON f.assigned_gate = g.gate_id
            WHERE g.apron_alley_id = ? AND f.status = 'PUSHBACK_ACTIVE'
        """, (alley_id,))
        active_rows = cursor.fetchall()

        if not active_rows:
            ALLEYWAY_MUTEX[alley_id] = None
            continue

        active_fid = active_rows[0]['flight_id']
        active_gate = active_rows[0]['assigned_gate']

        if ALLEYWAY_MUTEX[alley_id] is None or ALLEYWAY_MUTEX[alley_id]['flight_id'] != active_fid:
            ALLEYWAY_MUTEX[alley_id] = {'flight_id': active_fid, 'remaining_ticks': 10}
        elif tick_advance > 0:
            ALLEYWAY_MUTEX[alley_id]['remaining_ticks'] -= tick_advance
            if ALLEYWAY_MUTEX[alley_id]['remaining_ticks'] <= 0:
                cursor.execute("UPDATE flights SET status = 'RESOLVED' WHERE flight_id = ?", (active_fid,))
                cursor.execute("UPDATE turnaround_tasks SET status = 'DONE' WHERE flight_id = ?", (active_fid,))
                msg = f"ALLEY RELEASE [{alley_id}]: {active_fid} cleared {active_gate} taxiway. Alleyway mutex released."
                cursor.execute("""
                    INSERT INTO audit_logs (sim_time, module, severity, message)
                    VALUES (?, 'APRON_LOCK', 'INFO', ?)
                """, (sim_time, msg))
                ALLEYWAY_MUTEX[alley_id] = None
                actions.append({'alley': alley_id, 'action': 'RELEASE', 'flight_id': active_fid, 'reason': msg})

    # Step 2: Detect concurrent pushback candidates per alleyway
    cursor.execute("""
        SELECT f.flight_id, f.aircraft_type, f.scheduled_dep, f.status, f.assigned_gate, g.apron_alley_id
        FROM flights f
        JOIN gates g ON f.assigned_gate = g.gate_id
        WHERE f.status IN ('PUSHBACK_ACTIVE', 'HOLDING_ALLEY', 'CONFLICT')
           OR (f.status NOT IN ('RESOLVED') AND ? >= f.scheduled_dep - 3)
        ORDER BY f.scheduled_dep ASC
    """, (sim_minute,))
    candidates = [dict(row) for row in cursor.fetchall()]

    alleys: Dict[str, List[Dict[str, Any]]] = {'ALLEY_A': [], 'ALLEY_B': []}
    for c in candidates:
        alley = c.get('apron_alley_id', 'ALLEY_A')
        if alley in alleys:
            alleys[alley].append(c)

    for alley_id, flist in alleys.items():
        if not flist:
            continue

        active_pusher = next((f for f in flist if f['status'] == 'PUSHBACK_ACTIVE'), None)

        if active_pusher:
            for other in flist:
                if other['flight_id'] != active_pusher['flight_id'] and other['status'] != 'HOLDING_ALLEY':
                    cursor.execute("UPDATE flights SET status = 'HOLDING_ALLEY' WHERE flight_id = ?", (other['flight_id'],))
                    msg = (
                        f"APRON MUTEX [{alley_id}]: Cleared {active_pusher['flight_id']} ({active_pusher['assigned_gate']}). "
                        f"Holding {other['flight_id']} at {other['assigned_gate']} — single-lane cul-de-sac deadlock averted."
                    )
                    cursor.execute("""
                        INSERT INTO audit_logs (sim_time, module, severity, message)
                        VALUES (?, 'APRON_LOCK', 'WARNING', ?)
                    """, (sim_time, msg))
                    actions.append({'alley': alley_id, 'action': 'HOLD', 'flight_id': other['flight_id'], 'reason': msg})
        else:
            # Grant clearance to earliest scheduled departure when >=1 aircraft requests pushback
            flist.sort(key=lambda x: x['scheduled_dep'])
            granted = flist[0]
            cursor.execute("UPDATE flights SET status = 'PUSHBACK_ACTIVE' WHERE flight_id = ?", (granted['flight_id'],))
            ALLEYWAY_MUTEX[alley_id] = {'flight_id': granted['flight_id'], 'remaining_ticks': 10}

            if len(flist) > 1 or granted['status'] in ('HOLDING_ALLEY', 'CONFLICT'):
                msg = (
                    f"APRON CLEARANCE [{alley_id}]: Priority pushback granted to {granted['flight_id']} ({granted['assigned_gate']}). "
                    f"Single-lane mutex acquired."
                )
                cursor.execute("""
                    INSERT INTO audit_logs (sim_time, module, severity, message)
                    VALUES (?, 'APRON_LOCK', 'RESOLVED', ?)
                """, (sim_time, msg))
                actions.append({'alley': alley_id, 'action': 'CLEAR', 'flight_id': granted['flight_id'], 'reason': msg})

            for other in flist[1:]:
                cursor.execute("UPDATE flights SET status = 'HOLDING_ALLEY' WHERE flight_id = ?", (other['flight_id'],))
                hold_msg = (
                    f"APRON MUTEX [{alley_id}]: {other['flight_id']} queued behind {granted['flight_id']}. "
                    f"Holding at {other['assigned_gate']} to prevent cul-de-sac nose-to-nose gridlock."
                )
                cursor.execute("""
                    INSERT INTO audit_logs (sim_time, module, severity, message)
                    VALUES (?, 'APRON_LOCK', 'WARNING', ?)
                """, (sim_time, hold_msg))
                actions.append({'alley': alley_id, 'action': 'HOLD', 'flight_id': other['flight_id'], 'reason': hold_msg})

    conn.commit()
    return actions
