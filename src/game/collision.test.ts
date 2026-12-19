/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCarrotCollision,
  evaluateLaunchAgainstAll,
  getCarrotWorldGeometry,
  normalizeAngle,
  angularDistance,
} from './collision.ts';
import type { CarrotGeometry } from '../shared/types.ts';
import { DEFAULT_GAME_CONFIG } from '../shared/types.ts';

function createMockCarrot(
  id: string,
  soilAngleRad: number,
  slot: 'player1' | 'player2' = 'player1'
): CarrotGeometry {
  return {
    id,
    playerId: `player_${slot}`,
    playerName: `Player ${slot}`,
    playerSlot: slot,
    soilAngleRad,
    embedDepth: DEFAULT_GAME_CONFIG.carrotEmbedDepth,
    bodyLength: DEFAULT_GAME_CONFIG.carrotBodyLength,
    bodyWidth: DEFAULT_GAME_CONFIG.carrotBodyWidth,
    leafLength: DEFAULT_GAME_CONFIG.carrotLeafLength,
    centerRadius: DEFAULT_GAME_CONFIG.centerZoneRadius,
    insertedAtTimestamp: Date.now(),
  };
}

test('1. Exact center collision triggers instant CENTER_COLLISION', () => {
  const existingCarrot = createMockCarrot('c1', Math.PI / 2);
  // Launch at the EXACT same angle
  const incomingAngle = Math.PI / 2;
  const soilRotation = 0;

  const result = evaluateCarrotCollision(
    incomingAngle,
    existingCarrot,
    soilRotation,
    DEFAULT_GAME_CONFIG
  );

  assert.equal(result.collisionType, 'CENTER_COLLISION');
  assert.equal(result.collidingCarrotId, 'c1');
  assert.ok(result.minDistance < result.centerThreshold);
});

test('2. Near-center collision triggers CENTER_COLLISION within danger radius', () => {
  const existingCarrot = createMockCarrot('c1', 1.0);
  // An angle that is only ~2 degrees away (arc distance at center ~ 3.5px < 11px)
  const incomingAngle = 1.0 + 0.03;
  const soilRotation = 0.5;

  const result = evaluateCarrotCollision(
    incomingAngle,
    existingCarrot,
    soilRotation,
    DEFAULT_GAME_CONFIG
  );

  assert.equal(result.collisionType, 'CENTER_COLLISION');
  assert.ok(result.minDistance < result.centerThreshold);
});

test('3. Outer-edge / Side contact is classified as SAFE_SIDE_CONTACT and NOT game over', () => {
  const existingCarrot = createMockCarrot('c1', 1.0);
  // At center radius 101, delta 0.119 rad yields ~12.0px distance (> 11px danger, < 13px side touch)
  const incomingAngle = 1.0 + 0.119;
  const soilRotation = 0.2;

  const result = evaluateCarrotCollision(
    incomingAngle,
    existingCarrot,
    soilRotation,
    DEFAULT_GAME_CONFIG
  );

  assert.equal(result.collisionType, 'SAFE_SIDE_CONTACT');
  assert.notEqual(result.collisionType, 'CENTER_COLLISION');
});

test('4. Leaf-only overlap does NOT cause center collision', () => {
  const existingCarrot = createMockCarrot('c1', 0.5);
  // Far enough that body doesn't touch, but leaves can brush
  const incomingAngle = 0.5 + 0.22;
  const soilRotation = 0;

  const result = evaluateCarrotCollision(
    incomingAngle,
    existingCarrot,
    soilRotation,
    DEFAULT_GAME_CONFIG
  );

  assert.notEqual(result.collisionType, 'CENTER_COLLISION');
  assert.ok(
    result.collisionType === 'LEAF_ONLY_OVERLAP' || result.collisionType === 'NONE'
  );
});

test('5. Perpendicular carrots (90 degrees apart) have NO collision', () => {
  const existingCarrot = createMockCarrot('c1', 0);
  const incomingAngle = Math.PI / 2; // 90 degrees
  const soilRotation = 1.2;

  const result = evaluateCarrotCollision(
    incomingAngle,
    existingCarrot,
    soilRotation,
    DEFAULT_GAME_CONFIG
  );

  assert.equal(result.collisionType, 'NONE');
});

test('6. Rotation-aware collision remains accurate across various soil rotation angles', () => {
  const existingCarrot = createMockCarrot('c1', 0.75);

  const rotationsToTest = [0, Math.PI / 4, Math.PI / 2, Math.PI, 1.8 * Math.PI];

  for (const soilRotation of rotationsToTest) {
    // Exact center hit at each rotation
    const centerHit = evaluateCarrotCollision(
      0.75,
      existingCarrot,
      soilRotation,
      DEFAULT_GAME_CONFIG
    );
    assert.equal(centerHit.collisionType, 'CENTER_COLLISION');

    // Clear position at 180 degrees away
    const oppositeAngle = normalizeAngle(0.75 + Math.PI);
    const clearHit = evaluateCarrotCollision(
      oppositeAngle,
      existingCarrot,
      soilRotation,
      DEFAULT_GAME_CONFIG
    );
    assert.equal(clearHit.collisionType, 'NONE');
  }
});

test('7. evaluateLaunchAgainstAll identifies worst collision among multiple carrots', () => {
  const carrots: CarrotGeometry[] = [
    createMockCarrot('c1', 0.1),
    createMockCarrot('c2', 1.5),
    createMockCarrot('c3', 3.0),
  ];

  // Hit c2 right in the center
  const result = evaluateLaunchAgainstAll(1.5, carrots, 0, DEFAULT_GAME_CONFIG);
  assert.equal(result.collisionType, 'CENTER_COLLISION');
  assert.equal(result.collidingCarrotId, 'c2');

  // Insert safely in between c2 and c3 at 2.2 rad
  const safeResult = evaluateLaunchAgainstAll(2.2, carrots, 0, DEFAULT_GAME_CONFIG);
  assert.equal(safeResult.collisionType, 'NONE');
});

test('8. False-positive prevention: legitimate insertions are never flagged as center collision', () => {
  const existingCarrot = createMockCarrot('c1', 0.0);
  // 30 degrees apart (~0.523 rad) -> plenty of clearance
  const incomingAngle = 0.523;
  const result = evaluateCarrotCollision(incomingAngle, existingCarrot, 0, DEFAULT_GAME_CONFIG);
  assert.equal(result.collisionType, 'NONE');
});
