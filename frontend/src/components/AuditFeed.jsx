import React from 'react';
import { Terminal, AlertCircle, Info, ShieldAlert, CheckCircle2 } from 'lucide-react';

export default function AuditFeed({ logs = [] }) {
  const getBadgeStyle = (severity) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-950/80 text-rose-400 border-rose-800';
      case 'WARNING':
        return 'bg-amber-950/80 text-amber-400 border-amber-800';
      case 'RESOLVED':
        return 'bg-emerald-950/80 text-emerald-400 border-emerald-800';
      case 'INFO':
      default:
        return 'bg-cyan-950/80 text-cyan-400 border-cyan-800';
    }
  };

  const getModuleBadge = (module) => {
    switch (module) {
      case 'GATE_SOLVER':
        return 'bg-blue-900/40 text-blue-300 border-blue-700';
      case 'CPM_TRACKER':
        return 'bg-orange-900/40 text-orange-300 border-orange-700';
      case 'APRON_LOCK':
        return 'bg-purple-900/40 text-purple-300 border-purple-700';
      case 'CARGO_TRIM':
        return 'bg-red-900/40 text-red-300 border-red-700';
      case 'BAG_ROUTER':
        return 'bg-teal-900/40 text-teal-300 border-teal-700';
      case 'CHAOS_SIM':
        return 'bg-pink-900/40 text-pink-300 border-pink-700';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-full shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100 uppercase">
            Explainable Solver Audit Feed
          </h2>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          Showing latest {logs.length} operations
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 mt-3 pr-1">
        {logs.length === 0 ? (
          <div className="text-center text-slate-500 font-mono text-xs py-12">
            No audit decisions recorded yet.
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.log_id}
              className="bg-slate-950/70 border border-slate-800/80 rounded-lg p-2.5 hover:border-slate-700 transition flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-slate-400">
                    {log.sim_time}
                  </span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border uppercase font-semibold ${getModuleBadge(log.module)}`}>
                    {log.module}
                  </span>
                </div>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border uppercase font-bold ${getBadgeStyle(log.severity)}`}>
                  {log.severity}
                </span>
              </div>
              <p className="text-xs text-slate-200 font-mono leading-relaxed pl-1 border-l-2 border-slate-800">
                {log.message}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
