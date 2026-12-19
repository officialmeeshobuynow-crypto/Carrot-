/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  CarrotGeometry,
  GameConfig,
  MatchMode,
  MatchPlayer,
  MatchState,
  MatchStatus,
} from '../shared/types.ts';
import { DEFAULT_GAME_CONFIG } from '../shared/types.ts';
import {
  calculateAuthoritativeSoilRotation,
  evaluateTimerTick,
  processCarrotLaunch,
  validateLaunchInput,
} from '../game/rules.ts';
import { db } from './db.ts';

interface ConnectedSession {
  socketId: string;
  userId: string;
  username: string;
  avatar: string;
  currentMatchId?: string;
  reconnectToken: string;
}

interface QueuedPlayer {
  socket: Socket;
  userId: string;
  username: string;
  avatar: string;
  joinedAt: number;
  mode: MatchMode;
}

export class GameServerManager {
  private io: SocketIOServer;
  private activeMatches: Map<string, MatchState> = new Map();
  private matchSockets: Map<string, { player1?: Socket; player2?: Socket }> = new Map();
  private matchTimers: Map<string, NodeJS.Timeout> = new Map();
  private matchmakingQueue: QueuedPlayer[] = [];
  private privateRooms: Map<string, { host: QueuedPlayer; matchId: string; createdAt: number }> = new Map();
  private sessions: Map<string, ConnectedSession> = new Map();
  private disconnectTimeouts: Map<string, NodeJS.Timeout> = new Map();
  public currentConfig: GameConfig = { ...DEFAULT_GAME_CONFIG };

  constructor(io: SocketIOServer) {
    this.io = io;
    this.setupSocketEvents();
  }

