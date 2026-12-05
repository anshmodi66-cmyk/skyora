import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "aerocore_aocc.db"

def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    # 1. Gates
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS gates (
        gate_id TEXT PRIMARY KEY,
        zone TEXT NOT NULL,
        max_wingspan_m REAL NOT NULL,
        apron_alley_id TEXT NOT NULL,
        is_occupied INTEGER DEFAULT 0
    );
    """)

    # 2. Flights
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS flights (
        flight_id TEXT PRIMARY KEY,
        aircraft_type TEXT NOT NULL,
        wingspan_m REAL NOT NULL,
        flight_type TEXT NOT NULL,
        scheduled_arr INTEGER NOT NULL,
        estimated_arr INTEGER NOT NULL,
        scheduled_dep INTEGER NOT NULL,
        assigned_gate TEXT,
        is_gate_locked INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ON_TIME',
        FOREIGN KEY (assigned_gate) REFERENCES gates(gate_id)
    );
    """)

    # 3. Turnaround Tasks
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS turnaround_tasks (
        task_id INTEGER PRIMARY KEY AUTOINCREMENT,
        flight_id TEXT NOT NULL,
        task_name TEXT NOT NULL,
        depends_on TEXT,
        duration_min INTEGER NOT NULL,
        delay_min INTEGER DEFAULT 0,
        mitigated_min INTEGER DEFAULT 0,
        assigned_crew TEXT,
        is_critical INTEGER DEFAULT 0,
        status TEXT DEFAULT 'PENDING',
        FOREIGN KEY (flight_id) REFERENCES flights(flight_id)
    );
    """)

    # Ensure mitigated_min column exists if migrating an older DB
    cursor.execute("PRAGMA table_info(turnaround_tasks)")
    cols = [r[1] for r in cursor.fetchall()]
    if "mitigated_min" not in cols:
        cursor.execute("ALTER TABLE turnaround_tasks ADD COLUMN mitigated_min INTEGER DEFAULT 0")

    # 4. Cargo Items
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS cargo_items (
        item_id TEXT PRIMARY KEY,
        flight_id TEXT NOT NULL,
        hold_zone TEXT NOT NULL,
        hazard_class TEXT NOT NULL,
        weight_kg REAL NOT NULL,
        arm_meters REAL NOT NULL,
        FOREIGN KEY (flight_id) REFERENCES flights(flight_id)
    );
    """)

    # 5. Transfer Bags
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS transfer_bags (
        bag_id TEXT PRIMARY KEY,
        inbound_flight TEXT NOT NULL,
        outbound_flight TEXT NOT NULL,
        current_checkpoint TEXT NOT NULL,
        mct_slack_min INTEGER NOT NULL,
        is_hot_transfer INTEGER DEFAULT 0,
        FOREIGN KEY (inbound_flight) REFERENCES flights(flight_id),
        FOREIGN KEY (outbound_flight) REFERENCES flights(flight_id)
    );
    """)

    # 6. Audit Logs
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS audit_logs (
        log_id INTEGER PRIMARY KEY AUTOINCREMENT,
        sim_time TEXT NOT NULL,
        module TEXT NOT NULL,
        severity TEXT NOT NULL,
        message TEXT NOT NULL
    );
    """)

    conn.commit()
    conn.close()

if __name__ == "__main__":
    init_db()
    print("Database schema initialized successfully.")
