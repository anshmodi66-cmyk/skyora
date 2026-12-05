import sqlite3
from typing import List, Dict, Any, Tuple

BUFFER_MIN = 20
MIN_TURNAROUND_MIN = 45

def _flight_window(f: Dict[str, Any]) -> Tuple[int, int]:
    """Compute effective gate occupancy [arrival, departure + 20m buffer]."""
    start = f['estimated_arr']
    # A delayed inbound flight still needs minimum turnaround time before vacating the gate
    eff_dep = max(f['scheduled_dep'], start + MIN_TURNAROUND_MIN) if f['estimated_arr'] > f['scheduled_arr'] else f['scheduled_dep']
    return start, eff_dep + BUFFER_MIN

def solve_gate_allocations(conn: sqlite3.Connection, sim_time: str) -> List[Dict[str, Any]]:
    """
    Module 1: Hard & Soft Constraint Gate Allocator
    - Respects is_gate_locked == 1 (never moves locked flights).
    - Hard Constraints: max_wingspan_m >= flight.wingspan_m, gate.zone == flight.flight_type,
      no overlapping occupancy within 20m buffer.
    - Soft Constraint: Minimize baggage transfer distance penalty for connecting bags.
    - Processes locked flights first, then on-time flights, then delayed flights so
      disrupted arrivals yield or relocate cleanly around on-time slots.
    """
    cursor = conn.cursor()

    cursor.execute("SELECT gate_id, zone, max_wingspan_m, apron_alley_id FROM gates")
    gates = [dict(row) for row in cursor.fetchall()]

    cursor.execute("""
        SELECT flight_id, aircraft_type, wingspan_m, flight_type,
               scheduled_arr, estimated_arr, scheduled_dep, assigned_gate,
               is_gate_locked, status
        FROM flights
    """)
    flights = [dict(row) for row in cursor.fetchall()]

    # Order: on-time flights first (by scheduled_arr), delayed flights second (by estimated_arr)
    flights.sort(key=lambda f: (0 if f['estimated_arr'] <= f['scheduled_arr'] else 1, f['estimated_arr']))

    cursor.execute("SELECT inbound_flight, outbound_flight, mct_slack_min FROM transfer_bags")
    bags = [dict(row) for row in cursor.fetchall()]

    reassignments = []
    gate_schedules: Dict[str, List[Tuple[int, int, str, bool]]] = {g['gate_id']: [] for g in gates}

    # Step 1: Pre-populate gate schedules with LOCKED flights (human override respected)
    for f in flights:
        if f['is_gate_locked'] == 1 and f['assigned_gate']:
            start, end = _flight_window(f)
            gate_schedules[f['assigned_gate']].append((start, end, f['flight_id'], True))

    # Step 2: Evaluate and assign unlocked flights
    for f in flights:
        if f['is_gate_locked'] == 1:
            continue

        f_start, f_end = _flight_window(f)
        current_gate = f['assigned_gate']

        is_current_valid = False
        reasons_to_move = []

        if current_gate:
            gate_meta = next((g for g in gates if g['gate_id'] == current_gate), None)
            if not gate_meta:
                reasons_to_move.append("Assigned gate not found")
            elif gate_meta['max_wingspan_m'] < f['wingspan_m']:
                reasons_to_move.append(f"Wingspan {f['wingspan_m']}m exceeds gate limit {gate_meta['max_wingspan_m']}m")
            elif gate_meta['zone'] != f['flight_type']:
                reasons_to_move.append(f"Zone mismatch: {f['flight_type']} flight at {gate_meta['zone']} gate")
            else:
                has_overlap = False
                for s_start, s_end, other_fid, is_lock in gate_schedules[current_gate]:
                    if not (f_end <= s_start or f_start >= s_end):
                        has_overlap = True
                        reasons_to_move.append(
                            f"20-min buffer overlap with {'LOCKED ' if is_lock else ''}{other_fid} [{s_start}-{s_end}]"
                        )
                        break
                if not has_overlap:
                    is_current_valid = True

        if is_current_valid:
            gate_schedules[current_gate].append((f_start, f_end, f['flight_id'], False))
            continue

        # Find best candidate gate satisfying all Hard Constraints
        candidate_scores = []
        rejected_reasons = []

        for g in gates:
            gid = g['gate_id']
            if g['max_wingspan_m'] < f['wingspan_m']:
                rejected_reasons.append(f"{gid} rejected (wingspan {g['max_wingspan_m']}m < {f['wingspan_m']}m)")
                continue
            if g['zone'] != f['flight_type']:
                rejected_reasons.append(f"{gid} rejected ({g['zone']} != {f['flight_type']})")
                continue

            overlap = False
            for s_start, s_end, other_fid, is_lock in gate_schedules[gid]:
                if not (f_end <= s_start or f_start >= s_end):
                    overlap = True
                    rejected_reasons.append(f"{gid} rejected (conflicts w/ {other_fid}{' LOCKED' if is_lock else ''})")
                    break
            if overlap:
                continue

            # Soft constraint: Minimize baggage transfer walking distance penalty
            walking_penalty = 0
            for bag in bags:
                if bag['inbound_flight'] == f['flight_id'] or bag['outbound_flight'] == f['flight_id']:
                    partner_id = bag['outbound_flight'] if bag['inbound_flight'] == f['flight_id'] else bag['inbound_flight']
                    partner_f = next((x for x in flights if x['flight_id'] == partner_id), None)
                    if partner_f and partner_f['assigned_gate']:
                        if partner_f['assigned_gate'][0] != gid[0]:
                            walking_penalty += 30
                        else:
                            walking_penalty += abs(int(gid[1]) - int(partner_f['assigned_gate'][1])) * 5

            candidate_scores.append((walking_penalty, gid))

        if candidate_scores:
            candidate_scores.sort(key=lambda x: x[0])
            best_penalty, best_gate = candidate_scores[0]

            cursor.execute(
                "UPDATE flights SET assigned_gate = ?, status = 'CPM_RESCUED' WHERE flight_id = ?",
                (best_gate, f['flight_id'])
            )
            gate_schedules[best_gate].append((f_start, f_end, f['flight_id'], False))

            explanation = (
                f"Moved {f['flight_id']} ({f['aircraft_type']}) {current_gate or 'UNASSIGNED'} -> Gate {best_gate}: "
                f"passed {f['wingspan_m']}m wingspan, {f['flight_type']} customs & 20m buffer rules (transfer penalty: {best_penalty}). "
                f"Trigger: {', '.join(reasons_to_move[:2])}. Rejected: {'; '.join(rejected_reasons[:3])}."
            )
            cursor.execute("""
                INSERT INTO audit_logs (sim_time, module, severity, message)
                VALUES (?, 'GATE_SOLVER', 'RESOLVED', ?)
            """, (sim_time, explanation))
            reassignments.append({'flight_id': f['flight_id'], 'from': current_gate, 'to': best_gate, 'reason': explanation})
        else:
            cursor.execute("UPDATE flights SET status = 'CONFLICT' WHERE flight_id = ?", (f['flight_id'],))
            fail_explanation = (
                f"CRITICAL: No viable gate for {f['flight_id']} ({f['aircraft_type']} {f['flight_type']}). "
                f"All gates rejected: {'; '.join(rejected_reasons[:4])}"
            )
            cursor.execute("""
                INSERT INTO audit_logs (sim_time, module, severity, message)
                VALUES (?, 'GATE_SOLVER', 'CRITICAL', ?)
            """, (sim_time, fail_explanation))

    conn.commit()
    return reassignments
