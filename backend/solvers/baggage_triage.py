import sqlite3
from typing import Dict, Any, List

def solve_baggage_triage(conn: sqlite3.Connection, sim_time: str) -> List[Dict[str, Any]]:
    """
    Module 5: Predictive Hot-Transfer Baggage Router
    - Calculates MCT Slack: outbound.scheduled_dep - inbound.estimated_arr - 15 min buffer
    - If mct_slack_min < 15 and not yet LOADED:
      * Flag is_hot_transfer = 1
      * Change checkpoint from SORT_BELT/UNLOADED -> EXPRESS_CART
      * Dispatches high-speed tarmac express tug, bypassing central sorting
      * Writes explainable decision to audit_logs
    """
    cursor = conn.cursor()
    cursor.execute("""
        SELECT b.bag_id, b.inbound_flight, b.outbound_flight, b.current_checkpoint, b.mct_slack_min, b.is_hot_transfer,
               fin.estimated_arr, fout.scheduled_dep
        FROM transfer_bags b
        JOIN flights fin ON b.inbound_flight = fin.flight_id
        JOIN flights fout ON b.outbound_flight = fout.flight_id
        WHERE b.current_checkpoint != 'LOADED'
    """)
    bags = [dict(row) for row in cursor.fetchall()]

    updates = []

    for b in bags:
        calc_slack = b['scheduled_dep'] - b['estimated_arr'] - 15

        if calc_slack < 15:
            if b['is_hot_transfer'] == 0 or b['current_checkpoint'] != 'EXPRESS_CART' or b['mct_slack_min'] != calc_slack:
                already_express = (b['is_hot_transfer'] == 1 and b['current_checkpoint'] == 'EXPRESS_CART')
                cursor.execute("""
                    UPDATE transfer_bags
                    SET mct_slack_min = ?, is_hot_transfer = 1, current_checkpoint = 'EXPRESS_CART'
                    WHERE bag_id = ?
                """, (calc_slack, b['bag_id']))

                if not already_express:
                    msg = (
                        f"HOT BAGGAGE TRIAGE: {b['bag_id']} ({b['inbound_flight']} -> {b['outbound_flight']}) "
                        f"MCT slack dropped to {calc_slack} min (<15 min threshold). "
                        f"Rerouted to EXPRESS_CART tarmac runner, bypassing central sorting belt."
                    )
                    cursor.execute("""
                        INSERT INTO audit_logs (sim_time, module, severity, message)
                        VALUES (?, 'BAG_ROUTER', 'RESOLVED', ?)
                    """, (sim_time, msg))
                    updates.append({'bag_id': b['bag_id'], 'slack': calc_slack, 'action': 'EXPRESS_CART', 'msg': msg})
        else:
            if b['mct_slack_min'] != calc_slack or b['is_hot_transfer'] != 0:
                cursor.execute(
                    "UPDATE transfer_bags SET mct_slack_min = ?, is_hot_transfer = 0 WHERE bag_id = ?",
                    (calc_slack, b['bag_id'])
                )

    conn.commit()
    return updates