  private setupSocketEvents() {
    this.io.on('connection', (socket: Socket) => {
      let currentUserId = '';

      socket.on('session:init', (payload: { userId: string; username: string; avatar: string; reconnectToken?: string }) => {
        currentUserId = payload.userId;
        const reconnectToken = payload.reconnectToken || `rec_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        this.sessions.set(payload.userId, {
          socketId: socket.id,
          userId: payload.userId,
          username: payload.username,
          avatar: payload.avatar,
          reconnectToken,
        });

        socket.emit('session:ready', { reconnectToken });

        // Check if user has an active match to reconnect to
        for (const [matchId, match] of this.activeMatches.entries()) {
          if (
            (match.player1.id === payload.userId || match.player2.id === payload.userId) &&
            match.status !== 'completed' &&
            match.status !== 'abandoned'
          ) {
            this.handlePlayerReconnect(socket, match, payload.userId);
            break;
          }
        }
      });

      // Quick Match queue
      socket.on('queue:join', (payload: { userId: string; username: string; avatar: string; mode?: MatchMode }) => {
        const mode = payload.mode || 'quick_match';
        // Remove if already in queue
        this.matchmakingQueue = this.matchmakingQueue.filter(q => q.userId !== payload.userId);
        this.matchmakingQueue.push({
          socket,
          userId: payload.userId,
          username: payload.username,
          avatar: payload.avatar,
          joinedAt: Date.now(),
          mode,
        });

        socket.emit('queue:status', { inQueue: true, position: this.matchmakingQueue.length });
        this.tryMatchmake();
      });

      socket.on('queue:leave', (payload: { userId: string }) => {
        this.matchmakingQueue = this.matchmakingQueue.filter(q => q.userId !== payload.userId);
        socket.emit('queue:status', { inQueue: false });
      });

      // Private Room
      socket.on('room:create', (payload: { userId: string; username: string; avatar: string }) => {
        const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        const matchId = `match_priv_${roomCode}_${Date.now()}`;
        this.privateRooms.set(roomCode, {
          host: {
            socket,
            userId: payload.userId,
            username: payload.username,
            avatar: payload.avatar,
            joinedAt: Date.now(),
            mode: 'private_room',
          },
          matchId,
          createdAt: Date.now(),
        });

        socket.emit('room:created', { roomCode, matchId });
      });

      socket.on('room:join', (payload: { roomCode: string; userId: string; username: string; avatar: string }) => {
        const room = this.privateRooms.get(payload.roomCode.toUpperCase().trim());
        if (!room) {
          socket.emit('room:error', { message: 'Room code not found or expired' });
          return;
        }

        if (room.host.userId === payload.userId) {
          socket.emit('room:error', { message: 'You are already the host of this room' });
          return;
        }

        // Create match between host and joining player
        this.privateRooms.delete(payload.roomCode.toUpperCase().trim());
        const opponent: QueuedPlayer = {
          socket,
          userId: payload.userId,
          username: payload.username,
          avatar: payload.avatar,
          joinedAt: Date.now(),
          mode: 'private_room',
        };

        this.startMatch(room.host, opponent, 'private_room', payload.roomCode.toUpperCase().trim());
      });

      // Practice Mode (Solo vs intelligent Bot)
      socket.on('practice:start', (payload: { userId: string; username: string; avatar: string }) => {
        const botPlayer: QueuedPlayer = {
          socket: null as any,
          userId: 'bot_truffle',
          username: 'TruffleBot [AI]',
          avatar: '🤖',
          joinedAt: Date.now(),
          mode: 'practice_bot',
        };

        const humanPlayer: QueuedPlayer = {
          socket,
          userId: payload.userId,
          username: payload.username,
          avatar: payload.avatar,
          joinedAt: Date.now(),
          mode: 'practice_bot',
        };

        this.startMatch(humanPlayer, botPlayer, 'practice_bot');
      });

      // Player Ready in Room
      socket.on('match:ready', (payload: { matchId: string; userId: string }) => {
        const match = this.activeMatches.get(payload.matchId);
        if (!match) return;

        if (match.player1.id === payload.userId) match.player1.ready = true;
        if (match.player2.id === payload.userId) match.player2.ready = true;

        this.broadcastToMatch(match.matchId, 'match:state_sync', match);

        if (match.player1.ready && match.player2.ready && match.status === 'waiting') {
          this.beginMatchCountdown(match);
        }
      });

      // Player taps to launch carrot
      socket.on('carrot:launch', (payload: {
        matchId: string;
        userId: string;
        sequenceNumber: number;
        launchAngleRad?: number;
      }) => {
        const match = this.activeMatches.get(payload.matchId);
        if (!match) return;

        const now = Date.now();
        const validation = validateLaunchInput(match, payload.userId, payload.sequenceNumber, now);
        if (!validation.valid) {
          socket.emit('carrot:launch_rejected', {
            sequenceNumber: payload.sequenceNumber,
            reason: validation.errorMessage,
          });
          return;
        }

        const isPlayer1 = match.player1.id === payload.userId;
        // Player 1 launches from bottom (Math.PI / 2); Player 2 launches from top (3 * Math.PI / 2)
        const launchWorldAngle = payload.launchAngleRad ?? (isPlayer1 ? Math.PI / 2 : (3 * Math.PI) / 2);

        const result = processCarrotLaunch(
          match,
          payload.userId,
          payload.sequenceNumber,
          launchWorldAngle,
          now,
          this.currentConfig
        );

        this.activeMatches.set(match.matchId, result.updatedMatch);

        // Broadcast the launch outcome
        if (result.success && result.newCarrot) {
          this.broadcastToMatch(match.matchId, 'carrot:inserted', {
            carrot: result.newCarrot,
            playerSlot: result.newCarrot.playerSlot,
            scoreP1: result.updatedMatch.player1.score,
            scoreP2: result.updatedMatch.player2.score,
            collisionType: result.collision.collisionType,
            details: result.collision.details,
            sequenceNumber: payload.sequenceNumber,
          });

          // Check if sudden death point ended match
          if (result.updatedMatch.status === 'completed') {
            this.handleMatchCompletion(result.updatedMatch);
          }
        } else {
          // Direct center collision game over!
          this.broadcastToMatch(match.matchId, 'match:collision_game_over', {
            losingSlot: result.updatedMatch.collisionEvent?.losingSlot,
            winnerSlot: result.updatedMatch.winnerSlot,
            triggerAngle: result.updatedMatch.collisionEvent?.triggerCarrotAngle,
            hitCarrotId: result.updatedMatch.collisionEvent?.hitCarrotId,
            details: result.collision.details,
            finalScoreP1: result.updatedMatch.player1.score,
            finalScoreP2: result.updatedMatch.player2.score,
          });

          this.handleMatchCompletion(result.updatedMatch);
        }
      });

      // Player forfeits / leaves match
      socket.on('match:leave', (payload: { matchId: string; userId: string }) => {
        const match = this.activeMatches.get(payload.matchId);
        if (!match || match.status === 'completed') return;

        const isPlayer1 = match.player1.id === payload.userId;
        match.status = 'completed';
        match.endedAt = Date.now();
        match.winnerSlot = isPlayer1 ? 'player2' : 'player1';
        match.winReason = 'opponent_disconnect';

        this.broadcastToMatch(match.matchId, 'match:state_sync', match);
        this.handleMatchCompletion(match);
      });

      socket.on('disconnect', () => {
        if (!currentUserId) return;
        this.matchmakingQueue = this.matchmakingQueue.filter(q => q.userId !== currentUserId);

        // Check active matches for this user
        for (const [matchId, match] of this.activeMatches.entries()) {
          if (
            (match.player1.id === currentUserId || match.player2.id === currentUserId) &&
            match.status !== 'completed' &&
            match.status !== 'abandoned'
          ) {
            const slot = match.player1.id === currentUserId ? 'player1' : 'player2';
            match[slot].connected = false;
            this.broadcastToMatch(matchId, 'player:disconnected', { slot, userId: currentUserId });

            // Start 15-second reconnection grace timer
            const timeout = setTimeout(() => {
              if (!match[slot].connected && match.status !== 'completed') {
                match.status = 'completed';
                match.endedAt = Date.now();
                match.winnerSlot = slot === 'player1' ? 'player2' : 'player1';
                match.winReason = 'opponent_disconnect';
                this.broadcastToMatch(matchId, 'match:state_sync', match);
                this.handleMatchCompletion(match);
              }
            }, 15000);

            this.disconnectTimeouts.set(`${matchId}_${currentUserId}`, timeout);
            break;
          }
        }
      });
    });
  }

  private tryMatchmake() {
    if (this.matchmakingQueue.length < 2) return;

    const p1 = this.matchmakingQueue.shift()!;
    const p2 = this.matchmakingQueue.shift()!;

    // Prevent matching with self
    if (p1.userId === p2.userId) {
      this.matchmakingQueue.unshift(p1);
      return;
    }

    this.startMatch(p1, p2, 'quick_match');
  }

  private startMatch(
    p1: QueuedPlayer,
    p2: QueuedPlayer,
    mode: MatchMode,
    roomCode?: string
  ) {
    const matchId = `match_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const player1: MatchPlayer = {
      id: p1.userId,
      name: p1.username,
      avatar: p1.avatar,
      score: 0,
      connected: true,
      ready: mode === 'practice_bot' ? true : false,
      slot: 'player1',
    };

    const player2: MatchPlayer = {
      id: p2.userId,
      name: p2.username,
      avatar: p2.avatar,
      score: 0,
      connected: true,
      ready: true, // Bot or auto-ready
      slot: 'player2',
    };

    const initialMatch: MatchState = {
      matchId,
      mode,
      roomCode,
      status: 'waiting',
      createdAt: Date.now(),
      timeRemainingSeconds: this.currentConfig.matchDurationSeconds,
      soilRotationAngle: 0,
      soilRotationVelocity: (this.currentConfig.rotationSpeedRps * 2 * Math.PI) / 1000,
      lastSyncTimestamp: Date.now(),
      player1,
      player2,
      player1Carrots: [],
      player2Carrots: [],
      embeddedCarrots: [],
      winnerSlot: null,
      inputSequenceByPlayer: {
        player1: 0,
        player2: 0,
      },
    };

    this.activeMatches.set(matchId, initialMatch);
    this.matchSockets.set(matchId, {
      player1: p1.socket,
      player2: p2.socket,
    });

    if (p1.socket) {
      p1.socket.join(matchId);
      p1.socket.emit('match:created', { match: initialMatch, assignedSlot: 'player1' });
    }
    if (p2.socket) {
      p2.socket.join(matchId);
      p2.socket.emit('match:created', { match: initialMatch, assignedSlot: 'player2' });
    }

    // Auto-countdown for practice bot or quick match
    if (mode === 'practice_bot') {
      player1.ready = true;
      this.beginMatchCountdown(initialMatch);
    } else if (mode === 'quick_match') {
      player1.ready = true;
      player2.ready = true;
      this.beginMatchCountdown(initialMatch);
    }
  }

  private beginMatchCountdown(match: MatchState) {
    match.status = 'countdown';
    this.broadcastToMatch(match.matchId, 'match:countdown_start', { count: 3 });

    let count = 3;
    const interval = setInterval(() => {
      count -= 1;
      if (count > 0) {
        this.broadcastToMatch(match.matchId, 'match:countdown_tick', { count });
      } else {
        clearInterval(interval);
        match.status = 'in_progress';
        match.startedAt = Date.now();
        match.lastSyncTimestamp = Date.now();
        this.broadcastToMatch(match.matchId, 'match:started', { match });
        this.startMatchServerTick(match.matchId);

        if (match.mode === 'practice_bot') {
          this.scheduleNextBotAction(match.matchId);
        }
      }
    }, 1000);
  }

  private startMatchServerTick(matchId: string) {
    if (this.matchTimers.has(matchId)) {
      clearInterval(this.matchTimers.get(matchId)!);
    }

    const timer = setInterval(() => {
      const match = this.activeMatches.get(matchId);
      if (!match || match.status === 'completed' || match.status === 'abandoned') {
        clearInterval(timer);
        this.matchTimers.delete(matchId);
        return;
      }

      const now = Date.now();
      const updatedMatch = evaluateTimerTick(match, now, this.currentConfig);
      this.activeMatches.set(matchId, updatedMatch);

      // Broadcast periodic state sync (every second)
      this.broadcastToMatch(matchId, 'match:tick_sync', {
        timeRemainingSeconds: updatedMatch.timeRemainingSeconds,
        status: updatedMatch.status,
        soilRotationAngle: updatedMatch.soilRotationAngle,
      });

      if (updatedMatch.status === 'completed') {
        clearInterval(timer);
        this.matchTimers.delete(matchId);
        this.handleMatchCompletion(updatedMatch);
      }
    }, 1000);

    this.matchTimers.set(matchId, timer);
  }

  private scheduleNextBotAction(matchId: string) {
    const match = this.activeMatches.get(matchId);
    if (!match || match.status !== 'in_progress') return;

    // Bot calculates a reasonably safe launch window
    const delay = Math.floor(1300 + Math.random() * 1200);
    setTimeout(() => {
      const currentMatch = this.activeMatches.get(matchId);
      if (!currentMatch || currentMatch.status !== 'in_progress') return;

      const botSeq = currentMatch.inputSequenceByPlayer.player2 + 1;
      const now = Date.now();
      const launchAngle = (3 * Math.PI) / 2; // Top launch

      const result = processCarrotLaunch(
        currentMatch,
        'bot_truffle',
        botSeq,
        launchAngle,
        now,
        this.currentConfig
      );

      this.activeMatches.set(matchId, result.updatedMatch);

      if (result.success && result.newCarrot) {
        this.broadcastToMatch(matchId, 'carrot:inserted', {
          carrot: result.newCarrot,
          playerSlot: result.newCarrot.playerSlot,
          scoreP1: result.updatedMatch.player1.score,
          scoreP2: result.updatedMatch.player2.score,
          collisionType: result.collision.collisionType,
          details: result.collision.details,
          sequenceNumber: botSeq,
        });

        if (result.updatedMatch.status === 'completed') {
          this.handleMatchCompletion(result.updatedMatch);
        } else {
          this.scheduleNextBotAction(matchId);
        }
      } else {
        // Bot center collision
        this.broadcastToMatch(matchId, 'match:collision_game_over', {
          losingSlot: 'player2',
          winnerSlot: 'player1',
          triggerAngle: result.updatedMatch.collisionEvent?.triggerCarrotAngle,
          hitCarrotId: result.updatedMatch.collisionEvent?.hitCarrotId,
          details: result.collision.details,
          finalScoreP1: result.updatedMatch.player1.score,
          finalScoreP2: result.updatedMatch.player2.score,
        });

        this.handleMatchCompletion(result.updatedMatch);
      }
    }, delay);
  }

  private handleMatchCompletion(match: MatchState) {
    const p1Carrots = match.embeddedCarrots.filter(c => c.playerSlot === 'player1').length;
    const p2Carrots = match.embeddedCarrots.filter(c => c.playerSlot === 'player2').length;

    const winnerUserId = match.winnerSlot === 'player1'
      ? match.player1.id
      : match.winnerSlot === 'player2'
      ? match.player2.id
      : 'draw';

    // Persist to database
    db.recordCompletedMatch(
      {
        id: match.matchId,
        mode: match.mode,
        roomCode: match.roomCode,
        status: 'completed',
        startedAt: match.startedAt ? new Date(match.startedAt).toISOString() : new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationSeconds: Math.floor(((match.endedAt || Date.now()) - (match.startedAt || Date.now())) / 1000),
        winnerUserId,
        winReason: match.winReason || 'score_timeout',
        finalScoreP1: match.player1.score,
        finalScoreP2: match.player2.score,
        createdAt: new Date(match.createdAt).toISOString(),
      },
      [
        { userId: match.player1.id, slot: 'player1', score: match.player1.score, carrotsEmbedded: p1Carrots },
        { userId: match.player2.id, slot: 'player2', score: match.player2.score, carrotsEmbedded: p2Carrots },
      ],
      match.collisionEvent ? {
        userId: match.collisionEvent.losingSlot === 'player1' ? match.player1.id : match.player2.id,
        slot: match.collisionEvent.losingSlot,
        hitCarrotId: match.collisionEvent.hitCarrotId,
        details: match.collisionEvent.details,
      } : undefined
    );

    // Virtual rewards (if not practice bot)
    if (match.mode !== 'practice_bot') {
      if (match.winnerSlot === 'player1') {
        db.addCoins(match.player1.id, 50, 'Victory Reward', match.matchId);
        db.addCoins(match.player2.id, 10, 'Participation Reward', match.matchId);
      } else if (match.winnerSlot === 'player2') {
        db.addCoins(match.player2.id, 50, 'Victory Reward', match.matchId);
        db.addCoins(match.player1.id, 10, 'Participation Reward', match.matchId);
      } else {
        db.addCoins(match.player1.id, 20, 'Tie Match Reward', match.matchId);
        db.addCoins(match.player2.id, 20, 'Tie Match Reward', match.matchId);
      }
    }

    this.broadcastToMatch(match.matchId, 'match:completed', {
      matchId: match.matchId,
      winnerSlot: match.winnerSlot,
      winReason: match.winReason,
      finalScoreP1: match.player1.score,
      finalScoreP2: match.player2.score,
      coinsEarned: match.mode !== 'practice_bot' ? 50 : 0,
    });
  }

  private handlePlayerReconnect(socket: Socket, match: MatchState, userId: string) {
    const slot = match.player1.id === userId ? 'player1' : 'player2';
    match[slot].connected = true;

    // Clear grace timer
    const key = `${match.matchId}_${userId}`;
    if (this.disconnectTimeouts.has(key)) {
      clearTimeout(this.disconnectTimeouts.get(key)!);
      this.disconnectTimeouts.delete(key);
    }

    const sockets = this.matchSockets.get(match.matchId);
    if (sockets) {
      sockets[slot] = socket;
    }

    socket.join(match.matchId);
    socket.emit('match:reconnected', { match, assignedSlot: slot });
    this.broadcastToMatch(match.matchId, 'player:reconnected', { slot, userId });
  }

  private broadcastToMatch(matchId: string, event: string, payload: any) {
    this.io.to(matchId).emit(event, payload);
  }
}
