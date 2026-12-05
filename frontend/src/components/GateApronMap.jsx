import React, { useMemo } from 'react';
import { Lock, Unlock, ShieldAlert, CheckCircle2 } from 'lucide-react';

function fmtMin(m) {
  if (m == null) return '--:--';
  const hh = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getStatusColors(status) {
  switch (status) {
    case 'CONFLICT':
      return { stroke: '#F43F5E', fill: 'rgba(244,63,94,0.16)', text: '#FDA4AF', badgeBg: '#881337', plane: '#FB7185' };
    case 'HOLDING_ALLEY':
      return { stroke: '#A855F7', fill: 'rgba(168,85,247,0.18)', text: '#E9D5FF', badgeBg: '#581C87', plane: '#C084FC' };
    case 'PUSHBACK_ACTIVE':
      return { stroke: '#06B6D4', fill: 'rgba(6,182,212,0.20)', text: '#A5F3FC', badgeBg: '#164E63', plane: '#22D3EE' };
    case 'DELAYED':
      return { stroke: '#F59E0B', fill: 'rgba(245,158,11,0.16)', text: '#FDE68A', badgeBg: '#78350F', plane: '#FBBF24' };
    case 'CPM_RESCUED':
      return { stroke: '#F59E0B', fill: 'rgba(16,185,129,0.12)', text: '#6EE7B7', badgeBg: '#065F46', plane: '#34D399' };
    default:
      return { stroke: '#10B981', fill: 'rgba(16,185,129,0.12)', text: '#A7F3D0', badgeBg: '#064E3B', plane: '#34D399' };
  }
}

export default function GateApronMap({ gates = [], flights = [], alleyMutex = {}, simMinute = 360, onToggleGateLock }) {
  const pierAGates = useMemo(() => gates.filter(g => g.apron_alley_id === 'ALLEY_A'), [gates]);
  const pierBGates = useMemo(() => gates.filter(g => g.apron_alley_id === 'ALLEY_B'), [gates]);

  const getActiveFlightForGate = (gateId) => {
    const gateFlights = flights.filter(f => f.assigned_gate === gateId && f.status !== 'RESOLVED');
    if (gateFlights.length === 0) return null;
    // Prioritize active pushback/holding/conflict/locked, then earliest estimated arrival
    const priority = gateFlights.find(f => ['PUSHBACK_ACTIVE', 'HOLDING_ALLEY', 'CONFLICT'].includes(f.status));
    if (priority) return priority;
    const currentlyParked = gateFlights.find(f => f.estimated_arr <= simMinute + 15);
    return currentlyParked || gateFlights[0];
  };

  const countFlightsOnGate = (gateId) => flights.filter(f => f.assigned_gate === gateId && f.status !== 'RESOLVED').length;

  const renderSvgGateBay = (gate, x, y, w, h, isWide) => {
    const flight = getActiveFlightForGate(gate.gate_id);
    const queuedCount = countFlightsOnGate(gate.gate_id);
    const isLocked = flight?.is_gate_locked === 1;
    const status = flight?.status || 'VACANT';
    const colors = flight ? getStatusColors(status) : { stroke: '#334155', fill: 'rgba(15,23,42,0.7)', text: '#64748B', badgeBg: '#1E293B', plane: '#475569' };
    const isPushback = status === 'PUSHBACK_ACTIVE';
    const isHolding = status === 'HOLDING_ALLEY';

    return (
      <g
        key={gate.gate_id}
        transform={`translate(${x}, ${y})`}
        onClick={() => onToggleGateLock(gate.gate_id, isLocked ? 0 : 1, flight?.flight_id)}
        className="cursor-pointer group"
      >
        {/* Stand Bay Rectangle */}
        <rect
          x="0"
          y="0"
          width={w}
          height={h}
          rx="10"
          fill={colors.fill}
          stroke={isLocked ? '#F59E0B' : colors.stroke}
          strokeWidth={isLocked || isPushback || status === 'CONFLICT' ? '2.5' : '1.5'}
        />

        {/* Jetbridge connector from concourse (top) */}
        <rect x={w / 2 - 8} y="-12" width="16" height="14" rx="2" fill="#334155" stroke="#475569" strokeWidth="1" />

        {/* Gate ID Header & Lock Pill */}
        <text x="10" y="20" fill="#E2E8F0" fontSize="14" fontWeight="800" fontFamily="monospace">
          {gate.gate_id}
        </text>
        <text x="36" y="19" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">
          {gate.max_wingspan_m}m
        </text>

        {/* Lock Indicator Badge */}
        <g transform={`translate(${w - 64}, 6)`}>
          <rect
            x="0"
            y="0"
            width="56"
            height="18"
            rx="4"
            fill={isLocked ? 'rgba(245,158,11,0.25)' : 'rgba(30,41,59,0.85)'}
            stroke={isLocked ? '#F59E0B' : '#475569'}
            strokeWidth="1"
          />
          <text
            x="28"
            y="12.5"
            textAnchor="middle"
            fill={isLocked ? '#FCD34D' : '#94A3B8'}
            fontSize="9"
            fontWeight="700"
            fontFamily="monospace"
          >
            {isLocked ? '🔒 LOCKED' : 'UNLOCK'}
          </text>
        </g>

        {/* Aircraft Silhouette (moves down toward alley if PUSHBACK_ACTIVE) */}
        {flight ? (
          <g transform={`translate(${w / 2}, ${isPushback ? h - 22 : h / 2 + 2})`}>
            {/* Hold-short stop bar if HOLDING_ALLEY */}
            {isHolding && (
              <g transform={`translate(${-w / 2 + 12}, ${h / 2 - 14})`}>
                <line x1="0" y1="0" x2={w - 24} y2="0" stroke="#A855F7" strokeWidth="3" strokeDasharray="6 3" />
                <text x={(w - 24) / 2} y="-4" textAnchor="middle" fill="#E9D5FF" fontSize="8.5" fontWeight="700" fontFamily="monospace">
                  HOLD SHORT — ALLEY MUTEX
                </text>
              </g>
            )}

            {/* Top-down Aircraft SVG Icon pointing up toward jetbridge */}
            <g transform={isWide ? 'scale(1.15)' : 'scale(0.95)'}>
              {/* Fuselage */}
              <ellipse cx="0" cy="0" rx="4.5" ry="22" fill={colors.plane} />
              {/* Swept Wings */}
              <polygon points="-3,-5 -26,8 -26,12 -3,4" fill={colors.plane} opacity="0.9" />
              <polygon points="3,-5 26,8 26,12 3,4" fill={colors.plane} opacity="0.9" />
              {/* Tail Stabilizer */}
              <polygon points="-2,15 -11,22 -11,24 -2,20" fill={colors.plane} opacity="0.85" />
              <polygon points="2,15 11,22 11,24 2,20" fill={colors.plane} opacity="0.85" />
            </g>

            {/* Flight Metadata */}
            <text x="0" y="-30" textAnchor="middle" fill="#F8FAFC" fontSize="12" fontWeight="800" fontFamily="monospace">
              {flight.flight_id} ({flight.aircraft_type})
            </text>
          </g>
        ) : (
          <text x={w / 2} y={h / 2 + 6} textAnchor="middle" fill="#475569" fontSize="11" fontFamily="monospace">
            STAND VACANT
          </text>
        )}

        {/* Bottom Status & Timing Strip */}
        {flight && (
          <g transform={`translate(8, ${h - 32})`}>
            <text x="0" y="10" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">
              Arr {fmtMin(flight.estimated_arr)} • Dep {fmtMin(flight.scheduled_dep)}
            </text>
            <rect x="0" y="14" width={w - 16} height="14" rx="3" fill={colors.badgeBg} />
            <text x="6" y="24" fill={colors.text} fontSize="9" fontWeight="700" fontFamily="monospace">
              {status}
            </text>
            {queuedCount > 1 && (
              <text x={w - 22} y="24" textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                +{queuedCount - 1} wave
              </text>
            )}
          </g>
        )}
      </g>
    );
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-full shadow-lg">
      {/* Header & Legend */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
            2D SVG Terminal Map — Piers, Gates &amp; Cul-de-Sac Alleyways
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Click any gate bay to toggle <span className="text-amber-400 font-mono">is_gate_locked</span> (prevents automated Gate Allocator reassignment)
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-3 text-[11px] font-mono">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-500" /> On Time</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-500" /> Delayed/Rescued</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-cyan-400" /> Pushback Active</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-purple-500" /> Holding Alley</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500" /> Conflict</span>
          <span className="flex items-center gap-1 text-amber-300"><Lock className="w-3 h-3" /> Locked</span>
        </div>
      </div>

      {/* Interactive 2D SVG Terminal & Apron Twin */}
      <div className="flex-1 bg-slate-950/80 border border-slate-800 rounded-xl mt-3 p-2 overflow-hidden flex items-center justify-center">
        <svg viewBox="0 0 1120 470" className="w-full h-full max-h-[470px] select-none">
          {/* Background Apron Grid */}
          <defs>
            <pattern id="apronGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1E293B" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="1120" height="470" fill="url(#apronGrid)" rx="8" />

          {/* TERMINAL CONCOURSE BUILDING (TOP) */}
          <rect x="20" y="14" width="520" height="58" rx="8" fill="#0F172A" stroke="#0891B2" strokeWidth="1.5" />
          <text x="280" y="38" textAnchor="middle" fill="#22D3EE" fontSize="13" fontWeight="800" fontFamily="monospace">
            PIER A // DOMESTIC TERMINAL CONCOURSE
          </text>
          <text x="280" y="56" textAnchor="middle" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
            Narrow-Body Stands (Max Wingspan 36.0m) • Gates A1–A4
          </text>

          <rect x="580" y="14" width="520" height="58" rx="8" fill="#0F172A" stroke="#7C3AED" strokeWidth="1.5" />
          <text x="840" y="38" textAnchor="middle" fill="#C084FC" fontSize="13" fontWeight="800" fontFamily="monospace">
            PIER B // INTERNATIONAL CUSTOMS CONCOURSE
          </text>
          <text x="840" y="56" textAnchor="middle" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
            Wide-Body Stands (Max Wingspan 65.0m) • Gates B1–B4
          </text>

          {/* PIER DIVIDER / CUSTOMS BARRIER */}
          <line x1="560" y1="14" x2="560" y2="450" stroke="#334155" strokeWidth="2" strokeDasharray="6 6" />
          <rect x="524" y="185" width="72" height="22" rx="4" fill="#1E293B" stroke="#475569" />
          <text x="560" y="199" textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="700" fontFamily="monospace">
            CUSTOMS WALL
          </text>

          {/* PIER A GATES (A1 - A4) */}
          {pierAGates.map((gate, idx) => renderSvgGateBay(gate, 24 + idx * 129, 86, 121, 215, false))}

          {/* PIER B GATES (B1 - B4) */}
          {pierBGates.map((gate, idx) => renderSvgGateBay(gate, 584 + idx * 129, 86, 121, 215, true))}

          {/* CUL-DE-SAC APRON ALLEYWAY A (SINGLE-LANE TAXIWAY) */}
          <g transform="translate(24, 330)">
            <rect
              x="0"
              y="0"
              width="512"
              height="68"
              rx="10"
              fill={alleyMutex.ALLEY_A ? 'rgba(6,182,212,0.12)' : 'rgba(15,23,42,0.85)'}
              stroke={alleyMutex.ALLEY_A ? '#06B6D4' : '#0E7490'}
              strokeWidth="2"
              strokeDasharray="10 6"
            />
            <line x1="20" y1="34" x2="492" y2="34" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="12 8" opacity="0.65" />
            <text x="16" y="22" fill="#22D3EE" fontSize="11" fontWeight="800" fontFamily="monospace">
              CUL-DE-SAC TAXIWAY: ALLEY_A (SINGLE-LANE MUTEX)
            </text>
            <text x="16" y="54" fill={alleyMutex.ALLEY_A ? '#A5F3FC' : '#64748B'} fontSize="11" fontWeight="700" fontFamily="monospace">
              {alleyMutex.ALLEY_A ? `🔒 MUTEX HELD BY: ${alleyMutex.ALLEY_A} (PUSHBACK ACTIVE)` : '✓ ALLEY_A STATUS: CLEAR / FREE'}
            </text>
            <text x="496" y="22" textAnchor="end" fill="#94A3B8" fontSize="10" fontFamily="monospace">
              &larr; TO RUNWAY 27L
            </text>
          </g>

          {/* CUL-DE-SAC APRON ALLEYWAY B (SINGLE-LANE WIDE-BODY TAXIWAY) */}
          <g transform="translate(584, 330)">
            <rect
              x="0"
              y="0"
              width="512"
              height="68"
              rx="10"
              fill={alleyMutex.ALLEY_B ? 'rgba(168,85,247,0.16)' : 'rgba(15,23,42,0.85)'}
              stroke={alleyMutex.ALLEY_B ? '#22D3EE' : '#6D28D9'}
              strokeWidth="2"
              strokeDasharray="10 6"
            />
            <line x1="20" y1="34" x2="492" y2="34" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="12 8" opacity="0.65" />
            <text x="16" y="22" fill="#C084FC" fontSize="11" fontWeight="800" fontFamily="monospace">
              CUL-DE-SAC TAXIWAY: ALLEY_B (WIDE-BODY SINGLE-LANE)
            </text>
            <text x="16" y="54" fill={alleyMutex.ALLEY_B ? '#A5F3FC' : '#64748B'} fontSize="11" fontWeight="700" fontFamily="monospace">
              {alleyMutex.ALLEY_B ? `🔒 MUTEX HELD BY: ${alleyMutex.ALLEY_B} (PUSHBACK ACTIVE)` : '✓ ALLEY_B STATUS: CLEAR / FREE'}
            </text>
            <text x="496" y="22" textAnchor="end" fill="#94A3B8" fontSize="10" fontFamily="monospace">
              TO RUNWAY 27R &rarr;
            </text>
          </g>

          {/* Footer helper note */}
          <text x="560" y="432" textAnchor="middle" fill="#64748B" fontSize="10.5" fontFamily="monospace">
            MODULE 1 (CONSTRAINT GATE SOLVER) + MODULE 3 (APRON CUL-DE-SAC DEADLOCK GUARD) • LIVE DIGITAL TWIN
          </text>
        </svg>
      </div>

      {/* Compact Active Wave Lock / Reassignment Strip */}
      <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between flex-wrap gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 text-slate-400">
          <span>Locked Flights:</span>
          {flights.filter(f => f.is_gate_locked === 1).length === 0 ? (
            <span className="text-slate-500">None (Click any SVG gate to lock)</span>
          ) : (
            flights.filter(f => f.is_gate_locked === 1).map(f => (
              <span key={f.flight_id} className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-700 text-amber-300 flex items-center gap-1">
                <Lock className="w-3 h-3" /> {f.flight_id} @ {f.assigned_gate}
              </span>
            ))
          )}
        </div>
        <div className="text-slate-400">
          Rescued / Reassigned: <span className="text-emerald-400 font-bold">{flights.filter(f => f.status === 'CPM_RESCUED').length}</span>
        </div>
      </div>
    </div>
  );
}
