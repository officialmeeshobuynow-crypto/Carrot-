/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CarrotGeometry,
  CollisionEvaluationResult,
  GameConfig,
  MatchPlayer,
  MatchState,
  MatchStatus,
} from '../shared/types.ts';
import {
  DEFAULT_GAME_CONFIG,
} from '../shared/types.ts';
import {
  calculateSoilRelativeAngle,
  evaluateLaunchAgainstAll,
} from './collision.ts';

export interface LaunchValidationResult {
  valid: boolean;
  errorCode?: 'NOT_ACTIVE' | 'PLAYER_NOT_FOUND' | 'OUT_OF_ORDER' | 'RATE_LIMITED' | 'MATCH_ENDED';
  errorMessage?: string;
}

/**
 * Validates a player's launch request against match state and anti-cheat constraints.
 */
export function validateLaunchInput(
  match: MatchState,
  playerId: string,
  sequenceNumber: number,
  now: number,
  minIntervalMs: number = 100
): LaunchValidationResult {
  if (match.status !== 'in_progress' && match.status !== 'sudden_death') {
    return {
      valid: false,
      errorCode: 'NOT_ACTIVE',
      errorMessage: `Match is not active (current status: ${match.status})`,
    };
  }

  const isPlayer1 = match.player1.id === playerId;
  const isPlayer2 = match.player2.id === playerId;

  if (!isPlayer1 && !isPlayer2) {
    return {
      valid: false,
      errorCode: 'PLAYER_NOT_FOUND',
      errorMessage: 'Player is not a participant in this match',
    };
  }

  const playerSlot = isPlayer1 ? 'player1' : 'player2';
  const lastSeq = match.inputSequenceByPlayer[playerSlot];

  if (sequenceNumber <= lastSeq) {
    return {
      valid: false,
      errorCode: 'OUT_OF_ORDER',
      errorMessage: `Invalid input sequence: received ${sequenceNumber}, expected > ${lastSeq}`,
    };
  }

  return { valid: true };
}

/**
 * Computes current authoritative soil rotation angle in radians based on match start time,
 * rotation velocity, and elapsed time.
 */
export function calculateAuthoritativeSoilRotation(
  match: MatchState,
  now: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
): number {
  if (match.status === 'completed' || match.status === 'abandoned') {
    return match.soilRotationAngle;
  }

  const lastSync = match.lastSyncTimestamp || match.startedAt || now;
  const elapsedMs = Math.max(0, now - lastSync);
  const rps = config.rotationSpeedRps * config.rotationDirection;
  const radPerMs = (rps * 2 * Math.PI) / 1000;
  const angle = (match.soilRotationAngle + radPerMs * elapsedMs) % (2 * Math.PI);
  return angle < 0 ? angle + 2 * Math.PI : angle;
}

export interface ProcessLaunchResult {
  success: boolean;
  collision: CollisionEvaluationResult;
  updatedMatch: MatchState;
  newCarrot?: CarrotGeometry;
}

/**
 * Processes a carrot launch with server authority:
 * - Computes trajectory and soil impact angle
 * - Evaluates center collision, safe side contact, or leaf overlap
 * - Updates scores and match state
 * - Checks win conditions
 */
