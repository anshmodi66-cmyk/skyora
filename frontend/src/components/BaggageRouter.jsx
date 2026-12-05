import React from 'react';
import { Luggage, AlertOctagon, CheckCircle2, ArrowRight, Zap } from 'lucide-react';

export default function BaggageRouter({ transferBags = [] }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <Luggage className="w-4 h-4 text-cyan-400" />
            Module 5: Transfer Baggage Hot-Router Table
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time Minimum Connect Time (MCT) monitor. Slack &lt; 15 min triggers tarmac express cart bypass.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800 font-bold">
            Total Monitored: {transferBags.length}
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800 font-bold">
            Hot Transfers: {transferBags.filter(b => b.is_hot_transfer === 1).length}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto mt-3">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60">
              <th className="py-2 px-3">Bag ID (RFID)</th>
              <th className="py-2 px-3">Inbound</th>
              <th className="py-2 px-3">Outbound</th>
              <th className="py-2 px-3">MCT Slack</th>
              <th className="py-2 px-3">Current Checkpoint</th>
              <th className="py-2 px-3">Routing Protocol</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {transferBags.map((bag) => {
              const isHot = bag.is_hot_transfer === 1 || bag.mct_slack_min < 15;
              const isExpress = bag.current_checkpoint === 'EXPRESS_CART';

              return (
                <tr
                  key={bag.bag_id}
                  className={`hover:bg-slate-800/40 transition ${
                    isHot ? 'bg-rose-950/20' : ''
                  }`}
                >
                  <td className="py-2.5 px-3 font-bold text-slate-200 flex items-center gap-1.5">
                    <Luggage className={`w-3.5 h-3.5 ${isHot ? 'text-rose-400' : 'text-slate-400'}`} />
                    {bag.bag_id}
                  </td>
                  <td className="py-2.5 px-3 text-cyan-400">{bag.inbound_flight}</td>
                  <td className="py-2.5 px-3 text-purple-400">{bag.outbound_flight}</td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded font-bold ${
                      isHot 
                        ? 'bg-rose-950 text-rose-400 border border-rose-800 animate-pulse' 
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {bag.mct_slack_min} min
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded uppercase font-semibold ${
                      isExpress
                        ? 'bg-amber-950 text-amber-300 border border-amber-800'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {bag.current_checkpoint}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    {isHot ? (
                      <span className="flex items-center gap-1 text-rose-400 font-bold">
                        <Zap className="w-3.5 h-3.5" />
                        TARMAC EXPRESS CART DISPATCHED
                      </span>
                    ) : (
                      <span className="text-slate-500">Standard Conveyor Sort Belt</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
