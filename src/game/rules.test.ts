/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateLaunchInput,
  processCarrotLaunch,
  evaluateTimerTick,
  calculateMatchRewards,
} from './rules.ts';
import type { MatchState } from '../shared/types.ts';
import { DEFAULT_GAME_CONFIG } from '../shared/types.ts';

function createInitialMatch(): MatchState {
  return {
    matchId: 'match_test_1',
    mode: 'quick_match',
    status: 'in_progress',
    createdAt: 1000,
    startedAt: 1000,
    timeRemainingSeconds: 60,
    soilRotationAngle: 0,
    soilRotationVelocity: 0.001,
    lastSyncTimestamp: 1000,
    player1: {
      id: 'p1',
      name: 'Alice',
      avatar: '🥕',
      score: 0,
      connected: true,
      ready: true,
      slot: 'player1',
    },
    player2: {
      id: 'p2',
      name: 'Bob',
      avatar: '🐰',
      score: 0,
      connected: true,
      ready: true,
      slot: 'player2',
    },
    player1Carrots: [],
    player2Carrots: [],
    embeddedCarrots: [],
    winnerSlot: null,
    inputSequenceByPlayer: {
      player1: 0,
      player2: 0,
    },
  };
}

test('1. Validates input sequence numbers and rejects out-of-order replay', () => {
  const match = createInitialMatch();
  // Valid initial sequence
  const res1 = validateLaunchInput(match, 'p1', 1, 1100);
  assert.equal(res1.valid, true);

  // Out of order (sequence 1 when sequence 1 was already accepted)
  match.inputSequenceByPlayer.player1 = 1;
  const res2 = validateLaunchInput(match, 'p1', 1, 1150);
  assert.equal(res2.valid, false);
  assert.equal(res2.errorCode, 'OUT_OF_ORDER');
});

test('2. Successful safe insertion increments player score and updates state', () => {
  let match = createInitialMatch();
  // Player 1 launches at angle 0
  const result = processCarrotLaunch(match, 'p1', 1, 0, 1100, DEFAULT_GAME_CONFIG);
  assert.equal(result.success, true);
  assert.equal(result.updatedMatch.player1.score, 1);
  assert.equal(result.updatedMatch.player1Carrots.length, 1);
  assert.equal(result.updatedMatch.status, 'in_progress');
});

test('3. Direct center hit on personal soil triggers immediate GAME OVER and opponent wins', () => {
  let match = createInitialMatch();
  // Player 1 launches safely at angle 0 into their personal soil
  const r1 = processCarrotLaunch(match, 'p1', 1, 0, 1100, DEFAULT_GAME_CONFIG);
  match = r1.updatedMatch;

  // Player 1 launches at the exact same soil angle into their personal soil -> crashes into previous carrot!
  const r2 = processCarrotLaunch(match, 'p1', 2, 0, 1100, DEFAULT_GAME_CONFIG);
  assert.equal(r2.success, false);
  assert.equal(r2.collision.collisionType, 'CENTER_COLLISION');
  assert.equal(r2.updatedMatch.status, 'completed');
  assert.equal(r2.updatedMatch.winnerSlot, 'player2'); // Opponent of losing Player 1 wins
  assert.equal(r2.updatedMatch.winReason, 'center_collision');
  assert.ok(r2.updatedMatch.collisionEvent);
});

test('4. Timer expiration declares highest score as winner', () => {
  let match = createInitialMatch();
  match.player1.score = 5;
  match.player2.score = 3;

  // 61 seconds later
  const finishedMatch = evaluateTimerTick(match, 1000 + 61000, DEFAULT_GAME_CONFIG);
  assert.equal(finishedMatch.status, 'completed');
  assert.equal(finishedMatch.winnerSlot, 'player1');
  assert.equal(finishedMatch.winReason, 'score_timeout');
});

test('5. Equal score at timer expiration initiates Sudden Death', () => {
  let match = createInitialMatch();
  match.player1.score = 4;
  match.player2.score = 4;

  const overtimeMatch = evaluateTimerTick(match, 1000 + 61000, DEFAULT_GAME_CONFIG);
  assert.equal(overtimeMatch.status, 'sudden_death');
  assert.equal(overtimeMatch.timeRemainingSeconds, DEFAULT_GAME_CONFIG.suddenDeathSeconds);
});

test('6. In Sudden Death, the first valid point wins immediately', () => {
  let match = createInitialMatch();
  match.status = 'sudden_death';
  match.startedAt = 2000;
  match.player1.score = 4;
  match.player2.score = 4;

  // Player 2 scores safely
  const result = processCarrotLaunch(match, 'p2', 1, Math.PI, 2100, DEFAULT_GAME_CONFIG);
  assert.equal(result.success, true);
  assert.equal(result.updatedMatch.status, 'completed');
  assert.equal(result.updatedMatch.winnerSlot, 'player2');
  assert.equal(result.updatedMatch.winReason, 'sudden_death_first_score');
});

test('7. Rewards calculation awards coins, rank points, and win statistics correctly', () => {
  let match = createInitialMatch();
  match.status = 'completed';
  match.winnerSlot = 'player1';

  const p1Reward = calculateMatchRewards(match, 'player1');
  assert.equal(p1Reward.isWin, true);
  assert.equal(p1Reward.coins, 50);
  assert.equal(p1Reward.rankPoints, 25);

  const p2Reward = calculateMatchRewards(match, 'player2');
  assert.equal(p2Reward.isWin, false);
  assert.equal(p2Reward.coins, 10);
  assert.equal(p2Reward.rankPoints, -15);
});
