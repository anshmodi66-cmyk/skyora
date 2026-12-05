import React, { useState, useEffect } from 'react';
import { Network, ArrowRight, UserCheck } from 'lucide-react';

export default function TurnaroundGantt({ flights = [], stateVersion = 0 }) {
  const [selectedFlightId, setSelectedFlightId] = useState('SG-412');
  const [cpmData, setCpmData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchCpm = async (fId) => {
    setLoading(true);
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/turnaround/cpm/${fId}`);
      const json = await res.json();
      setCpmData(json);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedFlightId) {
      fetchCpm(selectedFlightId);
    }
  }, [selectedFlightId, stateVersion]);

  const tasksList = cpmData?.tasks ? Object.values(cpmData.tasks) : [];
  const totalDuration = cpmData?.total_duration || 65;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col shadow-lg">
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <Network className="w-4 h-4 text-cyan-400" />
            Module 2: Turnaround DAG Critical Path Method (CPM)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Forward pass (ES/EF) &amp; Backward pass (LS/LF) over turnaround DAG; zero-slack delays trigger Reserve Crew G-04
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-slate-400">Target Flight:</span>
          <select
            value={selectedFlightId}
            onChange={(e) => setSelectedFlightId(e.target.value)}
            className="bg-slate-950 border border-slate-700 text-cyan-400 font-mono text-xs rounded px-2.5 py-1 focus:outline-none focus:border-cyan-400"
          >
            {flights.map(f => (
              <option key={f.flight_id} value={f.flight_id}>
                {f.flight_id} ({f.aircraft_type}) - Gate {f.assigned_gate || 'TBD'} [{f.status}]
              </option>
            ))}
          </select>
          <button
            onClick={() => fetchCpm(selectedFlightId)}
            className="px-2.5 py-1 text-xs font-mono rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            {loading ? 'Running...' : 'Recalculate CPM'}
          </button>
        </div>
      </div>

      {/* DAG Structure Pill Bar */}
      <div className="mt-3 px-3 py-2 bg-slate-950/70 border border-slate-800/80 rounded-lg flex items-center flex-wrap gap-1.5 text-[11px] font-mono text-slate-400">
        <span className="text-cyan-400 font-bold mr-1">DAG TOPOLOGY:</span>
        <span>DEBOARDING</span>
        <ArrowRight className="w-3 h-3 text-slate-600" />
        <span className="text-slate-300">[REFUELING | CABIN_CLEAN | CATERING]</span>
        <ArrowRight className="w-3 h-3 text-slate-600" />
        <span className="text-slate-300">[BOARDING | CARGO_LOAD]</span>
        <ArrowRight className="w-3 h-3 text-slate-600" />
        <span>PUSHBACK</span>
      </div>

      {/* Critical Path Summary Banner */}
      {cpmData && (
        <div className="my-3 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-lg flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">Total Turnaround Duration:</span>
            <span className="font-mono text-base font-bold text-cyan-400">{cpmData.total_duration}m</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-lg flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">Critical Tasks (Slack = 0):</span>
            <span className="font-mono text-base font-bold text-rose-400">
              {tasksList.filter(t => t.is_critical === 1).length} / {tasksList.length}
            </span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-lg flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">Crew Rescue Savings:</span>
            <span className="font-mono text-base font-bold text-emerald-400 flex items-center gap-1">
              <UserCheck className="w-4 h-4" />
              +{cpmData.mitigated_minutes || 0}m saved
            </span>
          </div>
        </div>
      )}

      {/* Horizontal CPM Gantt Chart */}
      <div className="mt-1 space-y-2.5">
        {tasksList.map((task) => {
          const isCrit = task.is_critical === 1;
          const leftPercent = (task.es / totalDuration) * 100;
          const widthPercent = Math.max(8, ((task.duration_min + task.delay_min) / totalDuration) * 100);
          const hasReserve = (task.assigned_crew || '').includes('Reserve');

          return (
            <div key={task.task_id} className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-mono mb-1.5">
                <div className="flex items-center flex-wrap gap-2">
                  <span className={`font-bold ${isCrit ? 'text-rose-400' : 'text-slate-200'}`}>
                    {task.task_name}
                  </span>
                  {isCrit ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800 font-bold uppercase">
                      CRITICAL (SLACK: 0m)
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-950 text-blue-400 border border-blue-800 font-bold uppercase">
                      SLACK: {task.slack}m
                    </span>
                  )}
                  {task.delay_min > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 font-bold">
                      DELAY +{task.delay_min}m
                    </span>
                  )}
                  {hasReserve && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 font-bold">
                      RESCUED (-{task.mitigated_min}m)
                    </span>
                  )}
                </div>

                <div className="text-slate-400 text-[11px] flex items-center gap-3">
                  <span>Deps: <span className="text-slate-300">{task.depends_on || 'ROOT'}</span></span>
                  <span>Crew: <span className={hasReserve ? 'text-emerald-300 font-bold' : 'text-slate-300'}>{task.assigned_crew}</span></span>
                  <span>ES:{task.es}m EF:{task.ef}m LS:{task.ls}m LF:{task.lf}m</span>
                </div>
              </div>

              {/* Bar track */}
              <div className="h-4 bg-slate-900 rounded relative overflow-hidden">
                <div
                  style={{
                    left: `${leftPercent}%`,
                    width: `${widthPercent}%`
                  }}
                  className={`absolute top-0 bottom-0 rounded transition-all duration-500 flex items-center justify-center text-[10px] font-mono font-bold ${
                    isCrit
                      ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                      : 'bg-gradient-to-r from-cyan-600 to-blue-600 text-cyan-100'
                  }`}
                >
                  {task.duration_min + task.delay_min}m
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
