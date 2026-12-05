import React from 'react';
import { 
  Play, Pause, RotateCcw, CloudLightning, 
  Fuel, ShieldAlert, AlertTriangle, Luggage, Radio, Clock
} from 'lucide-react';

export default function TopControlBar({ 
  simData, 
  isConnected, 
  onSimControl, 
  onReset, 
  onTriggerChaos 
}) {
  const activeConflicts = simData.flights?.filter(f => f.status === 'CONFLICT').length || 0;
  const delayedFlights = simData.flights?.filter(f => f.status === 'DELAYED' || f.estimated_arr > f.scheduled_arr).length || 0;
  const hotBags = simData.transfer_bags?.filter(b => b.is_hot_transfer === 1).length || 0;

  return (
    <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-2.5 flex flex-col gap-2.5">
      {/* Top Header Row */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400 flex items-center justify-center text-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.4)]">
            <Radio className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold tracking-widest text-cyan-400 uppercase">AeroCore // AOCC</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-medium ${isConnected ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-rose-950 text-rose-400 border border-rose-800'}`}>
                {isConnected ? 'ONLINE • WS ACTIVE' : 'DISCONNECTED'}
              </span>
            </div>
            <h1 className="text-sm font-semibold text-slate-100 tracking-wide uppercase">
              Airport Operations Control Center — Digital Twin
            </h1>
          </div>
        </div>

        {/* Sim Clock & Controls */}
        <div className="flex items-center gap-3 bg-slate-950/80 border border-slate-800 px-3 py-1.5 rounded-lg shadow-inner">
          <div className="flex items-center gap-1.5 text-slate-400 font-mono text-xs">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400">SIM TIME:</span>
            <span className="text-base font-bold text-cyan-300 tracking-wider">
              {simData.sim_time || '06:00'}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {/* Play/Pause */}
          <button
            onClick={() => onSimControl(simData.is_running ? 'pause' : 'play')}
            className={`p-1.5 rounded transition ${
              simData.is_running 
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30' 
                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
            }`}
            title={simData.is_running ? 'Pause Sim' : 'Resume Sim'}
          >
            {simData.is_running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          {/* Multiplier buttons */}
          <div className="flex items-center gap-1 font-mono text-xs bg-slate-900 p-0.5 rounded border border-slate-800">
            {[1, 2, 5].map((spd) => (
              <button
                key={spd}
                onClick={() => onSimControl('speed', spd)}
                className={`px-2 py-0.5 rounded font-semibold transition ${
                  simData.speed === spd 
                    ? 'bg-cyan-500 text-slate-950 shadow' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {/* Reset button */}
          <button
            onClick={onReset}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-slate-300 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 transition"
          >
            <RotateCcw className="w-3 h-3 text-slate-400" />
            <span>Reset Wave</span>
          </button>
        </div>

        {/* Live Counters */}
        <div className="flex items-center gap-2 text-xs font-mono">
          <div className="bg-slate-950/70 border border-slate-800 px-2.5 py-1 rounded flex items-center gap-1.5">
            <span className="text-slate-400">Total Flights:</span>
            <span className="font-bold text-slate-200">{simData.flights?.length || 18}</span>
          </div>
          <div className={`px-2.5 py-1 rounded border flex items-center gap-1.5 ${
            delayedFlights > 0 ? 'bg-amber-950/50 border-amber-800/80 text-amber-300' : 'bg-slate-950/70 border-slate-800 text-slate-400'
          }`}>
            <span>Delayed:</span>
            <span className="font-bold">{delayedFlights}</span>
          </div>
          <div className={`px-2.5 py-1 rounded border flex items-center gap-1.5 ${
            activeConflicts > 0 ? 'bg-rose-950/80 border-rose-800 text-rose-300 animate-pulse' : 'bg-slate-950/70 border-slate-800 text-slate-400'
          }`}>
            <span>Conflicts:</span>
            <span className="font-bold">{activeConflicts}</span>
          </div>
          <div className={`px-2.5 py-1 rounded border flex items-center gap-1.5 ${
            hotBags > 0 ? 'bg-cyan-950/70 border-cyan-800 text-cyan-300' : 'bg-slate-950/70 border-slate-800 text-slate-400'
          }`}>
            <span>Hot Bags:</span>
            <span className="font-bold">{hotBags}</span>
          </div>
        </div>
      </div>

      {/* 5-Button Chaos Simulator Bar */}
      <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-800/80">
        <span className="text-[11px] font-mono tracking-wider font-bold text-rose-400 uppercase flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5" />
          Chaos Injection Engine:
        </span>

        {/* Button 1: Storm */}
        <button
          onClick={() => onTriggerChaos('STORM')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-amber-500/40 text-amber-300 hover:border-amber-400 text-xs font-mono font-medium transition shadow-sm"
        >
          <CloudLightning className="w-3.5 h-3.5 text-amber-400" />
          <span>1. 30m Weather Storm</span>
        </button>

        {/* Button 2: Delay Fuel */}
        <button
          onClick={() => onTriggerChaos('FUEL_DELAY')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-amber-500/40 text-amber-300 hover:border-amber-400 text-xs font-mono font-medium transition shadow-sm"
        >
          <Fuel className="w-3.5 h-3.5 text-amber-400" />
          <span>2. Delay Fuel (+18m)</span>
        </button>

        {/* Button 3: Pushback Gridlock */}
        <button
          onClick={() => onTriggerChaos('PUSHBACK_GRIDLOCK')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-rose-500/40 text-rose-300 hover:border-rose-400 text-xs font-mono font-medium transition shadow-sm"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
          <span>3. Pushback Gridlock</span>
        </button>

        {/* Button 4: Cargo Hazard / Trim */}
        <button
          onClick={() => onTriggerChaos('CARGO_HAZARD')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-purple-500/40 text-purple-300 hover:border-purple-400 text-xs font-mono font-medium transition shadow-sm"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-purple-400" />
          <span>4. Cargo Hazard / Trim Test</span>
        </button>

        {/* Button 5: Late Inbound Bag */}
        <button
          onClick={() => onTriggerChaos('LATE_BAG')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-cyan-500/40 text-cyan-300 hover:border-cyan-400 text-xs font-mono font-medium transition shadow-sm"
        >
          <Luggage className="w-3.5 h-3.5 text-cyan-400" />
          <span>5. Late Inbound Bag (&lt;15m)</span>
        </button>
      </div>
    </header>
  );
}
