import { useState, useEffect, useRef } from 'react';

export function useAoccSocket() {
  const [data, setData] = useState({
    sim_minute: 360,
    sim_time: '06:00',
    is_running: true,
    speed: 1,
    state_version: 0,
    alley_mutex: { ALLEY_A: null, ALLEY_B: null },
    gates: [],
    flights: [],
    audit_logs: [],
    transfer_bags: [],
    cargo_items: [],
    turnaround_tasks: [],
  });
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    let reconnectTimeout = null;
    let isUnmounted = false;

    // Immediate HTTP hydration on mount so gates & flights paint instantaneously
    fetch('http://127.0.0.1:8000/api/state')
      .then((r) => r.json())
      .then((initial) => {
        if (!isUnmounted && initial && initial.flights) {
          setData(initial);
        }
      })
      .catch(() => {});

    const connect = () => {
      try {
        const socket = new WebSocket('ws://127.0.0.1:8000/ws');
        wsRef.current = socket;

        socket.onopen = () => {
          if (!isUnmounted) setIsConnected(true);
        };

        socket.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data);
            if (!isUnmounted) setData(parsed);
          } catch (err) {
            console.error('Failed to parse WS payload', err);
          }
        };

        socket.onclose = () => {
          if (!isUnmounted) {
            setIsConnected(false);
            reconnectTimeout = setTimeout(connect, 1500);
          }
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch (e) {
        if (!isUnmounted) reconnectTimeout = setTimeout(connect, 1500);
      }
    };

    connect();

    return () => {
      isUnmounted = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const sendSimControl = async (action, speed) => {
    try {
      const url = new URL('http://127.0.0.1:8000/api/sim/control');
      url.searchParams.append('action', action);
      if (speed) url.searchParams.append('speed', speed);
      await fetch(url.toString(), { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
  };

  const resetSim = async () => {
    try {
      await fetch('http://127.0.0.1:8000/api/reset', { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
  };

  const toggleGateLock = async (gate_id, is_locked, flight_id = null) => {
    try {
      await fetch('http://127.0.0.1:8000/api/gates/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gate_id, is_locked, flight_id })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const triggerChaos = async (chaos_type) => {
    try {
      await fetch('http://127.0.0.1:8000/api/chaos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chaos_type })
      });
    } catch (e) {
      console.error(e);
    }
  };

  return {
    data,
    isConnected,
    sendSimControl,
    resetSim,
    toggleGateLock,
    triggerChaos
  };
}
