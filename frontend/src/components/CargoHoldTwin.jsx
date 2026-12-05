import React, { useState, useEffect } from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, Scale } from 'lucide-react';
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceArea, ReferenceLine
} from 'recharts';

export default function CargoHoldTwin({ stateVersion = 0 }) {
  const [flightId, setFlightId] = useState('AI-102');
  const [trimData, setTrimData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchTrim = async (fId = flightId) => {
    setLoading(true);
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/cargo/trim/${fId}`);
      const json = await res.json();
      setTrimData(json);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrim(flightId);
  }, [flightId, stateVersion]);

  const moveCargo = async (itemId, targetHold) => {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/cargo/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: itemId,
          flight_id: flightId,
          target_hold: targetHold
        })
      });
      const json = await res.json();
      setTrimData(json);
    } catch (e) {
      console.error(e);
    }
  };

  const items = trimData?.items || [];
  const percentMac = trimData?.percent_mac ?? 22.0;
  const isSafe = Boolean(trimData?.is_loadsheet_cleared && trimData?.is_trim_safe);

  const cgChartData = [
    {
      x: percentMac,
      y: Math.round(((trimData?.total_weight_kg || 59230) / 1000) * 10) / 10,
      name: `${flightId} Takeoff CG`
    }
  ];

  const getHazardBadge = (hazard) => {
    switch (hazard) {
      case 'DRY_ICE':
        return 'bg-blue-950 text-blue-300 border-blue-700';
      case 'LIVE_ANIMAL':
        return 'bg-emerald-950 text-emerald-300 border-emerald-700';
      case 'LITHIUM_BAT':
        return 'bg-purple-950 text-purple-300 border-purple-700';
      case 'FLAMMABLE':
        return 'bg-rose-950 text-rose-300 border-rose-700';
      case 'OXIDIZER':
        return 'bg-amber-950 text-amber-300 border-amber-700';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col gap-5 shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800 flex-wrap gap-2">
        <div>
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <Scale className="w-4 h-4 text-cyan-400" />
            Module 4: Lower-Deck Cargo Hold Twin &amp; Weight &amp; Balance (% MAC)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Physics CG Datum Calculator (OEW 52,000kg @ 24.5m) + IATA Dangerous Goods Segregation Auditor
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={flightId}
            onChange={(e) => setFlightId(e.target.value)}
            className="bg-slate-950 border border-slate-700 text-cyan-400 font-mono text-xs rounded px-2.5 py-1.5 focus:outline-none focus:border-cyan-400"
          >
            <option value="AI-102">AI-102 (B777-300ER)</option>
            <option value="EK-501">EK-501 (B777-300ER)</option>
          </select>

          <div className={`px-3 py-1.5 rounded-lg border font-mono text-xs font-bold flex items-center gap-2 ${
            isSafe
              ? 'bg-emerald-950/80 border-emerald-700 text-emerald-300'
              : 'bg-rose-950 border-rose-600 text-rose-200 animate-pulse'
          }`}>
            {isSafe ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
            <span>{isSafe ? 'LOADSHEET CLEARED FOR TAKEOFF' : 'LOADSHEET LOCKOUT: DISPATCH BLOCKED'}</span>
          </div>
        </div>
      </div>

      {/* Violation Alert Box */}
      {trimData?.violations?.length > 0 && (
        <div className="bg-rose-950/60 border border-rose-800 rounded-lg p-3 space-y-1 font-mono text-xs text-rose-200">
          <div className="font-bold flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="w-4 h-4" />
            CRITICAL AERODYNAMIC / IATA DG VIOLATION DETECTED:
          </div>
          {trimData.violations.map((v, i) => (
            <p key={i} className="pl-5">• {v}</p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LOWER DECK HOLDS */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-mono text-slate-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
            <span>OEW: 52,000 kg @ 24.5m</span>
            <span>Total Weight: {trimData?.total_weight_kg || 0} kg</span>
            <span>CG Datum: {trimData?.cg_datum_m || 24.5}m</span>
            <span className={`font-bold ${trimData?.is_trim_safe ? 'text-cyan-400' : 'text-rose-400'}`}>
              % MAC: {trimData?.percent_mac}%
            </span>
          </div>

          {['FWD_HOLD', 'AFT_HOLD', 'BULK_HOLD'].map((hold) => {
            const holdItems = items.filter(it => it.hold_zone === hold);
            const holdArm = hold === 'FWD_HOLD' ? '14.2m' : (hold === 'AFT_HOLD' ? '29.8m' : '38.5m');

            return (
              <div key={hold} className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-cyan-400">{hold}</span>
                    <span className="text-slate-500">Arm: {holdArm}</span>
                  </div>
                  <span className="text-slate-400">{holdItems.length} ULD Container(s)</span>
                </div>

                <div className="space-y-2">
                  {holdItems.length === 0 ? (
                    <div className="text-center text-slate-600 font-mono text-xs py-2">Hold Empty</div>
                  ) : (
                    holdItems.map((item) => (
                      <div
                        key={item.item_id}
                        className="bg-slate-900 border border-slate-800 rounded p-2 flex items-center justify-between flex-wrap gap-2 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-200">{item.item_id}</span>
                          <span className="text-slate-400">{item.weight_kg} kg</span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getHazardBadge(item.hazard_class)}`}>
                            {item.hazard_class}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          {hold !== 'FWD_HOLD' && (
                            <button
                              onClick={() => moveCargo(item.item_id, 'FWD_HOLD')}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] border border-slate-700"
                            >
                              &larr; FWD
                            </button>
                          )}
                          {hold !== 'AFT_HOLD' && (
                            <button
                              onClick={() => moveCargo(item.item_id, 'AFT_HOLD')}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] border border-slate-700"
                            >
                              AFT
                            </button>
                          )}
                          {hold !== 'BULK_HOLD' && (
                            <button
                              onClick={() => moveCargo(item.item_id, 'BULK_HOLD')}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] border border-slate-700"
                            >
                              BULK &rarr;
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* CG ENVELOPE CHART */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold font-mono text-slate-200 uppercase">
              Certified Takeoff CG Envelope (% MAC)
            </span>
            <span className={`text-xs font-mono font-bold ${isSafe ? 'text-emerald-400' : 'text-rose-400'}`}>
              Safe Envelope: 14.0% – 32.5%
            </span>
          </div>

          <div className="h-72 w-full mt-3">
            <ResponsiveContainer width="100%" height={280} minWidth={200}>
              <ScatterChart margin={{ top: 20, right: 24, bottom: 20, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  type="number"
                  dataKey="x"
                  domain={[0, 45]}
                  name="% MAC"
                  unit="%"
                  stroke="#64748B"
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  domain={[50, 68]}
                  name="Weight"
                  unit="T"
                  stroke="#64748B"
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ payload }) => {
                    if (payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-900 border border-slate-700 p-2 rounded text-xs font-mono shadow-xl text-slate-200">
                          <div className="font-bold text-slate-300 mb-1">{d.name}</div>
                          <div>CG: <span className={`font-bold ${isSafe ? 'text-cyan-400' : 'text-rose-400'}`}>{d.x}% MAC</span></div>
                          <div>Weight: <span className="font-bold text-slate-300">{d.y} Tons</span></div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceArea
                  x1={14.0}
                  x2={32.5}
                  y1={50}
                  y2={68}
                  fill="#10B981"
                  fillOpacity={0.14}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                />
                <ReferenceLine x={14.0} stroke="#10B981" strokeDasharray="3 3" label={{ value: 'FWD 14%', fill: '#10B981', fontSize: 10, position: 'insideTopLeft' }} />
                <ReferenceLine x={32.5} stroke="#10B981" strokeDasharray="3 3" label={{ value: 'AFT 32.5%', fill: '#10B981', fontSize: 10, position: 'insideTopRight' }} />

                <Scatter
                  name="Aircraft CG"
                  data={cgChartData}
                  fill={isSafe ? '#06B6D4' : '#F43F5E'}
                  shape={(props) => {
                    const { cx, cy } = props;
                    if (cx == null || cy == null || Number.isNaN(cx) || Number.isNaN(cy)) {
                      return null;
                    }
                    return (
                      <g>
                        <circle cx={cx} cy={cy} r={10} fill={isSafe ? '#06B6D4' : '#F43F5E'} opacity={0.25} />
                        <circle cx={cx} cy={cy} r={5.5} fill={isSafe ? '#22D3EE' : '#FB7185'} stroke="#0B1120" strokeWidth={2} />
                      </g>
                    );
                  }}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <div className="text-[11px] font-mono text-slate-400 border-t border-slate-800 pt-2 flex justify-between flex-wrap gap-2">
            <span>Tip: Shift ULD-101 to BULK_HOLD to test tail-heavy &gt;32.5% MAC breach</span>
            <span>Status: <strong className={isSafe ? 'text-emerald-400' : 'text-rose-400'}>{isSafe ? 'AIRWORTHY' : 'GROUNDED'}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
