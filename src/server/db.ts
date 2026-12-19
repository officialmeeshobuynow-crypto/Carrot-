/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { LeaderboardRecord, UserAccount } from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'carrot_arena_store.json');

export interface DbUser {
  id: string;
  username: string;
  email?: string;
  passwordHash: string;
  role: 'player' | 'admin';
  createdAt: string;
}

export interface DbProfile {
  userId: string;
  displayName: string;
  avatar: string;
  rankTier: string;
  level: number;
  createdAt: string;
}

export interface DbStats {
  userId: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  centerHitsCaused: number;
  carrotsEmbedded: number;
  winStreak: number;
  bestWinStreak: number;
  updatedAt: string;
}

export interface DbWallet {
  userId: string;
  coinBalance: number;
  updatedAt: string;
}

export interface DbTransaction {
  id: string;
  userId: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  matchId?: string;
  createdAt: string;
}

export interface DbMatchRecord {
  id: string;
  mode: string;
  roomCode?: string;
  status: string;
  startedAt?: string;
  endedAt?: string;
  durationSeconds: number;
  winnerUserId?: string;
  winReason?: string;
  finalScoreP1: number;
  finalScoreP2: number;
  createdAt: string;
}

export interface DbMatchPlayer {
  id: string;
  matchId: string;
  userId: string;
  playerSlot: 'player1' | 'player2';
  finalScore: number;
  connectedAt: string;
  reconnectToken?: string;
}

export interface DbCollisionEvent {
  id: string;
  matchId: string;
  userId: string;
  playerSlot: 'player1' | 'player2';
  collisionType: string;
  hitCarrotId?: string;
  minDistance?: number;
  details?: string;
  createdAt: string;
}

export interface DbLeaderboardEntry {
  id: string;
  userId: string;
  period: 'daily' | 'weekly' | 'monthly' | 'all_time';
  rankPoints: number;
  tier: string;
  wins: number;
  winRate: number;
  updatedAt: string;
}

export interface DbAdminLog {
  id: string;
  adminUserId: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

export interface DbSchemaData {
  users: DbUser[];
  profiles: DbProfile[];
  stats: DbStats[];
  wallets: DbWallet[];
  transactions: DbTransaction[];
  matches: DbMatchRecord[];
  matchPlayers: DbMatchPlayer[];
  collisionEvents: DbCollisionEvent[];
  leaderboardEntries: DbLeaderboardEntry[];
  adminLogs: DbAdminLog[];
}

class DatabaseManager {
  private data: DbSchemaData;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.data = {
      users: [],
      profiles: [],
      stats: [],
      wallets: [],
      transactions: [],
      matches: [],
      matchPlayers: [],
      collisionEvents: [],
      leaderboardEntries: [],
      adminLogs: [],
    };
    this.init();
  }

