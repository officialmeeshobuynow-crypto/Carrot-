/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import type { MatchMode } from '../shared/types.ts';
import {
  Users,
  Lock,
  Bot,
  Zap,
  Copy,
  Check,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Share2,
} from 'lucide-react';

interface MatchmakingModalProps {
  inQueue: boolean;
  queuePosition?: number;
  privateRoomCode?: string;
  onJoinQueue: (mode: MatchMode) => void;
  onLeaveQueue: () => void;
  onCreatePrivateRoom: () => void;
  onJoinPrivateRoom: (code: string) => void;
  onStartPractice: () => void;
  onClose: () => void;
}

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  inQueue,
  queuePosition = 1,
  privateRoomCode,
  onJoinQueue,
  onLeaveQueue,
  onCreatePrivateRoom,
  onJoinPrivateRoom,
  onStartPractice,
  onClose,
}) => {
  const [tab, setTab] = useState<'quick' | 'private' | 'practice' | 'ranked'>('quick');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopyLink = () => {
    if (!privateRoomCode) return;
    const url = `${window.location.origin}?room=${privateRoomCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-stone-800">
          <div>
            <h2 className="text-2xl font-game font-bold text-white flex items-center gap-2">
              <span>🥕</span> Carrot Battle Modes
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Select your real-time multiplayer arena mode
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab selection */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-stone-950 rounded-2xl my-4 border border-stone-800/80">
          <button
            onClick={() => setTab('quick')}
            className={`py-2 px-1 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              tab === 'quick'
                ? 'bg-orange-500 text-white shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Quick Match
          </button>
          <button
            onClick={() => setTab('ranked')}
            className={`py-2 px-1 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              tab === 'ranked'
                ? 'bg-amber-500 text-stone-950 shadow-md font-bold'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Ranked
          </button>
          <button
            onClick={() => setTab('private')}
            className={`py-2 px-1 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              tab === 'private'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Private Room
          </button>
          <button
            onClick={() => setTab('practice')}
            className={`py-2 px-1 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              tab === 'practice'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Practice Bot
          </button>
        </div>

        {/* Tab Contents */}
        <div className="min-h-[220px] flex flex-col justify-center">
          {/* TAB 1: QUICK MATCH */}
          {tab === 'quick' && (
            <div className="flex flex-col items-center text-center py-2">
              <div className="w-16 h-16 bg-orange-500/10 text-orange-400 rounded-2xl flex items-center justify-center mb-3 border border-orange-500/20">
                <Users size={32} />
              </div>
              <h3 className="text-lg font-game font-bold text-white mb-1">
                Real-Time 1v1 Quick Match
              </h3>
              <p className="text-xs text-stone-400 max-w-xs mb-5">
                Automatically match with another real player online over WebSockets. Insert carrots into the rotating soil without center-collision!
              </p>

              {inQueue ? (
                <div className="flex flex-col items-center gap-3 w-full">
                  <div className="flex items-center gap-2 text-sm font-semibold text-orange-400">
                    <Loader2 size={18} className="animate-spin" />
                    <span>Searching for online opponent (Position #{queuePosition})...</span>
                  </div>
                  <button
                    onClick={onLeaveQueue}
                    className="py-2.5 px-6 rounded-2xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-semibold cursor-pointer border border-stone-700"
                  >
                    Cancel Matchmaking
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onJoinQueue('quick_match')}
                  className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white font-game font-bold text-base shadow-lg shadow-orange-950/50 cursor-pointer active:scale-95 transition-transform"
                >
                  FIND MATCH NOW
                </button>
              )}
            </div>
          )}

          {/* TAB 2: RANKED LADDER */}
          {tab === 'ranked' && (
            <div className="flex flex-col items-center text-center py-2">
              <div className="w-16 h-16 bg-amber-500/10 text-amber-400 rounded-2xl flex items-center justify-center mb-3 border border-amber-500/20">
                <Zap size={32} />
              </div>
              <h3 className="text-lg font-game font-bold text-white mb-1">
                Competitive Ranked Ladder
              </h3>
              <p className="text-xs text-stone-400 max-w-xs mb-5">
                Compete for MMR ladder rating, win streaks, and leaderboard prestige. Verified server authoritative anti-cheat enabled.
              </p>

              {inQueue ? (
                <div className="flex flex-col items-center gap-3 w-full">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                    <Loader2 size={18} className="animate-spin" />
                    <span>Matching ranked opponents...</span>
                  </div>
                  <button
                    onClick={onLeaveQueue}
                    className="py-2.5 px-6 rounded-2xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-semibold cursor-pointer border border-stone-700"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onJoinQueue('ranked')}
                  className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-stone-950 font-game font-extrabold text-base shadow-lg shadow-amber-950/50 cursor-pointer active:scale-95 transition-transform"
                >
                  ENTER RANKED QUEUE
                </button>
              )}
            </div>
          )}

          {/* TAB 3: PRIVATE ROOM & FRIEND BATTLE */}
          {tab === 'private' && (
            <div className="flex flex-col gap-4 py-1">
              {privateRoomCode ? (
                /* Created Room State */
                <div className="flex flex-col items-center text-center p-4 bg-stone-950/80 rounded-2xl border border-purple-500/30">
                  <span className="text-xs font-semibold uppercase tracking-wider text-purple-400">
                    Private Room Created
                  </span>
                  <div className="my-2 px-6 py-2.5 bg-purple-950/60 border border-purple-500/50 rounded-2xl">
                    <span className="text-3xl font-game font-extrabold tracking-widest text-purple-200">
                      {privateRoomCode}
                    </span>
                  </div>
                  <p className="text-xs text-stone-400 mb-3">
                    Share this room code or direct invitation link with your friend:
                  </p>
                  <div className="flex gap-2 w-full">
                    <button
                      onClick={handleCopyLink}
                      className="flex-1 py-2.5 px-4 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {copied ? <Check size={16} /> : <Share2 size={16} />}
                      <span>{copied ? 'Link Copied!' : 'Share Invitation Link'}</span>
                    </button>
                  </div>
                  <div className="mt-4 flex items-center gap-2 text-xs text-purple-300/80">
                    <Loader2 size={14} className="animate-spin" />
                    <span>Waiting for opponent to connect...</span>
                  </div>
                </div>
              ) : (
                /* Create or Join Options */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Create Room */}
                  <div className="p-4 bg-stone-950/60 border border-stone-800 rounded-2xl flex flex-col justify-between">
                    <div>
                      <div className="w-10 h-10 bg-purple-500/10 text-purple-400 rounded-xl flex items-center justify-center mb-2">
                        <Lock size={20} />
                      </div>
                      <h4 className="font-bold text-sm text-white">Create Room</h4>
                      <p className="text-[11px] text-stone-400 mt-1">
                        Generate a 6-digit room code to share with a friend.
                      </p>
                    </div>
                    <button
                      onClick={onCreatePrivateRoom}
                      className="mt-4 py-2.5 px-4 bg-purple-600 hover:bg-purple-500 text-white font-game font-bold text-xs rounded-xl shadow-md cursor-pointer active:scale-95 transition-transform"
                    >
                      CREATE NEW ROOM
                    </button>
                  </div>

                  {/* Join Room */}
                  <div className="p-4 bg-stone-950/60 border border-stone-800 rounded-2xl flex flex-col justify-between">
                    <div>
                      <div className="w-10 h-10 bg-cyan-500/10 text-cyan-400 rounded-xl flex items-center justify-center mb-2">
                        <Users size={20} />
                      </div>
                      <h4 className="font-bold text-sm text-white">Join Room</h4>
                      <p className="text-[11px] text-stone-400 mt-1">
                        Enter code provided by your friend.
                      </p>
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="e.g. 7K9M2P"
                        value={joinCodeInput}
                        onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                        className="w-full mt-2 px-3 py-1.5 bg-stone-900 border border-stone-700 rounded-xl font-game font-bold tracking-widest text-center text-sm text-white focus:outline-none focus:border-cyan-500 uppercase"
                      />
                    </div>
                    <button
                      onClick={() => onJoinPrivateRoom(joinCodeInput)}
                      disabled={joinCodeInput.trim().length < 4}
                      className="mt-4 py-2.5 px-4 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-game font-bold text-xs rounded-xl shadow-md cursor-pointer active:scale-95 transition-transform"
                    >
                      JOIN ROOM
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PRACTICE MODE */}
          {tab === 'practice' && (
            <div className="flex flex-col items-center text-center py-2">
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 rounded-2xl flex items-center justify-center mb-3 border border-emerald-500/20">
                <Bot size={32} />
              </div>
              <h3 className="text-lg font-game font-bold text-white mb-1">
                Solo Practice Mode
              </h3>
              <p className="text-xs text-stone-400 max-w-xs mb-3">
                Sharpen your reflexes against TruffleBot [AI]. Practice timing your insertions around existing obstacles.
              </p>
              <div className="mb-4 px-3 py-1.5 bg-stone-950/70 border border-stone-800 rounded-xl text-[11px] text-stone-400 flex items-center gap-2">
                <ShieldAlert size={14} className="text-amber-400 shrink-0" />
                <span>Notice: Practice matches do not award competitive ranked ladder MMR.</span>
              </div>
              <button
                onClick={onStartPractice}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-game font-bold text-base shadow-lg shadow-emerald-950/50 cursor-pointer active:scale-95 transition-transform"
              >
                START PRACTICE GAME
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
