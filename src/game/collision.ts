/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CarrotGeometry,
  CollisionEvaluationResult,
  CollisionType,
  GameConfig,
  Point2D,
} from '../shared/types.ts';
import {
  DEFAULT_GAME_CONFIG,
} from '../shared/types.ts';

/**
 * Normalizes an angle into the range [0, 2*PI).
 */
export function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let a = angle % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

/**
 * Returns the shortest angular difference in radians between two angles (range [0, PI]).
 */
export function angularDistance(a: number, b: number): number {
  const diff = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return diff > Math.PI ? Math.PI * 2 - diff : diff;
}

/**
 * Calculates Euclidean distance between two 2D points.
 */
export function pointDistance(p1: Point2D, p2: Point2D): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Computes the world-space points of a carrot given its soil-relative angle and current soil rotation.
 * The soil center is at (0, 0).
 * Longitudinal axis points radially outward from (0,0) at angle `worldAngle`.
 * Tip is closest to soil center: at radius (soilRadius - embedDepth).
 * Center point is in the thickest part of the carrot: at (soilRadius - embedDepth + bodyLength * 0.45).
 * Shoulder (where leaf attaches): at (soilRadius - embedDepth + bodyLength).
 * Leaf tip: at (soilRadius - embedDepth + bodyLength + leafLength).
 */
export function getCarrotWorldGeometry(
  soilAngleRad: number,
  soilRotationRad: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
) {
  const worldAngle = normalizeAngle(soilAngleRad + soilRotationRad);
  const cos = Math.cos(worldAngle);
  const sin = Math.sin(worldAngle);

  // Perpendicular unit vector for width
  const perpCos = -sin;
  const perpSin = cos;

  const tipRadius = config.soilRadius - config.carrotEmbedDepth;
  const centerRadius = tipRadius + config.carrotBodyLength * 0.48;
  const shoulderRadius = tipRadius + config.carrotBodyLength;
  const leafTipRadius = shoulderRadius + config.carrotLeafLength;

  const tipPoint: Point2D = { x: tipRadius * cos, y: tipRadius * sin };
  const centerPoint: Point2D = { x: centerRadius * cos, y: centerRadius * sin };
  const shoulderPoint: Point2D = { x: shoulderRadius * cos, y: shoulderRadius * sin };
  const leafTipPoint: Point2D = { x: leafTipRadius * cos, y: leafTipRadius * sin };

  // Half-widths
  const halfBodyWidth = config.carrotBodyWidth / 2;
  const halfTipWidth = 2.0;

  // Outer body boundary points
  const leftTip: Point2D = {
    x: tipPoint.x + perpCos * halfTipWidth,
    y: tipPoint.y + perpSin * halfTipWidth,
  };
  const rightTip: Point2D = {
    x: tipPoint.x - perpCos * halfTipWidth,
    y: tipPoint.y - perpSin * halfTipWidth,
  };
  const leftShoulder: Point2D = {
    x: shoulderPoint.x + perpCos * halfBodyWidth,
    y: shoulderPoint.y + perpSin * halfBodyWidth,
  };
  const rightShoulder: Point2D = {
    x: shoulderPoint.x - perpCos * halfBodyWidth,
    y: shoulderPoint.y - perpSin * halfBodyWidth,
  };

  return {
    worldAngle,
    tipRadius,
    centerRadius,
    shoulderRadius,
    leafTipRadius,
    tipPoint,
    centerPoint,
    shoulderPoint,
    leafTipPoint,
    bodyPolygon: [leftTip, leftShoulder, rightShoulder, rightTip],
    centerZone: {
      center: centerPoint,
      radius: config.centerZoneRadius,
    },
    leafRegion: {
      base: shoulderPoint,
      tip: leafTipPoint,
      radius: config.carrotLeafLength / 2,
    },
  };
}

/**
 * Checks distance from a point to a line segment.
 */
export function distancePointToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return pointDistance(p, a);

  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projection: Point2D = {
    x: a.x + t * dx,
    y: a.y + t * dy,
  };
  return pointDistance(p, projection);
}

/**
 * Evaluates whether an incoming carrot at a given impact angle and soil rotation intersects
 * with an existing embedded carrot.
 * 
 * Accurately classifies:
 * 1. CENTER_COLLISION:
 *    The incoming carrot's central core or trajectory intersects the defined central collision zone
 *    of the existing carrot. Triggers instant defeat.
 * 2. SAFE_SIDE_CONTACT:
 *    The incoming carrot touches the outer side or shoulder edge of the existing carrot body,
 *    but the distance to the central collision zone exceeds the safe threshold. Does NOT cause game over.
 * 3. LEAF_ONLY_OVERLAP:
 *    The overlap is strictly with the outer decorative green leaves. Does NOT cause game over.
 * 4. NONE:
 *    Completely clear insertion.
 */
