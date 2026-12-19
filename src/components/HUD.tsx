/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import type { MatchState } from '../shared/types.ts';
import { Volume2, VolumeX, Smartphone, X, Flame } from 'lucide-react';
import { sound } from '../services/sound.ts';

interface HUDProps {
  match: MatchState;
  assignedSlot: 'player1' | 'player2';
  onLeaveMatch: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  match,
  assignedSlot,
  onLeaveMatch,
}) => {
  const [soundOn, setSoundOn] = useState<boolean>(sound.enabled);
  const [vibOn, setVibOn] = useState<boolean>(sound.vibrationEnabled);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.enabled = !sound.enabled;
    setSoundOn(sound.enabled);
  };

  const toggleVibration = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.vibrationEnabled = !sound.vibrationEnabled;
    setVibOn(sound.vibrationEnabled);
  };

  const oppSlot = assignedSlot === 'player1' ? 'player2' : 'player1';
  const oppPlayer = match[oppSlot];
  const isSuddenDeath = match.status === 'sudden_death';

  return (
    <header className="absolute top-0 left-0 right-0 z-20 p-4 flex items-center justify-between pointer-events-none select-none">
      {/* Top Left: Clean White Close "✕" Button (Matching user screenshot) */}
      <button
        onClick={e => {
          e.stopPropagation();
          onLeaveMatch();
        }}
        aria-label="Exit or leave match"
        className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-all cursor-pointer pointer-events-auto active:scale-95"
      >
        <X size={26} strokeWidth={2.5} />
      </button>

      {/* Top Center: Sleek 60s Match Timer & Live Real-Time Count comparison */}
      <div className="flex flex-col items-center pointer-events-auto">
        <div className={`px-4 py-1 rounded-full backdrop-blur-md border flex items-center gap-2.5 shadow-lg ${
          isSuddenDeath
            ? 'bg-rose-950/80 border-rose-500/60 text-rose-300 animate-pulse'
            : match.timeRemainingSeconds <= 10
            ? 'bg-amber-950/80 border-amber-500/60 text-amber-300 animate-bounce'
            : 'bg-stone-900/80 border-stone-800 text-stone-200'
        }`}>
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
            {isSuddenDeath ? 'SUDDEN DEATH' : match.mode === 'practice_bot' ? 'PRACTICE' : 'MATCH'}
          </span>
          <span className="text-base font-game font-extrabold tabular-nums">
            {match.status === 'countdown' ? 'READY' : `${match.timeRemainingSeconds}s`}
          </span>
        </div>

        {/* Live Carrots Count Comparison Badge */}
        <div className="mt-1 flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-stone-800 text-[11px] font-semibold">
          <span className="text-orange-400 font-bold">You: {match[assignedSlot].score} 🥕</span>
          <span className="text-stone-500">|</span>
          <span className="text-purple-400 font-bold">{oppPlayer.name}: {oppPlayer.score} 🥕</span>
        </div>

        {/* Sudden Death alert */}
        {isSuddenDeath && (
          <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-rose-400 bg-rose-950/90 px-2 py-0.5 rounded-full border border-rose-500/40">
            <Flame size={12} />
            <span>FIRST POINT WINS!</span>
          </div>
        )}
      </div>

      {/* Top Right: Opponent live real count card & Audio toggle */}
      <div className="flex items-center gap-2 pointer-events-auto">
        {/* Opponent score pill with live count */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-stone-900/80 backdrop-blur-md border border-purple-500/40 text-xs shadow-md">
          <span className="text-lg filter drop-shadow">{oppPlayer.avatar}</span>
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-stone-400 max-w-[70px] truncate font-semibold">
              {oppPlayer.name}
            </span>
            <span className="text-xs font-mono font-extrabold text-purple-300">
              {oppPlayer.score} Carrots
            </span>
          </div>
        </div>

        {/* Audio Mute toggle */}
        <button
          onClick={toggleSound}
          aria-label={soundOn ? 'Mute audio' : 'Unmute audio'}
          className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md text-stone-300 flex items-center justify-center transition-colors cursor-pointer"
        >
          {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </div>
    </header>
  );
};