  private init() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
      } else {
        this.seedInitialData();
        this.persistSync();
      }
    } catch (err) {
      console.error('Error loading database file, initializing defaults:', err);
      this.seedInitialData();
    }
  }

  private persistSync() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to sync database to disk:', err);
    }
  }

  private schedulePersist() {
    if (this.saveTimeout) return;
    this.saveTimeout = setTimeout(() => {
      this.saveTimeout = null;
      this.persistSync();
    }, 200);
  }

  private hashPassword(password: string): string {
    return crypto.createHash('sha256').update(password + 'CARROT_SALT_2026').digest('hex');
  }

  private seedInitialData() {
    const adminId = 'user_admin_root';
    const adminPass = this.hashPassword('AdminCarrot99!');
    this.data.users.push({
      id: adminId,
      username: 'ArenaAdmin',
      email: 'admin@carrotbattle.io',
      passwordHash: adminPass,
      role: 'admin',
      createdAt: new Date().toISOString(),
    });
    this.data.profiles.push({
      userId: adminId,
      displayName: 'Arena Master (Admin)',
      avatar: '👑',
      rankTier: 'Grand Harvest Master',
      level: 99,
      createdAt: new Date().toISOString(),
    });
    this.data.stats.push({
      userId: adminId,
      matchesPlayed: 142,
      wins: 130,
      losses: 10,
      draws: 2,
      centerHitsCaused: 10,
      carrotsEmbedded: 1250,
      winStreak: 15,
      bestWinStreak: 24,
      updatedAt: new Date().toISOString(),
    });
    this.data.wallets.push({
      userId: adminId,
      coinBalance: 99999,
      updatedAt: new Date().toISOString(),
    });
    this.data.leaderboardEntries.push({
      id: 'lead_admin',
      userId: adminId,
      period: 'all_time',
      rankPoints: 2450,
      tier: 'Grand Harvest Master',
      wins: 130,
      winRate: 0.915,
      updatedAt: new Date().toISOString(),
    });

    // Seed realistic leaderboard competitors
    const mockCompetitors = [
      { name: 'BunnyBouncer', avatar: '🐰', points: 2180, wins: 95, losses: 18, draws: 2, tier: 'Diamond Root' },
      { name: 'CarrotNinja', avatar: '🥕', points: 1940, wins: 78, losses: 24, draws: 3, tier: 'Golden Tuber' },
      { name: 'FarmFox', avatar: '🦊', points: 1720, wins: 64, losses: 31, draws: 1, tier: 'Golden Tuber' },
      { name: 'RootRadish', avatar: '🌱', points: 1550, wins: 52, losses: 29, draws: 4, tier: 'Silver Sprout' },
      { name: 'DiggyMole', avatar: '🦔', points: 1380, wins: 41, losses: 35, draws: 2, tier: 'Silver Sprout' },
    ];

    for (let i = 0; i < mockCompetitors.length; i++) {
      const comp = mockCompetitors[i];
      const compId = `user_bot_${i + 1}`;
      this.data.users.push({
        id: compId,
        username: comp.name,
        passwordHash: this.hashPassword('botPass123!'),
        role: 'player',
        createdAt: new Date().toISOString(),
      });
      this.data.profiles.push({
        userId: compId,
        displayName: comp.name,
        avatar: comp.avatar,
        rankTier: comp.tier,
        level: Math.floor(comp.points / 100),
        createdAt: new Date().toISOString(),
      });
      this.data.stats.push({
        userId: compId,
        matchesPlayed: comp.wins + comp.losses + comp.draws,
        wins: comp.wins,
        losses: comp.losses,
        draws: comp.draws,
        centerHitsCaused: comp.losses,
        carrotsEmbedded: comp.wins * 8 + comp.losses * 4,
        winStreak: Math.floor(Math.random() * 5),
        bestWinStreak: Math.floor(Math.random() * 8) + 4,
        updatedAt: new Date().toISOString(),
      });
      this.data.wallets.push({
        userId: compId,
        coinBalance: 500 + i * 200,
        updatedAt: new Date().toISOString(),
      });
      this.data.leaderboardEntries.push({
        id: `lead_${compId}`,
        userId: compId,
        period: 'all_time',
        rankPoints: comp.points,
        tier: comp.tier,
        wins: comp.wins,
        winRate: Number((comp.wins / (comp.wins + comp.losses + comp.draws)).toFixed(3)),
        updatedAt: new Date().toISOString(),
      });
    }

    this.data.adminLogs.push({
      id: 'log_seed',
      adminUserId: adminId,
      action: 'SYSTEM_BOOTSTRAP',
      targetType: 'SYSTEM',
      details: 'Initial database bootstrap with seeded ladder and admin root account.',
      createdAt: new Date().toISOString(),
    });
  }

  // User & Auth operations
  public registerUser(username: string, password: string, avatar: string = '🥕'): UserAccount {
    const trimmed = username.trim();
    const existing = this.data.users.find(u => u.username.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      throw new Error('Username is already taken');
    }

    const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const passHash = this.hashPassword(password);
    const nowIso = new Date().toISOString();

    const user: DbUser = {
      id: userId,
      username: trimmed,
      passwordHash: passHash,
      role: 'player',
      createdAt: nowIso,
    };
    this.data.users.push(user);

    const profile: DbProfile = {
      userId,
      displayName: trimmed,
      avatar,
      rankTier: 'Seedling I',
      level: 1,
      createdAt: nowIso,
    };
    this.data.profiles.push(profile);

    const stats: DbStats = {
      userId,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      centerHitsCaused: 0,
      carrotsEmbedded: 0,
      winStreak: 0,
      bestWinStreak: 0,
      updatedAt: nowIso,
    };
    this.data.stats.push(stats);

    const wallet: DbWallet = {
      userId,
      coinBalance: 150, // Welcome bonus
      updatedAt: nowIso,
    };
    this.data.wallets.push(wallet);

    this.data.transactions.push({
      id: `tx_${Date.now()}`,
      userId,
      amount: 150,
      balanceAfter: 150,
      reason: 'Welcome SignUp Bonus',
      createdAt: nowIso,
    });

    this.data.leaderboardEntries.push({
      id: `lead_${userId}`,
      userId,
      period: 'all_time',
      rankPoints: 1000,
      tier: 'Seedling I',
      wins: 0,
      winRate: 0,
      updatedAt: nowIso,
    });

    this.schedulePersist();
    return this.getUserAccount(userId)!;
  }

  public loginUser(username: string, password: string): UserAccount {
    const trimmed = username.trim();
    const user = this.data.users.find(u => u.username.toLowerCase() === trimmed.toLowerCase());
    if (!user) {
      throw new Error('Invalid username or password');
    }

    const hash = this.hashPassword(password);
    if (user.passwordHash !== hash) {
      throw new Error('Invalid username or password');
    }

    return this.getUserAccount(user.id)!;
  }

  public createGuestUser(customName?: string): UserAccount {
    const guestNum = Math.floor(1000 + Math.random() * 9000);
    const username = customName?.trim() ? customName.trim() : `Farmer_${guestNum}`;
    const password = `guest_${Math.random().toString(36)}`;
    const avatars = ['🥕', '🐰', '🧑‍🌾', '🐹', '🦊', '🌾'];
    const avatar = avatars[Math.floor(Math.random() * avatars.length)];
    return this.registerUser(username, password, avatar);
  }

  public getUserAccount(userId: string): UserAccount | null {
    const user = this.data.users.find(u => u.id === userId);
    if (!user) return null;
    const profile = this.data.profiles.find(p => p.userId === userId);
    const stats = this.data.stats.find(s => s.userId === userId);
    const wallet = this.data.wallets.find(w => w.userId === userId);
    const leaderboard = this.data.leaderboardEntries.find(l => l.userId === userId && l.period === 'all_time');

    return {
      id: user.id,
      username: user.username,
      avatar: profile?.avatar || '🥕',
      coins: wallet?.coinBalance || 0,
      rankPoints: leaderboard?.rankPoints || 1000,
      tier: profile?.rankTier || 'Seedling I',
      createdAt: user.createdAt,
      stats: {
        matchesPlayed: stats?.matchesPlayed || 0,
        wins: stats?.wins || 0,
        losses: stats?.losses || 0,
        draws: stats?.draws || 0,
        centerHitsTriggered: stats?.centerHitsCaused || 0,
        carrotsEmbedded: stats?.carrotsEmbedded || 0,
        winStreak: stats?.winStreak || 0,
        bestWinStreak: stats?.bestWinStreak || 0,
      },
    };
  }

  public updateProfile(userId: string, displayName?: string, avatar?: string): UserAccount {
    const profile = this.data.profiles.find(p => p.userId === userId);
    if (profile) {
      if (displayName) profile.displayName = displayName;
      if (avatar) profile.avatar = avatar;
    }
    this.schedulePersist();
    return this.getUserAccount(userId)!;
  }

  // Wallet and Rewards transactions (atomic)
  public addCoins(userId: string, amount: number, reason: string, matchId?: string): number {
    let wallet = this.data.wallets.find(w => w.userId === userId);
    if (!wallet) {
      wallet = { userId, coinBalance: 100, updatedAt: new Date().toISOString() };
      this.data.wallets.push(wallet);
    }

    if (amount < 0 && wallet.coinBalance + amount < 0) {
      throw new Error('Insufficient virtual coin balance');
    }

    wallet.coinBalance += amount;
    wallet.updatedAt = new Date().toISOString();

    this.data.transactions.push({
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId,
      amount,
      balanceAfter: wallet.coinBalance,
      reason,
      matchId,
      createdAt: new Date().toISOString(),
    });

    this.schedulePersist();
    return wallet.coinBalance;
  }

  // Matches and Collision Event Records
  public recordCompletedMatch(
    matchRecord: DbMatchRecord,
    players: { userId: string; slot: 'player1' | 'player2'; score: number; carrotsEmbedded: number }[],
    collision?: { userId: string; slot: 'player1' | 'player2'; hitCarrotId?: string; details?: string; minDistance?: number }
  ) {
    this.data.matches.push(matchRecord);

    for (const p of players) {
      this.data.matchPlayers.push({
        id: `mp_${matchRecord.id}_${p.userId}`,
        matchId: matchRecord.id,
        userId: p.userId,
        playerSlot: p.slot,
        finalScore: p.score,
        connectedAt: matchRecord.startedAt || new Date().toISOString(),
      });

      // Update player statistics
      let stat = this.data.stats.find(s => s.userId === p.userId);
      if (!stat) {
        stat = {
          userId: p.userId,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          centerHitsCaused: 0,
          carrotsEmbedded: 0,
          winStreak: 0,
          bestWinStreak: 0,
          updatedAt: new Date().toISOString(),
        };
        this.data.stats.push(stat);
      }

      stat.matchesPlayed += 1;
      stat.carrotsEmbedded += p.carrotsEmbedded;

      const isWinner = matchRecord.winnerUserId === p.userId;
      const isDraw = matchRecord.winnerUserId === 'draw';

      if (isWinner) {
        stat.wins += 1;
        stat.winStreak += 1;
        if (stat.winStreak > stat.bestWinStreak) {
          stat.bestWinStreak = stat.winStreak;
        }
      } else if (isDraw) {
        stat.draws += 1;
      } else {
        stat.losses += 1;
        stat.winStreak = 0;
      }

      // Update leaderboard
      let lead = this.data.leaderboardEntries.find(l => l.userId === p.userId && l.period === 'all_time');
      if (!lead) {
        lead = {
          id: `lead_${p.userId}`,
          userId: p.userId,
          period: 'all_time',
          rankPoints: 1000,
          tier: 'Seedling I',
          wins: 0,
          winRate: 0,
          updatedAt: new Date().toISOString(),
        };
        this.data.leaderboardEntries.push(lead);
      }

      if (isWinner) {
        lead.rankPoints += 25;
        lead.wins += 1;
      } else if (isDraw) {
        lead.rankPoints += 5;
      } else {
        lead.rankPoints = Math.max(100, lead.rankPoints - 15);
      }

      lead.winRate = stat.matchesPlayed > 0 ? Number((stat.wins / stat.matchesPlayed).toFixed(3)) : 0;
      lead.tier = this.calculateTier(lead.rankPoints);
      lead.updatedAt = new Date().toISOString();
    }

    if (collision) {
      this.data.collisionEvents.push({
        id: `col_${Date.now()}`,
        matchId: matchRecord.id,
        userId: collision.userId,
        playerSlot: collision.slot,
        collisionType: 'CENTER_COLLISION',
        hitCarrotId: collision.hitCarrotId,
        minDistance: collision.minDistance,
        details: collision.details,
        createdAt: new Date().toISOString(),
      });

      const loserStat = this.data.stats.find(s => s.userId === collision.userId);
      if (loserStat) {
        loserStat.centerHitsCaused += 1;
      }
    }

    this.schedulePersist();
  }

  private calculateTier(points: number): string {
    if (points >= 2200) return 'Grand Harvest Master';
    if (points >= 1800) return 'Diamond Root';
    if (points >= 1500) return 'Golden Tuber';
    if (points >= 1200) return 'Silver Sprout';
    return 'Seedling I';
  }

  public getLeaderboard(period: 'daily' | 'weekly' | 'monthly' | 'all_time' = 'all_time', limit: number = 20): LeaderboardRecord[] {
    const list = this.data.leaderboardEntries
      .filter(l => l.period === period || period === 'all_time')
      .sort((a, b) => b.rankPoints - a.rankPoints)
      .slice(0, limit);

    return list.map((entry, index) => {
      const user = this.data.users.find(u => u.id === entry.userId);
      const profile = this.data.profiles.find(p => p.userId === entry.userId);
      return {
        rank: index + 1,
        userId: entry.userId,
        username: user?.username || 'Unknown',
        avatar: profile?.avatar || '🥕',
        rankPoints: entry.rankPoints,
        wins: entry.wins,
        winRate: entry.winRate,
        tier: entry.tier,
      };
    });
  }

  public getMatchHistory(userId: string, limit: number = 10) {
    const playerMatches = this.data.matchPlayers
      .filter(mp => mp.userId === userId)
      .map(mp => mp.matchId);

    const matchRecords = this.data.matches
      .filter(m => playerMatches.includes(m.id))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);

    return matchRecords.map(m => {
      const p1 = this.data.matchPlayers.find(mp => mp.matchId === m.id && mp.playerSlot === 'player1');
      const p2 = this.data.matchPlayers.find(mp => mp.matchId === m.id && mp.playerSlot === 'player2');
      const u1 = this.data.users.find(u => u.id === p1?.userId);
      const u2 = this.data.users.find(u => u.id === p2?.userId);
      return {
        ...m,
        player1Name: u1?.username || 'Player 1',
        player2Name: u2?.username || 'Player 2',
      };
    });
  }

  // Admin capabilities
  public getAdminStats() {
    return {
      totalUsers: this.data.users.length,
      totalMatches: this.data.matches.length,
      totalCollisions: this.data.collisionEvents.length,
      recentMatches: this.data.matches.slice(-10).reverse(),
      recentCollisions: this.data.collisionEvents.slice(-10).reverse(),
      auditLogs: this.data.adminLogs.slice(-20).reverse(),
      usersList: this.data.users.map(u => {
        const stats = this.data.stats.find(s => s.userId === u.id);
        const wallet = this.data.wallets.find(w => w.userId === u.id);
        return {
          id: u.id,
          username: u.username,
          role: u.role,
          matchesPlayed: stats?.matchesPlayed || 0,
          wins: stats?.wins || 0,
          coins: wallet?.coinBalance || 0,
          createdAt: u.createdAt,
        };
      }),
    };
  }

  public logAdminAction(adminUserId: string, action: string, targetType: string, targetId?: string, details?: string) {
    this.data.adminLogs.push({
      id: `log_${Date.now()}`,
      adminUserId,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    });
    this.schedulePersist();
  }
}

export const db = new DatabaseManager();