export function processCarrotLaunch(
  match: MatchState,
  playerId: string,
  sequenceNumber: number,
  launchWorldAngle: number,
  now: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
): ProcessLaunchResult {
  const isPlayer1 = match.player1.id === playerId;
  const slot: 'player1' | 'player2' = isPlayer1 ? 'player1' : 'player2';
  const opponentSlot: 'player1' | 'player2' = isPlayer1 ? 'player2' : 'player1';

  // Compute rotation at the moment of soil contact
  const currentSoilRotation = calculateAuthoritativeSoilRotation(match, now, config);
  const soilRelativeAngle = calculateSoilRelativeAngle(launchWorldAngle, currentSoilRotation);

  // Evaluate against the player's own personal soil carrots
  const personalCarrots = slot === 'player1'
    ? (match.player1Carrots || [])
    : (match.player2Carrots || []);

  const collision = evaluateLaunchAgainstAll(
    soilRelativeAngle,
    personalCarrots,
    currentSoilRotation,
    config
  );

  const updatedMatch: MatchState = {
    ...match,
    inputSequenceByPlayer: {
      ...match.inputSequenceByPlayer,
      [slot]: sequenceNumber,
    },
    soilRotationAngle: currentSoilRotation,
    lastSyncTimestamp: now,
  };

  // Rule 1: Instant Game Over on Center Collision on personal soil
  if (collision.collisionType === 'CENTER_COLLISION') {
    updatedMatch.status = 'completed';
    updatedMatch.endedAt = now;
    updatedMatch.winnerSlot = opponentSlot;
    updatedMatch.winReason = 'center_collision';
    updatedMatch.collisionEvent = {
      losingSlot: slot,
      triggerCarrotAngle: soilRelativeAngle,
      hitCarrotId: collision.collidingCarrotId || '',
      details: collision.details,
      timestamp: now,
    };

    return {
      success: false,
      collision,
      updatedMatch,
    };
  }

  // Safe insertion on personal soil
  const newCarrot: CarrotGeometry = {
    id: `carrot_${slot}_${sequenceNumber}_${now}`,
    playerId,
    playerName: slot === 'player1' ? match.player1.name : match.player2.name,
    playerSlot: slot,
    soilAngleRad: soilRelativeAngle,
    embedDepth: config.carrotEmbedDepth,
    bodyLength: config.carrotBodyLength,
    bodyWidth: config.carrotBodyWidth,
    leafLength: config.carrotLeafLength,
    centerRadius: config.centerZoneRadius,
    insertedAtTimestamp: now,
    color: slot === 'player1' ? '#f97316' : '#ea580c',
    ribbonColor: slot === 'player1' ? '#38bdf8' : '#a855f7',
  };

  if (slot === 'player1') {
    updatedMatch.player1Carrots = [...(updatedMatch.player1Carrots || []), newCarrot];
  } else {
    updatedMatch.player2Carrots = [...(updatedMatch.player2Carrots || []), newCarrot];
  }
  updatedMatch.embeddedCarrots = [...(updatedMatch.embeddedCarrots || []), newCarrot];

  // Increment score for the inserting player
  if (slot === 'player1') {
    updatedMatch.player1 = {
      ...updatedMatch.player1,
      score: updatedMatch.player1.score + 1,
    };
  } else {
    updatedMatch.player2 = {
      ...updatedMatch.player2,
      score: updatedMatch.player2.score + 1,
    };
  }

  // Rule 4: In Sudden Death, the first player to score a valid point wins immediately!
  if (match.status === 'sudden_death') {
    updatedMatch.status = 'completed';
    updatedMatch.endedAt = now;
    updatedMatch.winnerSlot = slot;
    updatedMatch.winReason = 'sudden_death_first_score';
  }

  return {
    success: true,
    collision,
    updatedMatch,
    newCarrot,
  };
}

/**
 * Evaluates match timer expiration and decides win condition, sudden death, or draw.
 */
export function evaluateTimerTick(
  match: MatchState,
  now: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
): MatchState {
  if (match.status !== 'in_progress' && match.status !== 'sudden_death') {
    return match;
  }

  const elapsedSeconds = Math.floor((now - (match.startedAt || now)) / 1000);
  const totalAllowed = match.status === 'sudden_death'
    ? config.suddenDeathSeconds
    : config.matchDurationSeconds;

  const remaining = Math.max(0, totalAllowed - elapsedSeconds);

  if (remaining > 0) {
    return {
      ...match,
      timeRemainingSeconds: remaining,
      soilRotationAngle: calculateAuthoritativeSoilRotation(match, now, config),
      lastSyncTimestamp: now,
    };
  }

  // Timer expired!
  const p1Score = match.player1.score;
  const p2Score = match.player2.score;

  // Regular time expiration
  if (match.status === 'in_progress') {
    if (p1Score > p2Score) {
      return {
        ...match,
        status: 'completed',
        endedAt: now,
        timeRemainingSeconds: 0,
        winnerSlot: 'player1',
        winReason: 'score_timeout',
      };
    } else if (p2Score > p1Score) {
      return {
        ...match,
        status: 'completed',
        endedAt: now,
        timeRemainingSeconds: 0,
        winnerSlot: 'player2',
        winReason: 'score_timeout',
      };
    } else {
      // Tie -> Enter Sudden Death!
      return {
        ...match,
        status: 'sudden_death',
        startedAt: now, // reset timer for sudden death
        timeRemainingSeconds: config.suddenDeathSeconds,
        lastSyncTimestamp: now,
      };
    }
  }

  // Sudden death expiration with still tied scores -> Draw
  return {
    ...match,
    status: 'completed',
    endedAt: now,
    timeRemainingSeconds: 0,
    winnerSlot: p1Score > p2Score ? 'player1' : p2Score > p1Score ? 'player2' : 'draw',
    winReason: 'draw_timeout',
  };
}

/**
 * Calculates coins and rank point rewards for completed match.
 */
export function calculateMatchRewards(
  match: MatchState,
  playerSlot: 'player1' | 'player2'
) {
  const isWinner = match.winnerSlot === playerSlot;
  const isDraw = match.winnerSlot === 'draw';

  if (isWinner) {
    return {
      coins: 50,
      rankPoints: 25,
      isWin: true,
      isDraw: false,
    };
  } else if (isDraw) {
    return {
      coins: 20,
      rankPoints: 5,
      isWin: false,
      isDraw: true,
    };
  } else {
    return {
      coins: 10,
      rankPoints: -15,
      isWin: false,
      isDraw: false,
    };
  }
}
