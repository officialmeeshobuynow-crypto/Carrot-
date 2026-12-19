/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { LeaderboardRecord } from '../shared/types.ts';
import { Trophy, Medal, Flame, Zap } from 'lucide-react';

interface LeaderboardModalProps {
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all_time'>('all_time');
  const [leaders, setLeaders] = useState<LeaderboardRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/leaderboard?period=${period}`)
      .then(res => res.json())
      .then(data => {
        setLeaders(data.leaderboard || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [period]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-amber-500/10 text-amber-400 rounded-2xl flex items-center justify-center">
              <Trophy size={22} />
            </div>
            <div>
              <h2 className="text-xl font-game font-bold text-white">Carrot Arena Rankings</h2>
              <p className="text-xs text-stone-400">Server-verified competitive leaderboards</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close leaderboard"
            className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Periods */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-stone-950 rounded-2xl my-3 border border-stone-800/80">
          {(['daily', 'weekly', 'monthly', 'all_time'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`py-1.5 text-xs font-semibold rounded-xl capitalize transition-all cursor-pointer ${
                period === p ? 'bg-amber-500 text-stone-950 font-bold' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              {p.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Leaderboard Table List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {loading ? (
            <div className="py-12 text-center text-xs text-stone-500">Loading ladder rankings...</div>
          ) : leaders.length === 0 ? (
            <div className="py-12 text-center text-xs text-stone-500">No ranked matches recorded for this period.</div>
          ) : (
            leaders.map((entry, idx) => {
              const isTop3 = idx < 3;
              return (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                    idx === 0
                      ? 'bg-amber-950/30 border-amber-500/40'
                      : idx === 1
                      ? 'bg-stone-800/60 border-stone-600/40'
                      : idx === 2
                      ? 'bg-amber-950/20 border-amber-700/30'
                      : 'bg-stone-950/50 border-stone-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Rank Badge */}
                    <div className="w-7 text-center font-game font-bold text-sm">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${entry.rank}`}
                    </div>

                    {/* Avatar */}
                    <span className="text-2xl filter drop-shadow">{entry.avatar}</span>

                    {/* Username and Tier */}
                    <div className="flex flex-col text-left">
                      <span className="font-bold text-sm text-white tracking-wide">
                        {entry.username}
                      </span>
                      <span className="text-[10px] text-amber-400/90 font-medium">
                        {entry.tier}
                      </span>
                    </div>
                  </div>

                  {/* Points and Wins */}
                  <div className="flex flex-col items-end">
                    <span className="font-mono font-bold text-sm text-amber-300">
                      {entry.rankPoints} MMR
                    </span>
                    <span className="text-[10px] text-stone-400 font-mono">
                      {entry.wins} wins ({(entry.winRate * 100).toFixed(0)}%)
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
