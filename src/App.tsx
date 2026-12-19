/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import type {
  MatchMode,
  MatchState,
  UserAccount,
} from './shared/types.ts';
import { socketService } from './services/socket.ts';
import { sound } from './services/sound.ts';
import { GameCanvas } from './components/GameCanvas.tsx';
import { HUD } from './components/HUD.tsx';
import { GameOverModal } from './components/GameOverModal.tsx';
import { MatchmakingModal } from './components/MatchmakingModal.tsx';
import { LeaderboardModal } from './components/LeaderboardModal.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { AdminModal } from './components/AdminModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import {
  Trophy,
  User,
  ShieldAlert,
  HelpCircle,
  Coins,
  Zap,
  Play,
  Bot,
  Users,
  Lock,
  Flame,
} from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [activeMatch, setActiveMatch] = useState<MatchState | null>(null);
  const [assignedSlot, setAssignedSlot] = useState<'player1' | 'player2'>('player1');
  const [countdown, setCountdown] = useState<number | null>(null);

  // Matchmaking & Modals
  const [inQueue, setInQueue] = useState<boolean>(false);
  const [queuePosition, setQueuePosition] = useState<number>(1);
  const [privateRoomCode, setPrivateRoomCode] = useState<string | undefined>(undefined);

  const [showMatchModal, setShowMatchModal] = useState<boolean>(false);
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);
  const [showProfile, setShowProfile] = useState<boolean>(false);
  const [showAdmin, setShowAdmin] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showAuth, setShowAuth] = useState<boolean>(false);
  const [showGameOver, setShowGameOver] = useState<boolean>(false);

  const socketRef = useRef<any>(null);

  // Let the player clearly see the carrot piercing / collision impact before the modal covers the arena
  useEffect(() => {
    if (!activeMatch || activeMatch.status !== 'completed') {
      setShowGameOver(false);
      return;
    }
    if (activeMatch.winReason === 'center_collision') {
      const timer = setTimeout(() => setShowGameOver(true), 650);
      return () => clearTimeout(timer);
    }
    setShowGameOver(true);
  }, [activeMatch?.matchId, activeMatch?.status, activeMatch?.winReason]);

  // Initialize user account on load
  useEffect(() => {
    const savedUserId = localStorage.getItem('cba_user_id');
    if (savedUserId) {
      fetch('/api/auth/me', {
        headers: { 'x-user-id': savedUserId },
      })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data?.user) {
            setUser(data.user);
          } else {
            createInitialGuest();
          }
        })
        .catch(() => createInitialGuest());
    } else {
      createInitialGuest();
    }
  }, []);

  const createInitialGuest = () => {
    fetch('/api/auth/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          setUser(data.user);
          localStorage.setItem('cba_user_id', data.user.id);
        }
      })
      .catch(console.error);
  };

  // Connect socket when user is ready
  useEffect(() => {
    if (!user) return;
    const socket = socketService.connect(user);
    socketRef.current = socket;

    socket.on('queue:status', (data: { inQueue: boolean; position?: number }) => {
      setInQueue(data.inQueue);
      if (data.position) setQueuePosition(data.position);
    });

    socket.on('room:created', (data: { roomCode: string }) => {
      setPrivateRoomCode(data.roomCode);
    });

    socket.on('room:error', (data: { message: string }) => {
      console.warn('Room error:', data.message);
    });

    socket.on('match:created', (data: { match: MatchState; assignedSlot: 'player1' | 'player2' }) => {
      setActiveMatch(data.match);
      setAssignedSlot(data.assignedSlot);
      setShowMatchModal(false);
      setInQueue(false);
      setPrivateRoomCode(undefined);
    });

    socket.on('match:countdown_start', (data: { count: number }) => {
      setCountdown(data.count);
    });

    socket.on('match:countdown_tick', (data: { count: number }) => {
      setCountdown(data.count);
    });

    socket.on('match:started', (data: { match: MatchState }) => {
      setCountdown(null);
      setActiveMatch(data.match);
    });

    socket.on('match:tick_sync', (data: { timeRemainingSeconds: number; status: any; soilRotationAngle: number }) => {
      setActiveMatch(prev => (prev ? {
        ...prev,
        timeRemainingSeconds: data.timeRemainingSeconds,
        status: data.status,
        soilRotationAngle: data.soilRotationAngle,
      } : null));
    });

    socket.on('carrot:inserted', (data: any) => {
      sound.playEmbed(data.collisionType === 'SAFE_SIDE_CONTACT');
      setActiveMatch(prev => {
        if (!prev) return null;
        if (prev.embeddedCarrots.some(c => c.id === data.carrot?.id)) {
          return prev;
        }
        const isP1 = data.playerSlot === 'player1';
        return {
          ...prev,
          player1Carrots: isP1 ? [...(prev.player1Carrots || []), data.carrot] : (prev.player1Carrots || []),
          player2Carrots: !isP1 ? [...(prev.player2Carrots || []), data.carrot] : (prev.player2Carrots || []),
          embeddedCarrots: [...prev.embeddedCarrots, data.carrot],
          player1: { ...prev.player1, score: data.scoreP1 },
          player2: { ...prev.player2, score: data.scoreP2 },
        };
      });
    });

    socket.on('match:collision_game_over', (data: any) => {
      setActiveMatch(prev => {
        if (!prev) return null;
        return {
          ...prev,
          status: 'completed',
          winnerSlot: data.winnerSlot,
          winReason: 'center_collision',
          collisionEvent: {
            losingSlot: data.losingSlot,
            triggerCarrotAngle: data.triggerAngle,
            hitCarrotId: data.hitCarrotId,
            details: data.details,
            timestamp: Date.now(),
          },
          player1: { ...prev.player1, score: data.finalScoreP1 },
          player2: { ...prev.player2, score: data.finalScoreP2 },
        };
      });
    });

    socket.on('match:completed', (data: any) => {
      setActiveMatch(prev => (prev ? {
        ...prev,
        status: 'completed',
        winnerSlot: data.winnerSlot,
        winReason: data.winReason,
        player1: { ...prev.player1, score: data.finalScoreP1 },
        player2: { ...prev.player2, score: data.finalScoreP2 },
      } : null));

      // Refresh user stats & coins
      fetch('/api/auth/me', { headers: { 'x-user-id': user.id } })
        .then(res => res.json())
        .then(d => { if (d.user) setUser(d.user); });
    });

    // Check URL parameters for direct room joining or autostart
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      socket.emit('room:join', {
        roomCode: roomParam,
        userId: user.id,
        username: user.username,
        avatar: user.avatar,
      });
    } else if (params.get('autostart') === '1') {
      socket.emit('practice:start', {
        userId: user.id,
        username: user.username,
        avatar: user.avatar,
      });
    }

    return () => {
      socket.off('queue:status');
      socket.off('room:created');
      socket.off('room:error');
      socket.off('match:created');
      socket.off('match:countdown_start');
      socket.off('match:countdown_tick');
      socket.off('match:started');
      socket.off('match:tick_sync');
      socket.off('carrot:inserted');
      socket.off('match:collision_game_over');
      socket.off('match:completed');
    };
  }, [user]);

  // Launch Carrot action
  const handleLaunchCarrot = useCallback((sequenceNumber: number, launchAngleRad: number) => {
    if (!activeMatch || !user || !socketRef.current) return;
    socketRef.current.emit('carrot:launch', {
      matchId: activeMatch.matchId,
      userId: user.id,
      sequenceNumber,
      launchAngleRad,
    });
  }, [activeMatch, user]);

  // Leave Match action
  const handleLeaveMatch = useCallback(() => {
    if (!activeMatch || !user || !socketRef.current) return;
    socketRef.current.emit('match:leave', {
      matchId: activeMatch.matchId,
      userId: user.id,
    });
    setActiveMatch(null);
  }, [activeMatch, user]);

  // Matchmaking actions
  const handleJoinQueue = (mode: MatchMode) => {
    if (!user || !socketRef.current) return;
    socketRef.current.emit('queue:join', {
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      mode,
    });
  };

  const handleLeaveQueue = () => {
    if (!user || !socketRef.current) return;
    socketRef.current.emit('queue:leave', { userId: user.id });
    setInQueue(false);
  };

  const handleCreatePrivateRoom = () => {
    if (!user || !socketRef.current) return;
    socketRef.current.emit('room:create', {
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
    });
  };

  const handleJoinPrivateRoom = (code: string) => {
    if (!user || !socketRef.current) return;
    socketRef.current.emit('room:join', {
      roomCode: code,
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
    });
  };

  const handleStartPractice = () => {
    if (!user || !socketRef.current) return;
    setShowMatchModal(false);
    socketRef.current.emit('practice:start', {
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
    });
  };

  const handleRematch = () => {
    setActiveMatch(null);
    setShowMatchModal(true);
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-stone-950 text-stone-100 overflow-hidden font-sans">
      {/* ACTIVE GAMEPLAY SCREEN */}
      {activeMatch ? (
        <main className="relative w-full h-full flex flex-col justify-between overflow-hidden">
          {/* Top HUD */}
          <HUD
            match={activeMatch}
            assignedSlot={assignedSlot}
            onLeaveMatch={handleLeaveMatch}
          />

          {/* Canvas Gameplay Arena */}
          <div className="flex-1 w-full h-full relative">
            <GameCanvas
              match={activeMatch}
              assignedSlot={assignedSlot}
              onLaunchCarrot={handleLaunchCarrot}
            />

            {/* Countdown Overlay (3.. 2.. 1.. GO!) */}
            {countdown !== null && (
              <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none bg-black/40 backdrop-blur-xs">
                <div className="text-8xl font-game font-extrabold text-amber-400 animate-ping filter drop-shadow-[0_10px_20px_rgba(245,158,11,0.5)]">
                  {countdown === 0 ? 'GO!' : countdown}
                </div>
              </div>
            )}
          </div>

          {/* Game Over Modal */}
          {activeMatch.status === 'completed' && showGameOver && (
            <GameOverModal
              match={activeMatch}
              assignedSlot={assignedSlot}
              onRematch={handleRematch}
              onLobby={() => setActiveMatch(null)}
            />
          )}
        </main>
      ) : (
        /* LOBBY / HOMESCREEN */
        <main className="w-full h-full flex flex-col justify-between overflow-y-auto">
          {/* Top Bar Header */}
          <header className="w-full max-w-5xl mx-auto px-4 py-3 flex items-center justify-between border-b border-stone-800/80">
            {/* Logo */}
            <div className="flex items-center gap-2.5">
              <span className="text-3xl filter drop-shadow">🥕</span>
              <div className="flex flex-col">
                <h1 className="text-xl font-game font-extrabold tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-amber-300 to-orange-500">
                  CARROT BATTLE ARENA
                </h1>
                <span className="text-[10px] text-stone-400 font-semibold tracking-widest uppercase">
                  Real-Time Multiplayer Digging
                </span>
              </div>
            </div>

            {/* User Profile Pill & Actions */}
            {user && (
              <div className="flex items-center gap-2">
                {/* Virtual Coins */}
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 border border-amber-500/30 rounded-2xl">
                  <Coins size={15} className="text-amber-400" />
                  <span className="text-xs font-mono font-bold text-amber-300">{user.coins}</span>
                </div>

                {/* Profile Trigger */}
                <button
                  onClick={() => setShowProfile(true)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 border border-stone-800 rounded-2xl transition-colors cursor-pointer"
                >
                  <span className="text-lg">{user.avatar}</span>
                  <span className="text-xs font-bold text-stone-200 hidden sm:inline">{user.username}</span>
                </button>
              </div>
            )}
          </header>

          {/* Hero & Game Mode Grid */}
          <div className="w-full max-w-4xl mx-auto px-4 py-6 flex-1 flex flex-col items-center justify-center text-center">
            {/* Center Animated Logo / Badge */}
            <div className="relative mb-4 group cursor-pointer" onClick={() => setShowMatchModal(true)}>
              <div className="absolute -inset-4 bg-gradient-to-r from-orange-600 to-amber-600 rounded-full blur-2xl opacity-40 group-hover:opacity-60 transition duration-500" />
              <div className="relative w-28 h-28 bg-gradient-to-tr from-amber-950 via-stone-900 to-orange-950 border-2 border-orange-500/50 rounded-full flex items-center justify-center shadow-2xl shadow-orange-950/80">
                <span className="text-6xl transform group-hover:rotate-12 group-hover:scale-110 transition-transform duration-300">🥕</span>
              </div>
            </div>

            <h2 className="text-3xl sm:text-4xl font-game font-extrabold text-white tracking-wide max-w-md">
              Dig. Insert. Conquer.
            </h2>
            <p className="text-stone-400 text-xs sm:text-sm max-w-lg mt-2 leading-relaxed">
              Launch carrots into the rotating soil ball in synchronized 1v1 online matches.
              Side contact is safe — but striking the central collision zone triggers <span className="text-rose-400 font-bold uppercase">instant game over!</span>
            </p>

            {/* Giant Primary Battle Button */}
            <button
              onClick={() => setShowMatchModal(true)}
              className="mt-6 w-full max-w-sm py-4 px-8 rounded-3xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 hover:from-orange-400 hover:to-amber-400 text-stone-950 font-game font-extrabold text-xl tracking-wider shadow-2xl shadow-orange-600/40 border border-orange-300/40 flex items-center justify-center gap-3 cursor-pointer active:scale-95 transition-all"
            >
              <Play size={24} className="fill-stone-950" />
              <span>BATTLE NOW</span>
            </button>

            {/* Quick Access Mode Cards */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 mt-8">
              <button
                onClick={() => { setShowMatchModal(true); handleJoinQueue('quick_match'); }}
                className="p-3.5 bg-stone-900/70 hover:bg-stone-850 border border-stone-800 hover:border-orange-500/40 rounded-2xl flex flex-col items-center text-center transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-orange-500/10 text-orange-400 rounded-xl flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <Users size={20} />
                </div>
                <span className="font-game font-bold text-sm text-stone-200">Quick 1v1</span>
                <span className="text-[10px] text-stone-400 mt-0.5">Online queue</span>
              </button>

              <button
                onClick={() => { setShowMatchModal(true); handleJoinQueue('ranked'); }}
                className="p-3.5 bg-stone-900/70 hover:bg-stone-850 border border-stone-800 hover:border-amber-500/40 rounded-2xl flex flex-col items-center text-center transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-amber-500/10 text-amber-400 rounded-xl flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <Zap size={20} />
                </div>
                <span className="font-game font-bold text-sm text-stone-200">Ranked Ladder</span>
                <span className="text-[10px] text-stone-400 mt-0.5">MMR & streaks</span>
              </button>

              <button
                onClick={() => setShowMatchModal(true)}
                className="p-3.5 bg-stone-900/70 hover:bg-stone-850 border border-stone-800 hover:border-purple-500/40 rounded-2xl flex flex-col items-center text-center transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-purple-500/10 text-purple-400 rounded-xl flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <Lock size={20} />
                </div>
                <span className="font-game font-bold text-sm text-stone-200">Private Room</span>
                <span className="text-[10px] text-stone-400 mt-0.5">Challenge friends</span>
              </button>

              <button
                onClick={handleStartPractice}
                className="p-3.5 bg-stone-900/70 hover:bg-stone-850 border border-stone-800 hover:border-emerald-500/40 rounded-2xl flex flex-col items-center text-center transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-emerald-500/10 text-emerald-400 rounded-xl flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <Bot size={20} />
                </div>
                <span className="font-game font-bold text-sm text-stone-200">Practice Bot</span>
                <span className="text-[10px] text-stone-400 mt-0.5">Reflex trainer</span>
              </button>
            </div>
          </div>

          {/* Bottom Navigation & Rules Drawer */}
          <footer className="w-full max-w-4xl mx-auto px-4 py-3 flex items-center justify-between border-t border-stone-800/80 text-xs text-stone-400">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowLeaderboard(true)}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer"
              >
                <Trophy size={15} />
                <span>Leaderboard</span>
              </button>
              <button
                onClick={() => setShowRules(true)}
                className="flex items-center gap-1.5 hover:text-stone-200 transition-colors cursor-pointer"
              >
                <HelpCircle size={15} />
                <span>Game Rules</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowAuth(true)}
                className="hover:text-stone-200 transition-colors cursor-pointer"
              >
                Account
              </button>
              <button
                onClick={() => setShowAdmin(true)}
                className="hover:text-rose-400 transition-colors cursor-pointer"
              >
                Admin
              </button>
            </div>
          </footer>
        </main>
      )}

      {/* MODALS */}
      {showMatchModal && (
        <MatchmakingModal
          inQueue={inQueue}
          queuePosition={queuePosition}
          privateRoomCode={privateRoomCode}
          onJoinQueue={handleJoinQueue}
          onLeaveQueue={handleLeaveQueue}
          onCreatePrivateRoom={handleCreatePrivateRoom}
          onJoinPrivateRoom={handleJoinPrivateRoom}
          onStartPractice={handleStartPractice}
          onClose={() => setShowMatchModal(false)}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal onClose={() => setShowLeaderboard(false)} />
      )}

      {showProfile && user && (
        <ProfileModal
          user={user}
          onUpdateAvatar={av => {
            fetch('/api/auth/profile', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', 'x-user-id': user.id },
              body: JSON.stringify({ avatar: av }),
            })
              .then(res => res.json())
              .then(d => { if (d.user) setUser(d.user); });
          }}
          onLogout={() => {
            localStorage.removeItem('cba_user_id');
            setShowProfile(false);
            createInitialGuest();
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      {showAdmin && (
        <AdminModal onClose={() => setShowAdmin(false)} />
      )}

      {showAuth && (
        <AuthModal
          onSuccess={authedUser => {
            setUser(authedUser);
            localStorage.setItem('cba_user_id', authedUser.id);
            setShowAuth(false);
          }}
          onClose={() => setShowAuth(false)}
        />
      )}

      {/* Rules Explainer Dialog */}
      {showRules && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col text-left">
            <div className="flex justify-between items-center pb-3 border-b border-stone-800 mb-4">
              <h3 className="text-xl font-game font-bold text-white flex items-center gap-2">
                <span>🥕</span> Official Arena Rules
              </h3>
              <button
                onClick={() => setShowRules(false)}
                className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-stone-300 leading-relaxed overflow-y-auto max-h-[60vh] pr-1">
              <div className="p-3 bg-stone-950 rounded-2xl border border-stone-800">
                <span className="font-bold text-amber-400 text-sm block mb-1">1. The Golden Center-Collision Rule</span>
                <p>
                  Every embedded carrot has a defined central collision danger core. If an incoming carrot penetrates the central collision zone of an existing carrot, that player is <strong className="text-rose-400">immediately defeated</strong>!
                </p>
              </div>

              <div className="p-3 bg-stone-950 rounded-2xl border border-stone-800">
                <span className="font-bold text-emerald-400 text-sm block mb-1">2. Safe Side Contact</span>
                <p>
                  Harmless outer edge, side shoulder contact, or leafy green brush does NOT cause a loss. The game's rotation-aware geometric collision engine distinguishes safe side contact from center impacts.
                </p>
              </div>

              <div className="p-3 bg-stone-950 rounded-2xl border border-stone-800">
                <span className="font-bold text-cyan-400 text-sm block mb-1">3. Match Duration & Sudden Death</span>
                <p>
                  Standard match duration is 60 seconds. Highest score wins when time expires. In case of a tie score, a 10-second sudden-death overtime starts where the first valid point wins!
                </p>
              </div>

              <div className="p-3 bg-stone-950 rounded-2xl border border-stone-800">
                <span className="font-bold text-purple-400 text-sm block mb-1">4. Virtual Play Coins</span>
                <p>
                  Play coins are strictly entertainment virtual game tokens. Earn +50 coins for victory, unlock avatars, and climb the competitive ladder!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