export function evaluateCarrotCollision(
  incomingSoilAngleRad: number,
  existingCarrot: CarrotGeometry,
  soilRotationRad: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
): CollisionEvaluationResult {
  const incomingGeom = getCarrotWorldGeometry(incomingSoilAngleRad, soilRotationRad, config);
  const existingGeom = getCarrotWorldGeometry(existingCarrot.soilAngleRad, soilRotationRad, config);

  // 1. Angular separation around soil center
  const deltaAngle = angularDistance(incomingGeom.worldAngle, existingGeom.worldAngle);

  // 2. Center-to-center Euclidean distance
  const centerDist = pointDistance(incomingGeom.centerPoint, existingGeom.centerPoint);

  // 3. Central collision zone check:
  // Each carrot has a defined central danger radius (config.centerZoneRadius).
  // Direct center collision occurs when:
  // - The centers are within 2 * centerZoneRadius, OR
  // - The incoming carrot's body axis passes directly through the existing carrot's central zone (< centerZoneRadius), OR
  // - The existing carrot's center is within the incoming carrot's central core (< centerZoneRadius).
  const centerThreshold = config.centerZoneRadius * 2;
  const sideThreshold = config.sideTouchTolerance;

  const distIncomingAxisToExistingCenter = distancePointToSegment(
    existingGeom.centerPoint,
    incomingGeom.tipPoint,
    incomingGeom.shoulderPoint
  );

  const distExistingAxisToIncomingCenter = distancePointToSegment(
    incomingGeom.centerPoint,
    existingGeom.tipPoint,
    existingGeom.shoulderPoint
  );

  const isDirectCenterHit =
    centerDist < centerThreshold ||
    distIncomingAxisToExistingCenter < config.centerZoneRadius ||
    distExistingAxisToIncomingCenter < config.centerZoneRadius;

  // If min distance to center zone is within danger threshold -> CENTER COLLISION!
  if (isDirectCenterHit) {
    const minCenterDangerDist = Math.min(
      centerDist,
      distIncomingAxisToExistingCenter,
      distExistingAxisToIncomingCenter
    );
    return {
      collisionType: 'CENTER_COLLISION',
      collidingCarrotId: existingCarrot.id,
      collidingCarrotSlot: existingCarrot.playerSlot,
      minDistance: minCenterDangerDist,
      centerThreshold,
      sideThreshold,
      soilAngleAtImpact: soilRotationRad,
      details: `Direct center collision! Distance: ${minCenterDangerDist.toFixed(1)}px < Danger radius: ${centerThreshold.toFixed(1)}px`,
    };
  }

  // 4. Safe side contact check:
  // Distance is between centerThreshold and sideThreshold (outer body width)
  const tipToTipDist = pointDistance(incomingGeom.tipPoint, existingGeom.tipPoint);
  const shoulderDist = pointDistance(incomingGeom.shoulderPoint, existingGeom.shoulderPoint);
  const minBodyDistance = Math.min(
    centerDist,
    tipToTipDist,
    shoulderDist,
    distIncomingAxisToExistingCenter,
    distExistingAxisToIncomingCenter
  );

  if (minBodyDistance < sideThreshold) {
    return {
      collisionType: 'SAFE_SIDE_CONTACT',
      collidingCarrotId: existingCarrot.id,
      collidingCarrotSlot: existingCarrot.playerSlot,
      minDistance: minBodyDistance,
      centerThreshold,
      sideThreshold,
      soilAngleAtImpact: soilRotationRad,
      details: `Safe side contact: Carrot grazed outer side body at distance ${minBodyDistance.toFixed(1)}px (safe > ${centerThreshold.toFixed(1)}px)`,
    };
  }

  // 5. Leaf-only overlap check:
  const leafDist = pointDistance(incomingGeom.leafTipPoint, existingGeom.leafTipPoint);
  const leafOverlapThreshold = config.carrotLeafLength * 1.5;
  if (leafDist < leafOverlapThreshold && deltaAngle < 0.35) {
    return {
      collisionType: 'LEAF_ONLY_OVERLAP',
      collidingCarrotId: existingCarrot.id,
      collidingCarrotSlot: existingCarrot.playerSlot,
      minDistance: leafDist,
      centerThreshold,
      sideThreshold,
      soilAngleAtImpact: soilRotationRad,
      details: `Decorative leaf overlap only at distance ${leafDist.toFixed(1)}px. Harmless visual brush.`,
    };
  }

  return {
    collisionType: 'NONE',
    minDistance: minBodyDistance,
    centerThreshold,
    sideThreshold,
    soilAngleAtImpact: soilRotationRad,
    details: `Clean insertion. Separation angle: ${(deltaAngle * (180 / Math.PI)).toFixed(1)}°`,
  };
}

/**
 * Evaluates an incoming carrot launch against ALL currently embedded carrots in the match.
 * Returns the worst collision encountered (CENTER_COLLISION takes highest priority).
 */
export function evaluateLaunchAgainstAll(
  incomingSoilAngleRad: number,
  embeddedCarrots: CarrotGeometry[],
  soilRotationRad: number,
  config: GameConfig = DEFAULT_GAME_CONFIG
): CollisionEvaluationResult {
  let worstResult: CollisionEvaluationResult = {
    collisionType: 'NONE',
    minDistance: 9999,
    centerThreshold: config.centerZoneRadius * 2,
    sideThreshold: config.sideTouchTolerance,
    soilAngleAtImpact: soilRotationRad,
    details: 'No existing carrots to collide with.',
  };

  for (const carrot of embeddedCarrots) {
    const result = evaluateCarrotCollision(incomingSoilAngleRad, carrot, soilRotationRad, config);
    if (result.collisionType === 'CENTER_COLLISION') {
      return result; // Immediate exit on instant-defeat
    }
    if (result.collisionType === 'SAFE_SIDE_CONTACT' && worstResult.collisionType !== 'SAFE_SIDE_CONTACT') {
      worstResult = result;
    } else if (result.collisionType === 'LEAF_ONLY_OVERLAP' && worstResult.collisionType === 'NONE') {
      worstResult = result;
    }
  }

  return worstResult;
}

/**
 * Calculates the soil-relative angle for a carrot launched at world angle `launchWorldAngle`
 * when it strikes the soil at soil rotation `soilRotationRad`.
 */
export function calculateSoilRelativeAngle(
  launchWorldAngle: number,
  soilRotationRad: number
): number {
  return normalizeAngle(launchWorldAngle - soilRotationRad);
}
