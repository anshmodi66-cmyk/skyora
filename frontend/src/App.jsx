import React, { useState } from 'react';
import { useAoccSocket } from './hooks/useAoccSocket';
import TopControlBar from './components/TopControlBar';
import GateApronMap from './components/GateApronMap';
import AuditFeed from './components/AuditFeed';
import TurnaroundGantt from './components/TurnaroundGantt';
import BaggageRouter from './components/BaggageRouter';
import CargoHoldTwin from './components/CargoHoldTwin';
import AnalyticsAndDbView from './components/AnalyticsAndDbView';
import { LayoutDashboard, Clock, Scale, BarChart3 } from 'lucide-react';

export default function App() {
  const {
    data: simData,
    isConnected,
    sendSimControl,
    resetSim,
    toggleGateLock,
    triggerChaos
  } = useAoccSocket();

  const [activeTab, setActiveTab] = useState('command');

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col font-sans">
      {/* Persistent Top Control Bar & Chaos Strip */}
      <TopControlBar
        simData={simData}
        isConnected={isConnected}
        onSimControl={sendSimControl}
        onReset={resetSim}
        onTriggerChaos={triggerChaos}
      />

      {/* 4 Clean Navigation Tabs */}
      <div className="border-b border-slate-800 bg-slate-950/60 px-4 py-2 flex items-center justify-between flex-wrap gap-2">
        <nav className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('command')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
              activeTab === 'command'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Tab 1: Command Center (Gates &amp; Mutex)</span>
          </button>

          <button
            onClick={() => setActiveTab('turnaround')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
              activeTab === 'turnaround'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Tab 2: Turnaround &amp; Baggage</span>
          </button>

          <button
            onClick={() => setActiveTab('cargo')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
              activeTab === 'cargo'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Tab 3: Cargo &amp; Aircraft Trim</span>
          </button>

          <button
            onClick={() => setActiveTab('analytics')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
              activeTab === 'analytics'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Tab 4: KPI Analytics &amp; SQLite Inspector</span>
          </button>
        </nav>

        <div className="hidden md:flex items-center gap-3 font-mono text-[11px] text-slate-500">
          <span>Engine: <span className="text-cyan-400">FastAPI + SQLite3</span></span>
          <span>•</span>
          <span>Digital Twin: <span className="text-emerald-400">5 Solvers Online</span></span>
        </div>
      </div>

      {/* Tab Contents */}
      <main className="flex-1 p-4 overflow-y-auto">
        {activeTab === 'command' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-160px)]">
            <div className="lg:col-span-8">
              <GateApronMap
                gates={simData.gates}
                flights={simData.flights}
                alleyMutex={simData.alley_mutex}
                simMinute={simData.sim_minute}
                onToggleGateLock={toggleGateLock}
              />
            </div>
            <div className="lg:col-span-4 h-[calc(100vh-170px)] min-h-[440px]">
              <AuditFeed logs={simData.audit_logs} />
            </div>
          </div>
        )}

        {activeTab === 'turnaround' && (
          <div className="space-y-5">
            <TurnaroundGantt flights={simData.flights} stateVersion={simData.state_version} />
            <BaggageRouter transferBags={simData.transfer_bags} />
          </div>
        )}

        {activeTab === 'cargo' && (
          <div>
            <CargoHoldTwin stateVersion={simData.state_version} />
          </div>
        )}

        {activeTab === 'analytics' && (
          <div>
            <AnalyticsAndDbView
              gates={simData.gates}
              flights={simData.flights}
              cargoItems={simData.cargo_items}
              transferBags={simData.transfer_bags}
              turnaroundTasks={simData.turnaround_tasks}
              auditLogs={simData.audit_logs}
            />
          </div>
        )}
      </main>
    </div>
  );
}
