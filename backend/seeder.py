from database import get_db, init_db
from solvers.turnaround_cpm import solve_turnaround_cpm

def seed_database():
    init_db()
    conn = get_db()
    cursor = conn.cursor()

    # Clear existing data for fresh wave
    cursor.execute("DELETE FROM audit_logs;")
    cursor.execute("DELETE FROM transfer_bags;")
    cursor.execute("DELETE FROM cargo_items;")
    cursor.execute("DELETE FROM turnaround_tasks;")
    cursor.execute("DELETE FROM flights;")
    cursor.execute("DELETE FROM gates;")

    # 1. Gates (Pier A Domestic A1-A4, Pier B International B1-B4)
    gates_data = [
        ('A1', 'DOMESTIC', 36.0, 'ALLEY_A', 1),
        ('A2', 'DOMESTIC', 36.0, 'ALLEY_A', 1),
        ('A3', 'DOMESTIC', 36.0, 'ALLEY_A', 1),
        ('A4', 'DOMESTIC', 36.0, 'ALLEY_A', 1),
        ('B1', 'INTERNATIONAL', 65.0, 'ALLEY_B', 1),
        ('B2', 'INTERNATIONAL', 65.0, 'ALLEY_B', 1),
        ('B3', 'INTERNATIONAL', 65.0, 'ALLEY_B', 1),
        ('B4', 'INTERNATIONAL', 65.0, 'ALLEY_B', 1),
    ]
    cursor.executemany("""
        INSERT INTO gates (gate_id, zone, max_wingspan_m, apron_alley_id, is_occupied)
        VALUES (?, ?, ?, ?, ?)
    """, gates_data)

    # 2. 18-Flight Synthetic Wave
    # Sim starts at 06:00 (minute 360).
    # Wave 1 is actively occupying A1-A4 & B1-B4 at 06:00.
    # A3/A4 & B3/B4 have buffer capacity windows after Wave 1 departs to accept storm reallocations.
    flights_data = [
        # Pier A - Domestic Narrow-body (wingspan 35.8m) - 9 flights
        ('6E-204', 'A320neo', 35.8, 'DOMESTIC', 362, 362, 415, 'A1', 0, 'ON_TIME'),
        ('SG-412', 'B737-800', 35.8, 'DOMESTIC', 364, 364, 420, 'A2', 0, 'ON_TIME'),
        ('QP-118', 'A320neo', 35.8, 'DOMESTIC', 330, 330, 372, 'A3', 0, 'ON_TIME'),
        ('AI-652', 'A321neo', 35.8, 'DOMESTIC', 335, 335, 374, 'A4', 0, 'ON_TIME'),
        ('6E-514', 'A320neo', 35.8, 'DOMESTIC', 440, 440, 500, 'A1', 0, 'ON_TIME'),
        ('SG-809', 'B737-MAX', 35.8, 'DOMESTIC', 445, 445, 505, 'A2', 0, 'ON_TIME'),
        ('QP-301', 'A320neo', 35.8, 'DOMESTIC', 530, 530, 585, 'A3', 0, 'ON_TIME'),
        ('AI-407', 'A320', 35.8, 'DOMESTIC', 535, 535, 590, 'A4', 0, 'ON_TIME'),
        ('6E-991', 'A321neo', 35.8, 'DOMESTIC', 525, 525, 580, 'A1', 0, 'ON_TIME'),

        # Pier B - International Wide-body (wingspan 60.1m-64.8m) - 9 flights
        ('AI-102', 'B777-300ER', 64.8, 'INTERNATIONAL', 365, 365, 425, 'B1', 0, 'ON_TIME'),
        ('UK-814', 'B787-9', 60.1, 'INTERNATIONAL', 370, 370, 430, 'B2', 0, 'ON_TIME'),
        ('EK-501', 'B777-300ER', 64.8, 'INTERNATIONAL', 330, 330, 375, 'B3', 0, 'ON_TIME'),
        ('LH-761', 'A350-900', 64.8, 'INTERNATIONAL', 335, 335, 380, 'B4', 0, 'ON_TIME'),
        ('BA-138', 'B787-9', 60.1, 'INTERNATIONAL', 450, 450, 520, 'B1', 0, 'ON_TIME'),
        ('QR-556', 'A350-1000', 64.8, 'INTERNATIONAL', 455, 455, 525, 'B2', 0, 'ON_TIME'),
        ('SQ-402', 'B777-300ER', 64.8, 'INTERNATIONAL', 550, 550, 610, 'B3', 0, 'ON_TIME'),
        ('AF-225', 'A350-900', 64.8, 'INTERNATIONAL', 555, 555, 615, 'B4', 0, 'ON_TIME'),
        ('CX-694', 'A330-300', 60.3, 'INTERNATIONAL', 545, 545, 605, 'B1', 0, 'ON_TIME'),
    ]
    cursor.executemany("""
        INSERT INTO flights (
            flight_id, aircraft_type, wingspan_m, flight_type,
            scheduled_arr, estimated_arr, scheduled_dep, assigned_gate,
            is_gate_locked, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, flights_data)

    # 3. Turnaround Tasks DAG for each flight
    # DEBOARDING (15) -> REFUELING (20), CABIN_CLEAN (15), CATERING (18) -> BOARDING (20), CARGO_LOAD (20) -> PUSHBACK (10)
    # Critical path baseline = 15 + 20 + 20 + 10 = 65m
    tasks_template = [
        ('DEBOARDING', '', 15, 'Crew A-01'),
        ('REFUELING', 'DEBOARDING', 20, 'Fuel Hydrant Team 1'),
        ('CABIN_CLEAN', 'DEBOARDING', 15, 'Clean Crew North'),
        ('CATERING', 'DEBOARDING', 18, 'SkyCater Truck 2'),
        ('BOARDING', 'REFUELING,CABIN_CLEAN', 20, 'Gate Agents A'),
        ('CARGO_LOAD', 'CATERING', 20, 'Ramp Cargo 3'),
        ('PUSHBACK', 'BOARDING,CARGO_LOAD', 10, 'Tug Operator T-1'),
    ]

    for flight in flights_data:
        f_id = flight[0]
        for task_name, depends_on, dur, crew in tasks_template:
            cursor.execute("""
                INSERT INTO turnaround_tasks (
                    flight_id, task_name, depends_on, duration_min, delay_min, mitigated_min, assigned_crew, is_critical, status
                ) VALUES (?, ?, ?, ?, 0, 0, ?, 0, 'PENDING')
            """, (f_id, task_name, depends_on, dur, crew))

    # 4. Cargo Items (Boeing 777-300ER AI-102 balanced baseline -> ~22.03% MAC SAFE)
    # Arm Datums: FWD_HOLD = 14.2m, AFT_HOLD = 29.8m, BULK_HOLD = 38.5m
    cargo_data = [
        ('ULD-101', 'AI-102', 'FWD_HOLD', 'NONE', 1850.0, 14.2),
        ('ULD-102', 'AI-102', 'FWD_HOLD', 'LITHIUM_BAT', 1400.0, 14.2),
        ('ULD-103', 'AI-102', 'AFT_HOLD', 'NONE', 2100.0, 29.8),
        ('ULD-104', 'AI-102', 'AFT_HOLD', 'DRY_ICE', 850.0, 29.8),
        ('ULD-105', 'AI-102', 'BULK_HOLD', 'NONE', 620.0, 38.5),
        ('ULD-106', 'AI-102', 'BULK_HOLD', 'LIVE_ANIMAL', 410.0, 38.5),
        ('ULD-107', 'EK-501', 'FWD_HOLD', 'NONE', 2200.0, 14.2),
        ('ULD-108', 'EK-501', 'AFT_HOLD', 'NONE', 1950.0, 29.8),
    ]
    cursor.executemany("""
        INSERT INTO cargo_items (
            item_id, flight_id, hold_zone, hazard_class, weight_kg, arm_meters
        ) VALUES (?, ?, ?, ?, ?, ?)
    """, cargo_data)

    # 5. Transfer Bags (All start >= 15m MCT slack; Storm & Late Bag chaos drop slack < 15m)
    # MCT Slack = outbound.scheduled_dep - inbound.estimated_arr - 15
    bags_data = [
        ('BAG-8841', '6E-204', 'SG-412', 'SORT_BELT', 43, 0),   # 420 - 362 - 15 = 43m -> Storm (+30m) drops to 13m (<15m)!
        ('BAG-8842', 'SG-412', '6E-204', 'SORT_BELT', 36, 0),   # 415 - 364 - 15 = 36m -> Storm (+30m) drops to 6m (<15m)!
        ('BAG-8843', 'AI-652', 'EK-501', 'SORT_BELT', 25, 0),   # 375 - 335 - 15 = 25m -> Late Bag (+18m) drops to 7m (<15m)!
        ('BAG-8844', 'QP-118', 'AI-102', 'SORT_BELT', 80, 0),   # 425 - 330 - 15 = 80m
        ('BAG-8845', 'AI-102', '6E-514', 'UNLOADED', 120, 0),   # 500 - 365 - 15 = 120m
        ('BAG-8846', 'UK-814', 'SG-809', 'UNLOADED', 120, 0),   # 505 - 370 - 15 = 120m
        ('BAG-8847', 'EK-501', 'BA-138', 'SORT_BELT', 175, 0),  # 520 - 330 - 15 = 175m
        ('BAG-8848', 'LH-761', 'QR-556', 'LOADED', 175, 0),     # Already loaded
    ]
    cursor.executemany("""
        INSERT INTO transfer_bags (
            bag_id, inbound_flight, outbound_flight, current_checkpoint, mct_slack_min, is_hot_transfer
        ) VALUES (?, ?, ?, ?, ?, ?)
    """, bags_data)

    # 6. Initial Audit Log
    cursor.execute("""
        INSERT INTO audit_logs (sim_time, module, severity, message)
        VALUES ('06:00', 'AOCC_CORE', 'INFO', 'AOCC Digital Twin initialized. 18-flight morning wave seeded across Pier A (Domestic) & Pier B (International). All 5 solvers online.')
    """)

    conn.commit()

    # Pre-compute baseline CPM critical flags for all seeded flights
    for flight in flights_data:
        solve_turnaround_cpm(conn, flight[0], '06:00')

    conn.close()
    print("Database seeded with 18-flight wave.")

if __name__ == "__main__":
    seed_database()
