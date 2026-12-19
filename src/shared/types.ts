/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface CarrotGeometry {
  id: string;
  playerId: string;
  playerName: string;
  playerSlot: 'player1' | 'player2';
  soilAngleRad: number; // Angle relative to rotating soil (radians: 0 to 2*PI)
  embedDepth: number; // How deep the tip is embedded in soil
  bodyLength: number; // Length of carrot body
  bodyWidth: number; // Maximum width at shoulder
  leafLength: number; // Length of green leaves
  centerRadius: number; // Radius of central instant-loss zone
  insertedAtTimestamp: number;
  color?: string;
  ribbonColor?: string;
}

export interface LaunchingCarrot {
  id: string;
  playerId: string;
  playerSlot: 'player1' | 'player2';
  launchAngleRad: number; // World angle from which it shoots
  progress: number; // 0 (start) to 1 (soil impact)
  speed: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export type CollisionType = 
  | 'NONE'
  | 'SAFE_SIDE_CONTACT'
  | 'LEAF_ONLY_OVERLAP'
  | 'CENTER_COLLISION';

export interface CollisionEvaluationResult {
  collisionType: CollisionType;
  collidingCarrotId?: string;
  collidingCarrotSlot?: 'player1' | 'player2';
  minDistance: number;
  centerThreshold: number;
  sideThreshold: number;
  soilAngleAtImpact: number;
  details: string;
}

export interface GameConfig {
  soilRadius: number; // e.g. 90
  rotationSpeedRps: number; // revolutions per second, e.g. 0.25 (1 rev per 4 sec)
  rotationDirection: 1 | -1; // 1 = clockwise, -1 = counter-clockwise
  carrotBodyLength: number; // e.g. 48
  carrotBodyWidth: number; // e.g. 14
  carrotLeafLength: number; // e.g. 20
  carrotEmbedDepth: number; // e.g. 12
  centerZoneRadius: number; // Central collision danger radius (e.g. 5.5)
  sideTouchTolerance: number; // Width threshold for safe side grazing (e.g. 13.0)
  matchDurationSeconds: number; // Default 60
  suddenDeathSeconds: number; // Default 10
  launchSpeed: number; // speed of incoming carrot (travel time in ms e.g. 140ms)
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  soilRadius: 90,
  rotationSpeedRps: 0.22, // smooth and readable
  rotationDirection: 1,
  carrotBodyLength: 48,
  carrotBodyWidth: 14,
  carrotLeafLength: 22,
  carrotEmbedDepth: 12,
  centerZoneRadius: 5.5, // 5.5 px radius danger core
  sideTouchTolerance: 13.0, // grazing between 5.5 and 13.0 is safe side contact
  matchDurationSeconds: 60,
  suddenDeathSeconds: 10,
  launchSpeed: 150, // ms travel time
};

export interface MatchPlayer {
  id: string;
  name: string;
  avatar: string;
  score: number;
  connected: boolean;
  ready: boolean;
  slot: 'player1' | 'player2';
  reconnectToken?: string;
}

export type MatchStatus = 
  | 'waiting'
  | 'countdown'
  | 'in_progress'
  | 'sudden_death'
  | 'completed'
  | 'abandoned';

export type MatchMode = 
  | 'quick_match'
  | 'private_room'
  | 'friend_battle'
  | 'practice_bot'
  | 'ranked';

export interface MatchState {
  matchId: string;
  mode: MatchMode;
  roomCode?: string;
  status: MatchStatus;
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
  timeRemainingSeconds: number;
  soilRotationAngle: number; // Current authoritative rotation in radians
  soilRotationVelocity: number; // Radians per millisecond
  lastSyncTimestamp: number;
  player1: MatchPlayer;
  player2: MatchPlayer;
  player1Carrots: CarrotGeometry[]; // Player 1's personal soil carrots
  player2Carrots: CarrotGeometry[]; // Player 2's personal soil carrots
  embeddedCarrots: CarrotGeometry[]; // Combined/all embedded carrots
  winnerSlot: 'player1' | 'player2' | 'draw' | null;
  winReason?: 'center_collision' | 'score_timeout' | 'sudden_death_first_score' | 'opponent_disconnect' | 'draw_timeout';
  collisionEvent?: {
    losingSlot: 'player1' | 'player2';
    triggerCarrotAngle: number;
    hitCarrotId: string;
    details: string;
    timestamp: number;
  };
  inputSequenceByPlayer: {
    player1: number;
    player2: number;
  };
}

export interface UserAccount {
  id: string;
  username: string;
  avatar: string;
  coins: number;
  rankPoints: number;
  tier: string;
  createdAt: string;
  stats: {
    matchesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    centerHitsTriggered: number;
    carrotsEmbedded: number;
    winStreak: number;
    bestWinStreak: number;
  };
}

export interface LeaderboardRecord {
  rank: number;
  userId: string;
  username: string;
  avatar: string;
  rankPoints: number;
  wins: number;
  winRate: number;
  tier: string;
}
