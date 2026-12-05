import sqlite3
from typing import Dict, Any, Tuple

def _run_cpm_passes(tasks: Dict[str, Dict[str, Any]]) -> Tuple[int, Dict[str, int], Dict[str, int], Dict[str, int], Dict[str, int]]:
    """Run topological forward (ES/EF) and backward (LS/LF) passes on the turnaround DAG."""
    graph = {name: [] for name in tasks}
    reverse_graph = {name: [] for name in tasks}

    for name, t in tasks.items():
        deps = [d.strip() for d in (t['depends_on'] or '').split(',') if d.strip()]
        for d in deps:
            if d in tasks:
                graph[d].append(name)
                reverse_graph[name].append(d)

    eff_dur = {name: t['duration_min'] + t['delay_min'] for name, t in tasks.items()}

    in_degree = {name: len(reverse_graph[name]) for name in tasks}
    queue = [name for name in tasks if in_degree[name] == 0]
    topo_order = []

    es = {name: 0 for name in tasks}
    ef = {name: 0 for name in tasks}

    while queue:
        curr = queue.pop(0)
        topo_order.append(curr)
        ef[curr] = es[curr] + eff_dur[curr]
        for nxt in graph[curr]:
            es[nxt] = max(es[nxt], ef[curr])
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)

    total_duration = max(ef.values()) if ef else 0

    lf = {name: total_duration for name in tasks}
    ls = {name: total_duration - eff_dur[name] for name in tasks}

    for curr in reversed(topo_order):
        if graph[curr]:
            lf[curr] = min(ls[nxt] for nxt in graph[curr])
        ls[curr] = lf[curr] - eff_dur[curr]

    return total_duration, es, ef, ls, lf


def solve_turnaround_cpm(conn: sqlite3.Connection, flight_id: str, sim_time: str) -> Dict[str, Any]:
    """
    Module 2: DAG Critical Path Method (CPM) & Crew Reassigner
    - Forward pass (ES, EF) and Backward pass (LS, LF) over turnaround_tasks DAG.
    - Slack = LS - ES (Slack == 0 -> is_critical = 1).
    - When a critical task has delay_min > 0 and hasn't been rescued yet,
      dispatches Reserve Crew G-04 to cut delay by 50%, recomputes the DAG,
      and logs exact minutes saved.
    """
    cursor = conn.cursor()
    cursor.execute("""
        SELECT task_id, task_name, depends_on, duration_min, delay_min,
               COALESCE(mitigated_min, 0) AS mitigated_min,
               assigned_crew, is_critical, status
        FROM turnaround_tasks
        WHERE flight_id = ?
        ORDER BY task_id ASC
    """, (flight_id,))
    rows = cursor.fetchall()
    if not rows:
        return {}

    tasks = {r['task_name']: dict(r) for r in rows}

    # Initial pass to identify critical tasks
    total_duration, es, ef, ls, lf = _run_cpm_passes(tasks)

    critical_delayed_tasks = []
    newly_mitigated = 0

    for name, t in tasks.items():
        slack = max(0, ls[name] - es[name])
        is_crit = 1 if slack == 0 else 0

        if is_crit == 1 and t['delay_min'] > 0 and 'Reserve' not in (t['assigned_crew'] or ''):
            reduction = max(1, t['delay_min'] // 2)
            new_delay = t['delay_min'] - reduction
            new_mitigated = t['mitigated_min'] + reduction
            new_crew = f"{t['assigned_crew']} + Reserve G-04"

            cursor.execute("""
                UPDATE turnaround_tasks
                SET delay_min = ?, mitigated_min = ?, assigned_crew = ?, is_critical = 1
                WHERE task_id = ?
            """, (new_delay, new_mitigated, new_crew, t['task_id']))

            critical_delayed_tasks.append((name, t['delay_min'], new_delay, reduction))
            newly_mitigated += reduction

            # Update in-memory task before recalculating post-rescue DAG
            t['delay_min'] = new_delay
            t['mitigated_min'] = new_mitigated
            t['assigned_crew'] = new_crew

    # Recompute passes if any task was mitigated so returned ES/EF/LS/LF reflect rescued schedule
    if newly_mitigated > 0:
        total_duration, es, ef, ls, lf = _run_cpm_passes(tasks)

        details = ", ".join([f"{item[0]}: +{item[1]}m -> +{item[2]}m (-{item[3]}m)" for item in critical_delayed_tasks])
        msg = (
            f"CPM CREW RESCUE [{flight_id}]: Critical-path delay detected. "
            f"Dispatched Reserve Crew G-04 -> {details}. Saved {newly_mitigated} min; total turnaround now {total_duration}m."
        )
        cursor.execute("""
            INSERT INTO audit_logs (sim_time, module, severity, message)
            VALUES (?, 'CPM_TRACKER', 'RESOLVED', ?)
        """, (sim_time, msg))
        cursor.execute("UPDATE flights SET status = 'CPM_RESCUED' WHERE flight_id = ? AND status != 'CONFLICT'", (flight_id,))

    total_mitigated_minutes = 0
    for name, t in tasks.items():
        slack = max(0, ls[name] - es[name])
        is_crit = 1 if slack == 0 else 0
        t['es'] = es[name]
        t['ef'] = ef[name]
        t['ls'] = ls[name]
        t['lf'] = lf[name]
        t['slack'] = slack
        t['is_critical'] = is_crit
        total_mitigated_minutes += t['mitigated_min']

        cursor.execute("UPDATE turnaround_tasks SET is_critical = ? WHERE task_id = ?", (is_crit, t['task_id']))

    conn.commit()
    return {
        'flight_id': flight_id,
        'total_duration': total_duration,
        'tasks': tasks,
        'mitigated_minutes': total_mitigated_minutes
    }
