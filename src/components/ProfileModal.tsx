/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { UserAccount } from '../shared/types.ts';
import { User, Coins, Zap, Trophy, History, Shield, LogOut } from 'lucide-react';

interface ProfileModalProps {
  user: UserAccount;
  onUpdateAvatar: (avatar: string) => void;
  onLogout: () => void;
  onClose: () => void;
}

const AVATARS = ['🥕', '🐰', '🧑‍🌾', '🐹', '🦊', '🌾', '👑', '🦔', '🐸', '🦁'];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  user,
  onUpdateAvatar,
  onLogout,
  onClose,
}) => {
  const [history, setHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);

  useEffect(() => {
    fetch(`/api/history?userId=${user.id}`)
      .then(res => res.json())
      .then(data => {
        setHistory(data.history || []);
        setLoadingHistory(false);
      })
      .catch(() => setLoadingHistory(false));
  }, [user.id]);

  const winRate = user.stats.matchesPlayed > 0
    ? ((user.stats.wins / user.stats.matchesPlayed) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <span className="text-3xl filter drop-shadow">{user.avatar}</span>
            <div>
              <h2 className="text-xl font-game font-bold text-white flex items-center gap-2">
                <span>{user.username}</span>
                <span className="text-[10px] bg-amber-950 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                  {user.tier}
                </span>
              </h2>
              <span className="text-xs text-stone-400">ID: {user.id}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close profile"
            className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Avatar Chooser */}
        <div className="my-3">
          <span className="text-xs font-semibold text-stone-400 mb-1.5 block">Choose Your Avatar</span>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {AVATARS.map(av => (
              <button
                key={av}
                onClick={() => onUpdateAvatar(av)}
                className={`p-2 rounded-2xl text-2xl transition-all cursor-pointer ${
                  user.avatar === av
                    ? 'bg-orange-500/20 border-2 border-orange-500 scale-110'
                    : 'bg-stone-950/60 border border-stone-800 hover:border-stone-700'
                }`}
              >
                {av}
              </button>
            ))}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2 my-2">
          <div className="p-3 bg-stone-950/70 border border-stone-800 rounded-2xl flex flex-col items-center">
            <Coins size={16} className="text-amber-400 mb-1" />
            <span className="text-[10px] text-stone-400 uppercase tracking-wider">Play Coins</span>
            <span className="text-base font-game font-bold text-amber-300 font-mono">{user.coins}</span>
          </div>

          <div className="p-3 bg-stone-950/70 border border-stone-800 rounded-2xl flex flex-col items-center">
            <Zap size={16} className="text-cyan-400 mb-1" />
            <span className="text-[10px] text-stone-400 uppercase tracking-wider">Rank Rating</span>
            <span className="text-base font-game font-bold text-cyan-300 font-mono">{user.rankPoints}</span>
          </div>

          <div className="p-3 bg-stone-950/70 border border-stone-800 rounded-2xl flex flex-col items-center">
            <Trophy size={16} className="text-emerald-400 mb-1" />
            <span className="text-[10px] text-stone-400 uppercase tracking-wider">Win Rate</span>
            <span className="text-base font-game font-bold text-emerald-300 font-mono">{winRate}%</span>
          </div>
        </div>

        {/* Career Summary */}
        <div className="p-3 bg-stone-950/40 border border-stone-800/80 rounded-2xl text-xs space-y-1.5 my-2">
          <div className="flex justify-between text-stone-400">
            <span>Matches Completed:</span>
            <span className="text-white font-mono font-semibold">{user.stats.matchesPlayed}</span>
          </div>
          <div className="flex justify-between text-stone-400">
            <span>Victories / Defeats / Draws:</span>
            <span className="text-white font-mono font-semibold">{user.stats.wins}W - {user.stats.losses}L - {user.stats.draws}D</span>
          </div>
          <div className="flex justify-between text-stone-400">
            <span>Total Carrots Embedded:</span>
            <span className="text-orange-400 font-mono font-semibold">{user.stats.carrotsEmbedded}</span>
          </div>
          <div className="flex justify-between text-stone-400">
            <span>Current / Best Win Streak:</span>
            <span className="text-amber-400 font-mono font-semibold">{user.stats.winStreak} (Best: {user.stats.bestWinStreak})</span>
          </div>
        </div>

        {/* Match History */}
        <div className="flex-1 overflow-y-auto mt-2 pr-1">
          <span className="text-xs font-semibold text-stone-400 flex items-center gap-1.5 mb-2">
            <History size={14} /> Recent Match Records
          </span>
          {loadingHistory ? (
            <div className="text-center py-4 text-xs text-stone-500">Loading history...</div>
          ) : history.length === 0 ? (
            <div className="text-center py-4 text-xs text-stone-500">No matches completed yet.</div>
          ) : (
            <div className="space-y-1.5">
              {history.map(m => {
                const isWin = m.winnerUserId === user.id;
                const isDraw = m.winnerUserId === 'draw';
                return (
                  <div
                    key={m.id}
                    className="p-2.5 bg-stone-950/60 border border-stone-800/80 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        isWin ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30' : isDraw ? 'bg-stone-800 text-stone-400' : 'bg-rose-950 text-rose-400 border border-rose-500/30'
                      }`}>
                        {isWin ? 'WIN' : isDraw ? 'DRAW' : 'LOSS'}
                      </span>
                      <span className="text-stone-300 font-medium">
                        vs {m.player1Name === user.username ? m.player2Name : m.player1Name}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-stone-500">
                        {m.winReason === 'center_collision' ? 'Center Hit' : 'Timeout'}
                      </span>
                      <span className="font-mono font-bold text-stone-200">
                        {m.finalScoreP1} - {m.finalScoreP2}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Logout button */}
        <div className="mt-4 pt-3 border-t border-stone-800 flex justify-between items-center">
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Switch Account / Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
