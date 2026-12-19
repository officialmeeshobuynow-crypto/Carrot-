/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import type { MatchState } from '../shared/types.ts';
import { Trophy, Skull, Coins, Zap, RotateCcw, Home, AlertOctagon } from 'lucide-react';
import { sound } from '../services/sound.ts';

interface GameOverModalProps {
  match: MatchState;
  assignedSlot: 'player1' | 'player2';
  onRematch: () => void;
  onLobby: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  match,
  assignedSlot,
  onRematch,
  onLobby,
}) => {
  const isWinner = match.winnerSlot === assignedSlot;
  const isDraw = match.winnerSlot === 'draw';
  const myPlayer = match[assignedSlot];
  const oppSlot = assignedSlot === 'player1' ? 'player2' : 'player1';
  const oppPlayer = match[oppSlot];

  useEffect(() => {
    if (isWinner) {
      sound.playVictory();
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#ea580c', '#38bdf8', '#eab308', '#22c55e'],
      });
    } else if (!isDraw) {
      sound.playDefeat();
    }
  }, [isWinner, isDraw]);

  const isCenterCollision = match.winReason === 'center_collision';
  const losingPlayerWasMe = match.collisionEvent?.losingSlot === assignedSlot;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center relative overflow-hidden">
        {/* Glow backdrop */}
        <div className={`absolute -top-24 w-72 h-72 rounded-full blur-3xl opacity-30 ${
          isWinner ? 'bg-amber-500' : isDraw ? 'bg-blue-500' : 'bg-rose-500'
        }`} />

        {/* Status Icon */}
        <div className="relative mb-3">
          {isWinner ? (
            <div className="w-20 h-20 bg-gradient-to-tr from-amber-500 to-yellow-400 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/30 text-stone-950">
              <Trophy size={42} strokeWidth={2.2} />
            </div>
          ) : isDraw ? (
            <div className="w-20 h-20 bg-gradient-to-tr from-blue-500 to-cyan-400 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/30 text-stone-950">
              <Zap size={42} strokeWidth={2.2} />
            </div>
          ) : (
            <div className="w-20 h-20 bg-gradient-to-tr from-rose-600 to-red-500 rounded-2xl flex items-center justify-center shadow-lg shadow-rose-600/30 text-white">
              <Skull size={42} strokeWidth={2.2} />
            </div>
          )}
        </div>

        {/* Title */}
        <h2 className={`text-3xl font-game font-extrabold tracking-wide mb-1 ${
          isWinner ? 'text-amber-400' : isDraw ? 'text-cyan-400' : 'text-rose-400'
        }`}>
          {isWinner ? 'VICTORY!' : isDraw ? 'DRAW!' : 'DEFEAT!'}
        </h2>

        {/* Center Collision Highlight Details */}
        {isCenterCollision ? (
          <div className="w-full my-3 p-3.5 bg-rose-950/60 border border-rose-500/40 rounded-2xl flex items-start gap-3 text-left">
            <AlertOctagon size={24} className="text-rose-400 shrink-0 mt-0.5" />
            <div className="flex flex-col">
              <span className="text-xs font-bold font-game uppercase tracking-wider text-rose-300">
                CENTER HIT — GAME OVER!
              </span>
              <p className="text-xs text-rose-200/90 mt-0.5 leading-relaxed">
                {losingPlayerWasMe
                  ? 'Your launched carrot directly penetrated the central collision zone of an embedded carrot.'
                  : `${oppPlayer.name} triggered a central collision and was eliminated.`}
              </p>
              <span className="text-[10px] text-rose-400/80 mt-1 italic">
                Rule note: Safe side grazing is allowed, but center hit is fatal.
              </span>
            </div>
          </div>
        ) : (
          <p className="text-stone-400 text-sm mb-4">
            {match.winReason === 'sudden_death_first_score'
              ? 'Sudden death decisive point scored!'
              : match.winReason === 'opponent_disconnect'
              ? 'Opponent left the match.'
              : 'Match duration reached. Higher score wins!'}
          </p>
        )}

        {/* Scores Overview */}
        <div className="w-full grid grid-cols-2 gap-3 my-2">
          {/* My Score */}
          <div className="bg-stone-950/70 border border-stone-800 rounded-2xl p-3 flex flex-col items-center">
            <span className="text-xs text-stone-400 font-semibold truncate max-w-[120px]">
              {myPlayer.name} (YOU)
            </span>
            <span className="text-3xl font-game font-extrabold text-cyan-400 mt-0.5">
              {myPlayer.score}
            </span>
          </div>

          {/* Opponent Score */}
          <div className="bg-stone-950/70 border border-stone-800 rounded-2xl p-3 flex flex-col items-center">
            <span className="text-xs text-stone-400 font-semibold truncate max-w-[120px]">
              {oppPlayer.name}
            </span>
            <span className="text-3xl font-game font-extrabold text-purple-400 mt-0.5">
              {oppPlayer.score}
            </span>
          </div>
        </div>

        {/* Virtual Rewards Breakdown */}
        {match.mode !== 'practice_bot' ? (
          <div className="w-full flex items-center justify-around py-3 px-4 bg-stone-950/50 border border-stone-800/80 rounded-2xl my-2">
            <div className="flex items-center gap-2">
              <Coins size={18} className="text-amber-400" />
              <div className="flex flex-col text-left">
                <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">Play Coins</span>
                <span className="text-sm font-bold text-amber-300 font-mono">
                  {isWinner ? '+50 COINS' : isDraw ? '+20 COINS' : '+10 COINS'}
                </span>
              </div>
            </div>

            <div className="h-6 w-px bg-stone-800" />

            <div className="flex items-center gap-2">
              <Zap size={18} className="text-cyan-400" />
              <div className="flex flex-col text-left">
                <span className="text-[10px] text-stone-400 font-medium uppercase tracking-wider">Rank Points</span>
                <span className={`text-sm font-bold font-mono ${isWinner ? 'text-emerald-400' : isDraw ? 'text-stone-300' : 'text-rose-400'}`}>
                  {isWinner ? '+25 MMR' : isDraw ? '+5 MMR' : '-15 MMR'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-stone-500 py-1 font-medium">
            Practice mode matches do not alter competitive ladder points.
          </div>
        )}

        {/* Action Buttons */}
        <div className="w-full flex flex-col sm:flex-row gap-2.5 mt-4">
          <button
            onClick={onRematch}
            className="flex-1 py-3 px-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white font-game font-bold rounded-2xl shadow-lg shadow-orange-950/50 flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw size={16} />
            <span>PLAY AGAIN</span>
          </button>
          <button
            onClick={onLobby}
            className="py-3 px-5 bg-stone-800 hover:bg-stone-700 text-stone-200 font-game font-semibold rounded-2xl border border-stone-700/60 flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
          >
            <Home size={16} />
            <span>LOBBY</span>
          </button>
        </div>
      </div>
    </div>
  );
};
