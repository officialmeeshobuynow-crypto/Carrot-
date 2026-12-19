/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useCallback } from 'react';
import type {
  CarrotGeometry,
  GameConfig,
  MatchState,
} from '../shared/types.ts';
import { DEFAULT_GAME_CONFIG } from '../shared/types.ts';
import { sound } from '../services/sound.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  alpha: number;
  life: number;
}

interface FlyingCarrot {
  id: string;
  sequenceNumber: number;
  serverCarrotId?: string;
  serverSoilAngleRad?: number;
  isCollisionShot?: boolean;
  hitCarrotId?: string;
  phase: 'flying' | 'piercing';
  elapsedMs: number;
  flyDurationMs: number;
  pierceDurationMs: number;
  startLocalY: number; // local Y relative to soilCenterY (tip position)
  entryLocalY: number; // soil rim Y where tip enters dirt
  targetEmbedY: number; // final embedded tip Y inside soil
  impactWorldAngle: number; // Math.PI / 2 (6 o'clock)
  soilAngleRad: number; // locked soil-relative angle on contact
  impactSpawned: boolean;
  wobblePhase: number;
}

interface ImpactBurst {
  x: number;
  y: number;
  worldAngle: number;
  life: number;
  maxLife: number;
}

interface GameCanvasProps {
  match: MatchState;
  assignedSlot: 'player1' | 'player2';
  onLaunchCarrot: (sequenceNumber: number, launchAngleRad: number) => void;
  config?: GameConfig;
}

const FLY_DURATION_MS = 145;
const PIERCE_DURATION_MS = 140;
const PUCK_DEPTH = 10;

export const GameCanvas: React.FC<GameCanvasProps> = ({
  match,
  assignedSlot,
  onLaunchCarrot,
  config = DEFAULT_GAME_CONFIG,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Pure refs for 60fps animation with zero React re-render wipes
  const seqRef = useRef<number>(0);
  const lastLaunchTimeRef = useRef<number>(0);
  const matchRef = useRef<MatchState>(match);
  matchRef.current = match;

  // Track which server carrot IDs are currently still mid-flight / mid-pierce
  const flyingCarrotsRef = useRef<FlyingCarrot[]>([]);
  const hiddenServerCarrotIdsRef = useRef<Set<string>>(new Set());
  const recentlySettledRef = useRef<Map<string, number>>(new Map()); // carrotId -> settledTimestamp
  const lastMatchIdRef = useRef<string>(match.matchId);
  const seenServerCarrotCountRef = useRef<number>(0);
  const soilRotationRef = useRef<number>(match.soilRotationAngle);
  const lastKnownServerRotRef = useRef<number>(match.soilRotationAngle);
  const lastStatusRef = useRef<string>(match.status);
  const soilRecoilRef = useRef<number>(0); // upward recoil offset on impact
  const soilRecoilVelRef = useRef<number>(0);

  // Replacement ready carrot spring animation
  const readyCarrotScaleRef = useRef<number>(1.0);
  const readyCarrotSlideRef = useRef<number>(0); // extra Y offset while sliding up
  const readyCarrotHiddenMsRef = useRef<number>(0);

  // Current viewport geometry stored for accurate tap-to-launch origin
  const layoutRef = useRef({
    width: 400,
    height: 700,
    soilCenterX: 200,
    soilCenterY: 230,
    readyX: 200,
    readyY: 470,
  });

  const particlesRef = useRef<Particle[]>([]);
  const impactBurstsRef = useRef<ImpactBurst[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const shakeRef = useRef<number>(0);

  const oppSlot = assignedSlot === 'player1' ? 'player2' : 'player1';

  // Reset refs when a brand new match begins
  if (lastMatchIdRef.current !== match.matchId) {
    lastMatchIdRef.current = match.matchId;
    seqRef.current = 0;
    flyingCarrotsRef.current = [];
    hiddenServerCarrotIdsRef.current.clear();
    recentlySettledRef.current.clear();
    seenServerCarrotCountRef.current = 0;
    soilRotationRef.current = match.soilRotationAngle;
    lastKnownServerRotRef.current = match.soilRotationAngle;
    lastStatusRef.current = match.status;
    particlesRef.current = [];
    impactBurstsRef.current = [];
    floatingTextsRef.current = [];
    soilRecoilRef.current = 0;
    soilRecoilVelRef.current = 0;
    readyCarrotScaleRef.current = 1.0;
    readyCarrotSlideRef.current = 0;
    readyCarrotHiddenMsRef.current = 0;
  }

  // Match newly arrived server carrots to their corresponding in-flight local carrots
  // so we never pop the embedded carrot in before the flying carrot finishes piercing!
  useEffect(() => {
    const myCarrots = assignedSlot === 'player1'
      ? (match.player1Carrots || [])
      : (match.player2Carrots || []);

    if (myCarrots.length > seenServerCarrotCountRef.current) {
      const newlyAdded = myCarrots.slice(seenServerCarrotCountRef.current);
      seenServerCarrotCountRef.current = myCarrots.length;

      for (const serverCarrot of newlyAdded) {
        // Match the oldest flying/piercing carrot that doesn't yet have a serverCarrotId
        const matchFlight = flyingCarrotsRef.current.find(fc => !fc.serverCarrotId && !fc.isCollisionShot);
        if (matchFlight) {
          matchFlight.serverCarrotId = serverCarrot.id;
          matchFlight.serverSoilAngleRad = serverCarrot.soilAngleRad;
          // Hide server copy until local piercing animation completes
          hiddenServerCarrotIdsRef.current.add(serverCarrot.id);
        } else {
          // Even if arrived without local flight (e.g. reconnect), give it a quick settle wobble
          recentlySettledRef.current.set(serverCarrot.id, performance.now());
        }
      }
    }
  }, [match.player1Carrots, match.player2Carrots, assignedSlot]);

  // Smoothly detect status transition into in_progress so rotation stays synced
  useEffect(() => {
    if (lastStatusRef.current !== match.status) {
      if (match.status === 'in_progress') {
        soilRotationRef.current = match.soilRotationAngle;
        lastKnownServerRotRef.current = match.soilRotationAngle;
      }
      lastStatusRef.current = match.status;
    }
  }, [match.status, match.soilRotationAngle]);

  // Trigger launch action — strictly ONE carrot into personal soil per tap!
  const handleLaunch = useCallback((e?: React.SyntheticEvent | KeyboardEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (matchRef.current.status !== 'in_progress' && matchRef.current.status !== 'sudden_death') {
      return;
    }

    const now = performance.now();
    // 140ms lockout guarantees strictly one carrot per deliberate tap
    if (now - lastLaunchTimeRef.current < 140) {
      return;
    }
    lastLaunchTimeRef.current = now;

    seqRef.current += 1;
    const seq = seqRef.current;

    sound.playLaunch();

    // Hide the launched slot briefly, then pop in a fresh ready carrot automatically
    readyCarrotHiddenMsRef.current = 65;
    readyCarrotScaleRef.current = 0.28;
    readyCarrotSlideRef.current = 52;

    // Launch straight UP towards 6 o'clock (Math.PI / 2 in standard canvas coords)
    const launchAngle = Math.PI / 2;
    const readyLength = config.carrotBodyLength * 1.3;
    const { soilCenterY, readyY } = layoutRef.current;
    // Tip starts EXACTLY where the ready carrot's tip was rendered
    const startLocalY = (readyY - readyLength) - soilCenterY;

    // Soil bottom face edge is at soilRadius + small cylinder rim
    const entryLocalY = config.soilRadius + PUCK_DEPTH * 0.55;
    const targetEmbedY = config.soilRadius - config.carrotEmbedDepth;

    const newFlying: FlyingCarrot = {
      id: `flying_${seq}_${Date.now()}`,
      sequenceNumber: seq,
      phase: 'flying',
      elapsedMs: 0,
      flyDurationMs: FLY_DURATION_MS,
      pierceDurationMs: PIERCE_DURATION_MS,
      startLocalY,
      entryLocalY,
      targetEmbedY,
      impactWorldAngle: launchAngle,
      soilAngleRad: launchAngle - soilRotationRef.current,
      impactSpawned: false,
      wobblePhase: 0,
    };

    flyingCarrotsRef.current.push(newFlying);

    // Send launch to server immediately
    onLaunchCarrot(seq, launchAngle);
  }, [config, onLaunchCarrot]);

  // Keyboard space / Enter triggers launch
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        handleLaunch(e);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleLaunch]);

  // Main canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let baseTime = performance.now();

    const render = (time: number) => {
      const dt = Math.min(34, Math.max(1, time - baseTime));
      baseTime = time;

      // Canvas resize with DPR scaling
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth || 400;
      const height = canvas.clientHeight || 700;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      // Compute responsive layout so soil, flying path, and ready carrot always line up
      const soilCenterX = width / 2;
      const soilCenterY = Math.max(168, Math.min(height * 0.34, 280));
      const readyX = width / 2;
      const readyY = Math.min(height - 96, Math.max(soilCenterY + 255, height * 0.76));

      layoutRef.current = { width, height, soilCenterX, soilCenterY, readyX, readyY };

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Solid pitch-black background matching reference style
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      // Screen shake decay
      let offsetX = 0;
      let offsetY = 0;
      if (shakeRef.current > 0) {
        offsetX = (Math.random() - 0.5) * shakeRef.current;
        offsetY = (Math.random() - 0.5) * shakeRef.current;
        shakeRef.current = Math.max(0, shakeRef.current - dt * 0.055);
      }

      // Smooth spring recoil on soil puck when carrot pierces into it
      const springForce = -soilRecoilRef.current * 0.28;
      soilRecoilVelRef.current = (soilRecoilVelRef.current + springForce) * 0.68;
      soilRecoilRef.current += soilRecoilVelRef.current;
      if (Math.abs(soilRecoilRef.current) < 0.05 && Math.abs(soilRecoilVelRef.current) < 0.05) {
        soilRecoilRef.current = 0;
        soilRecoilVelRef.current = 0;
      }

      // Smooth clockwise soil rotation synced cleanly to server updates
      const serverRot = matchRef.current.soilRotationAngle;
      if (Math.abs(serverRot - lastKnownServerRotRef.current) > 0.0001) {
        lastKnownServerRotRef.current = serverRot;
        // Calculate shortest signed angular delta toward server rotation
        let diff = serverRot - soilRotationRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.22) {
          // Significant drift (e.g. tab backgrounded) — snap cleanly
          soilRotationRef.current = serverRot;
        } else {
          // Tiny drift — gently pull in sync without visual jump
          soilRotationRef.current += diff * 0.25;
        }
      }

      if (matchRef.current.status === 'in_progress' || matchRef.current.status === 'sudden_death') {
        const radPerMs = (config.rotationSpeedRps * config.rotationDirection * 2 * Math.PI) / 1000;
        soilRotationRef.current = (soilRotationRef.current + radPerMs * dt) % (2 * Math.PI);
        if (soilRotationRef.current < 0) soilRotationRef.current += Math.PI * 2;
      }

      const currentRotation = soilRotationRef.current;

      // Update flying / piercing carrot animations
      const activeFlights: FlyingCarrot[] = [];
      for (const fc of flyingCarrotsRef.current) {
        fc.elapsedMs += dt;

        if (fc.phase === 'flying') {
          if (fc.elapsedMs >= fc.flyDurationMs) {
            // Arrived at soil rim! Transition into visible PIERCING phase!
            fc.phase = 'piercing';
            fc.elapsedMs = 0;
            // Lock onto the exact angle relative to the rotating soil
            fc.soilAngleRad = fc.serverSoilAngleRad !== undefined
              ? fc.serverSoilAngleRad
              : fc.impactWorldAngle - currentRotation;

            if (!fc.impactSpawned) {
              fc.impactSpawned = true;
              // Crisp upward soil kick recoil on stab
              soilRecoilVelRef.current -= fc.isCollisionShot ? 7.5 : 4.2;
              shakeRef.current = Math.max(shakeRef.current, fc.isCollisionShot ? 14 : 3.5);

              // Burst earthy soil clods right out of the puncture point at 6 o'clock
              spawnSoilEntryBurst(
                particlesRef,
                0,
                fc.entryLocalY - 1,
                fc.isCollisionShot ? 24 : 16,
                fc.isCollisionShot
              );
              impactBurstsRef.current.push({
                x: 0,
                y: fc.entryLocalY - 2,
                worldAngle: fc.impactWorldAngle,
                life: 0,
                maxLife: 240,
              });
            }
          }
          activeFlights.push(fc);
        } else {
          // Piercing phase: tip plunges inward into the brown soil while rotating with it!
          fc.wobblePhase += dt * 0.055;
          if (fc.elapsedMs < fc.pierceDurationMs) {
            activeFlights.push(fc);
          } else {
            // Done piercing — reveal the permanent embedded server carrot seamlessly!
            if (fc.serverCarrotId) {
              hiddenServerCarrotIdsRef.current.delete(fc.serverCarrotId);
              recentlySettledRef.current.set(fc.serverCarrotId, time);
            }
          }
        }
      }
      flyingCarrotsRef.current = activeFlights;

      // ========================================================
      // 1. RENDER PLAYER'S PERSONAL ROTATING SOIL & EMBEDDED CARROTS
      // ========================================================
      ctx.save();
      ctx.translate(soilCenterX + offsetX, soilCenterY + offsetY + soilRecoilRef.current);

      const myPersonalCarrots = assignedSlot === 'player1'
        ? (matchRef.current.player1Carrots || [])
        : (matchRef.current.player2Carrots || []);

      // Layer A: All embedded carrots (skip any whose flying/piercing anim hasn't finished yet)
      for (const carrot of myPersonalCarrots) {
        if (hiddenServerCarrotIdsRef.current.has(carrot.id)) continue;

        const settledAt = recentlySettledRef.current.get(carrot.id);
        let wobbleAngle = 0;
        if (settledAt !== undefined) {
          const age = time - settledAt;
          if (age < 260) {
            wobbleAngle = Math.sin(age * 0.075) * (1 - age / 260) * 0.09;
          } else {
            recentlySettledRef.current.delete(carrot.id);
          }
        }

        const carrotAngle = carrot.soilAngleRad + currentRotation;
        drawVideoStyleEmbeddedCarrot(
          ctx,
          carrot,
          carrotAngle + wobbleAngle,
          config,
          matchRef.current.collisionEvent,
          carrot.embedDepth
        );
      }

      // Layer B: Carrots currently PIERCING into the rotating soil (sinking tip inward in real time!)
      for (const fc of activeFlights) {
        if (fc.phase === 'piercing') {
          const p = Math.min(1, fc.elapsedMs / fc.pierceDurationMs);
          // Fast initial plunge, easing smoothly as the dirt grips the carrot
          const easeOut = 1 - Math.pow(1 - p, 2.6);
          const currentTipRadius = fc.entryLocalY + (fc.targetEmbedY - fc.entryLocalY) * easeOut;
          const worldAngle = fc.soilAngleRad + currentRotation;
          const wobble = Math.sin(fc.wobblePhase) * (1 - p) * 0.085;
          drawPiercingCarrot(
            ctx,
            worldAngle + wobble,
            currentTipRadius,
            config,
            p,
            fc.isCollisionShot
          );
        }
      }

      // Layer C: Draw 3D Cylindrical Soil Puck (covers buried tips so they visibly stick INSIDE the dirt!)
      const currentScore = matchRef.current[assignedSlot].score;
      draw3DSoilPuck(ctx, config.soilRadius, currentRotation, currentScore);

      // Layer D: Draw subtle puncture entry slits/soil collars RIGHT on the rim where carrots enter
      // so every carrot clearly looks stabbed INTO the soil rather than floating behind a disc!
      for (const carrot of myPersonalCarrots) {
        if (hiddenServerCarrotIdsRef.current.has(carrot.id)) continue;
        const carrotAngle = carrot.soilAngleRad + currentRotation;
        drawSoilEntryCollar(ctx, carrotAngle, config.soilRadius, 1.0);
      }

      for (const fc of activeFlights) {
        if (fc.phase === 'piercing') {
          const p = Math.min(1, fc.elapsedMs / fc.pierceDurationMs);
          const worldAngle = fc.soilAngleRad + currentRotation;
          drawSoilEntryCollar(ctx, worldAngle, config.soilRadius, 1.25 - p * 0.25);
        }
      }

      // Layer E: Flying carrots approaching from bottom BEFORE tip hits the soil rim
      for (const fc of activeFlights) {
        if (fc.phase === 'flying') {
          const t = Math.min(1, fc.elapsedMs / fc.flyDurationMs);
          // Smooth snappy acceleration into the dirt
          const eased = t * t * (0.35 + 0.65 * t);
          const currentTipY = fc.startLocalY + (fc.entryLocalY - fc.startLocalY) * eased;
          drawFlyingCarrot(ctx, currentTipY, config, t);
        }
      }

      // Layer F: Crisp impact flash rings right at the puncture point
      const survivingBursts: ImpactBurst[] = [];
      for (const b of impactBurstsRef.current) {
        b.life += dt;
        if (b.life < b.maxLife) {
          const progress = b.life / b.maxLife;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.globalAlpha = Math.max(0, 1 - progress);
          // Horizontal dirt shockwave oval hugging the bottom rim
          ctx.strokeStyle = progress < 0.35 ? '#fde68a' : '#b45309';
          ctx.lineWidth = 3 * (1 - progress);
          ctx.beginPath();
          ctx.ellipse(0, 0, 8 + progress * 28, 3 + progress * 10, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          survivingBursts.push(b);
        }
      }
      impactBurstsRef.current = survivingBursts;

      if (
        matchRef.current.collisionEvent &&
        matchRef.current.collisionEvent.losingSlot === assignedSlot
      ) {
        drawCollisionEffect(ctx, matchRef.current.collisionEvent, currentRotation, config);
      }

      // Dirt debris & floating text in soil-centered coords
      updateAndDrawParticles(ctx, particlesRef, dt);
      updateAndDrawFloatingTexts(ctx, floatingTextsRef, dt);

      ctx.restore();

      // ========================================================
      // 2. RENDER LIVE OPPONENT PERSONAL SOIL MINI RADAR & REAL COUNT
      // ========================================================
      const oppCarrots = oppSlot === 'player1'
        ? (matchRef.current.player1Carrots || [])
        : (matchRef.current.player2Carrots || []);
      const oppScore = matchRef.current[oppSlot].score;
      const oppName = matchRef.current[oppSlot].name;

      const miniSoilX = width - 48;
      const miniSoilY = 142;
      drawMiniOpponentSoilBall(
        ctx,
        miniSoilX,
        miniSoilY,
        24,
        currentRotation * 0.95,
        oppScore,
        oppCarrots,
        oppName
      );

      // ========================================================
      // 3. RENDER READY CARROT WAITING AT BOTTOM (AUTO-RELOAD)
      // ========================================================
      if (readyCarrotHiddenMsRef.current > 0) {
        readyCarrotHiddenMsRef.current = Math.max(0, readyCarrotHiddenMsRef.current - dt);
      } else {
        readyCarrotScaleRef.current += (1.0 - readyCarrotScaleRef.current) * Math.min(1, dt * 0.022);
        readyCarrotSlideRef.current *= Math.pow(0.8, dt / 16);
        if (readyCarrotScaleRef.current > 0.995) readyCarrotScaleRef.current = 1.0;
        if (Math.abs(readyCarrotSlideRef.current) < 0.3) readyCarrotSlideRef.current = 0;

        drawReadyCarrot(
          ctx,
          readyX,
          readyY + readyCarrotSlideRef.current,
          readyCarrotScaleRef.current,
          config
        );
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [config, assignedSlot, oppSlot]);

  // Center collision FX — also let the colliding carrot visibly stab into the target!
  useEffect(() => {
    if (match.collisionEvent) {
      shakeRef.current = 18;
      sound.playCenterCollision();

      // If this client triggered the collision, mark its latest flying carrot as a collision shot
      if (match.collisionEvent.losingSlot === assignedSlot) {
        const latestFlight = [...flyingCarrotsRef.current].reverse().find(fc => !fc.serverCarrotId);
        if (latestFlight) {
          latestFlight.isCollisionShot = true;
          latestFlight.hitCarrotId = match.collisionEvent.hitCarrotId;
          latestFlight.serverSoilAngleRad = match.collisionEvent.triggerCarrotAngle;
        } else {
          // Spawn a quick visual crash carrot piercing straight into the hit angle
          const readyLength = config.carrotBodyLength * 1.3;
          const { soilCenterY, readyY } = layoutRef.current;
          flyingCarrotsRef.current.push({
            id: `crash_${Date.now()}`,
            sequenceNumber: seqRef.current,
            isCollisionShot: true,
            hitCarrotId: match.collisionEvent.hitCarrotId,
            serverSoilAngleRad: match.collisionEvent.triggerCarrotAngle,
            phase: 'piercing',
            elapsedMs: 0,
            flyDurationMs: FLY_DURATION_MS,
            pierceDurationMs: 220,
            startLocalY: (readyY - readyLength) - soilCenterY,
            entryLocalY: config.soilRadius + PUCK_DEPTH * 0.55,
            targetEmbedY: config.soilRadius - config.carrotEmbedDepth,
            impactWorldAngle: Math.PI / 2,
            soilAngleRad: match.collisionEvent.triggerCarrotAngle,
            impactSpawned: false,
            wobblePhase: 0,
          });
        }
      }

      if (match.collisionEvent.losingSlot === assignedSlot) {
        floatingTextsRef.current.push({
          id: `txt_${Date.now()}`,
          text: 'CENTER HIT — GAME OVER!',
          x: 0,
          y: -config.soilRadius - 32,
          color: '#ef4444',
          alpha: 1,
          life: 0,
        });

        const crashAngle = match.collisionEvent.triggerCarrotAngle + soilRotationRef.current;
        const crashX = Math.cos(crashAngle) * config.soilRadius;
        const crashY = Math.sin(crashAngle) * config.soilRadius;
        for (let i = 0; i < 36; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.2 + Math.random() * 5.2;
          particlesRef.current.push({
            x: crashX,
            y: crashY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: Math.random() > 0.4 ? '#ef4444' : '#f97316',
            size: 3 + Math.random() * 4,
            alpha: 1,
            life: 0,
            maxLife: 45,
          });
        }
      }
    }
  }, [match.collisionEvent, config.soilRadius, config.carrotBodyLength, config.carrotEmbedDepth, assignedSlot]);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleLaunch}
      className="relative w-full h-full flex flex-col items-center justify-between overflow-hidden select-none touch-none bg-black cursor-pointer active:brightness-105"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
      />

      <div className="absolute bottom-4 pointer-events-none text-center">
        <span className="text-[11px] font-semibold tracking-widest text-stone-600 uppercase">
          {match.status === 'in_progress' || match.status === 'sudden_death'
            ? 'TAP TO INSERT CARROT'
            : 'MATCH ENDED'}
        </span>
      </div>
    </div>
  );
};

// ========================================================
// REALISTIC DRAWING HELPERS
// ========================================================

/**
 * Draws the realistic 3D cylindrical soil puck.
 * Balanced rim depth so bottom-embedded carrots remain vividly visible.
 */
function draw3DSoilPuck(
  ctx: CanvasRenderingContext2D,
  radius: number,
  rotation: number,
  score: number
) {
  // 1. Shaded 3D lower cylinder rim (gives thickness without hiding embedded carrots)
  ctx.save();
  ctx.fillStyle = '#26140a';
  ctx.beginPath();
  ctx.ellipse(0, PUCK_DEPTH, radius, radius * 0.96, 0, 0, Math.PI);
  ctx.lineTo(-radius, 0);
  ctx.arc(0, 0, radius, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#1a0d06';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // 2. Rotating top circular soil face
  ctx.save();
  ctx.rotate(rotation);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 16;

  const grad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, radius * 0.05, 0, 0, radius);
  grad.addColorStop(0, '#8c603e');
  grad.addColorStop(0.4, '#6b4428');
  grad.addColorStop(0.8, '#4a2c17');
  grad.addColorStop(1, '#2c180c');

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3d2010';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Earthy soil specks, pebbles, and loam craters
  ctx.fillStyle = 'rgba(28, 12, 4, 0.55)';
  const clumpAngles = [0.15, 0.75, 1.35, 2.05, 2.75, 3.5, 4.25, 4.95, 5.65];
  for (let i = 0; i < clumpAngles.length; i++) {
    const a = clumpAngles[i];
    const r = radius * (0.32 + (i % 3) * 0.19);
    const sz = 3.5 + (i % 4) * 2.2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, sz, 0, Math.PI * 2);
    ctx.fill();
  }

  // Light sandy dirt grain specks
  ctx.fillStyle = 'rgba(215, 165, 120, 0.3)';
  for (let i = 0; i < 16; i++) {
    const a = (i * 0.42) % (Math.PI * 2);
    const r = radius * (0.15 + (i % 5) * 0.16);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // 3. Bold white score number in center
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 68px "Outfit", "Fredoka", sans-serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(score.toString(), 0, 4);
  ctx.restore();
}

/**
 * Draws a subtle dark puncture slit + dirt collar right where a carrot enters the soil rim.
 * Visually grounds the carrot INSIDE the mitti.
 */
function drawSoilEntryCollar(
  ctx: CanvasRenderingContext2D,
  worldAngle: number,
  soilRadius: number,
  scale: number
) {
  // Align +Y axis with standard canvas worldAngle (0 = 3 o'clock, PI/2 = 6 o'clock)
  const sinA = Math.sin(worldAngle);
  // Slightly follow the front 3D rim curvature on the bottom half
  const rimY = soilRadius + (sinA > 0 ? sinA * (PUCK_DEPTH * 0.5) : 0);

  ctx.save();
  ctx.rotate(worldAngle - Math.PI / 2);

  // Dark soil entry slit / shadow hugging the piercing carrot
  ctx.fillStyle = 'rgba(20, 9, 3, 0.78)';
  ctx.beginPath();
  ctx.ellipse(0, rimY, 7.2 * scale, 2.8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny pushed-up soil rim crumbs on left & right of entry
  ctx.fillStyle = '#6b4428';
  ctx.beginPath();
  ctx.arc(-6.2 * scale, rimY + 0.5, 2.2 * scale, 0, Math.PI * 2);
  ctx.arc(6.2 * scale, rimY + 0.5, 2.0 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws an embedded carrot aligned accurately to `worldAngle` in canvas coordinates.
 * NOTE: Since the carrot geometry extends along +Y, we rotate by (worldAngle - PI/2)
 * so Math.PI / 2 points straight DOWN (6 o'clock) where the player launched!
 */
function drawVideoStyleEmbeddedCarrot(
  ctx: CanvasRenderingContext2D,
  carrot: CarrotGeometry,
  worldAngle: number,
  config: GameConfig,
  collisionEvent?: any,
  embedDepthOverride?: number
) {
  ctx.save();
  ctx.rotate(worldAngle - Math.PI / 2);

  const isHit = collisionEvent && collisionEvent.hitCarrotId === carrot.id;
  const embedDepth = embedDepthOverride !== undefined ? embedDepthOverride : carrot.embedDepth;
  const tipRadius = config.soilRadius - embedDepth;
  const bodyLength = carrot.bodyLength * 1.15;
  const shoulderRadius = tipRadius + bodyLength;
  const halfWidth = (carrot.bodyWidth * 1.12) / 2;

  drawCarrotBodyShape(ctx, tipRadius, shoulderRadius, halfWidth, bodyLength, carrot.leafLength * 1.05, Boolean(isHit), config);

  ctx.restore();
}

/**
 * Draws a carrot actively piercing/sinking into the soil rim!
 */
function drawPiercingCarrot(
  ctx: CanvasRenderingContext2D,
  worldAngle: number,
  currentTipRadius: number,
  config: GameConfig,
  progress: number,
  isCollisionShot?: boolean
) {
  ctx.save();
  ctx.rotate(worldAngle - Math.PI / 2);

  // Subtle squash-stretch while driving straight into the dirt
  const stretch = 1 + (1 - progress) * 0.14;
  const bodyLength = config.carrotBodyLength * 1.15 * stretch;
  const shoulderRadius = currentTipRadius + bodyLength;
  const halfWidth = (config.carrotBodyWidth * 1.12) / 2;

  // Brief bright entry flash right behind the carrot body as it pierces in
  if (progress < 0.55) {
    ctx.shadowColor = isCollisionShot ? '#ef4444' : '#fb923c';
    ctx.shadowBlur = (1 - progress / 0.55) * 18;
  }

  drawCarrotBodyShape(
    ctx,
    currentTipRadius,
    shoulderRadius,
    halfWidth,
    bodyLength,
    config.carrotLeafLength * 1.05,
    Boolean(isCollisionShot),
    config
  );

  ctx.restore();
}

/**
 * Shared detailed carrot renderer pointing outward along +Y (tip at tipRadius, leaves at shoulderRadius).
 */
function drawCarrotBodyShape(
  ctx: CanvasRenderingContext2D,
  tipRadius: number,
  shoulderRadius: number,
  halfWidth: number,
  bodyLength: number,
  leafLength: number,
  isHit: boolean,
  config: GameConfig
) {
  if (isHit) {
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 22;
  }

  // 1. Carrot Body Gradient
  const carrotGrad = ctx.createLinearGradient(0, tipRadius, 0, shoulderRadius);
  if (isHit) {
    carrotGrad.addColorStop(0, '#f87171');
    carrotGrad.addColorStop(1, '#dc2626');
  } else {
    carrotGrad.addColorStop(0, '#ffb35c');
    carrotGrad.addColorStop(0.3, '#ff7a00');
    carrotGrad.addColorStop(0.7, '#f97316');
    carrotGrad.addColorStop(1, '#ea580c');
  }

  ctx.beginPath();
  ctx.moveTo(0, tipRadius);
  ctx.lineTo(-halfWidth, shoulderRadius);
  ctx.quadraticCurveTo(0, shoulderRadius + 3.5, halfWidth, shoulderRadius);
  ctx.lineTo(0, tipRadius);
  ctx.closePath();

  ctx.fillStyle = carrotGrad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = isHit ? '#fca5a5' : '#9a3412';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. Shiny vertical highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.beginPath();
  ctx.moveTo(-halfWidth * 0.35, tipRadius + 14);
  ctx.lineTo(-halfWidth * 0.56, shoulderRadius - 4);
  ctx.lineTo(-halfWidth * 0.2, shoulderRadius - 4);
  ctx.lineTo(-halfWidth * 0.1, tipRadius + 14);
  ctx.closePath();
  ctx.fill();

  // 3. Horizontal notch ridges
  ctx.strokeStyle = 'rgba(140, 35, 5, 0.52)';
  ctx.lineWidth = 1.5;
  for (let y = tipRadius + 12; y < shoulderRadius - 4; y += 9) {
    const widthAtY = (halfWidth * (y - tipRadius)) / bodyLength;
    ctx.beginPath();
    ctx.moveTo(-widthAtY * 0.65, y);
    ctx.lineTo(widthAtY * 0.65, y);
    ctx.stroke();
  }

  // 4. Vibrant neon-outlined leaves
  drawNeonLeaves(ctx, shoulderRadius, leafLength, isHit);

  // 5. Central collision danger zone ring if hit
  const centerRadius = tipRadius + bodyLength * 0.48;
  if (isHit) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, centerRadius, config.centerZoneRadius * 1.6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * Draws the vertical ready carrot at the bottom waiting to be launched.
 */
function drawReadyCarrot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  config: GameConfig
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const length = config.carrotBodyLength * 1.3;
  const halfWidth = (config.carrotBodyWidth * 1.3) / 2;
  const leafLength = config.carrotLeafLength * 1.2;

  const tipY = -length;
  const baseY = 0;

  const carrotGrad = ctx.createLinearGradient(0, tipY, 0, baseY);
  carrotGrad.addColorStop(0, '#ffb35c');
  carrotGrad.addColorStop(0.3, '#ff7a00');
  carrotGrad.addColorStop(0.7, '#f97316');
  carrotGrad.addColorStop(1, '#ea580c');

  ctx.shadowColor = 'rgba(255, 122, 0, 0.45)';
  ctx.shadowBlur = 14;

  ctx.beginPath();
  ctx.moveTo(0, tipY);
  ctx.lineTo(-halfWidth, baseY);
  ctx.quadraticCurveTo(0, baseY + 4, halfWidth, baseY);
  ctx.lineTo(0, tipY);
  ctx.closePath();

  ctx.fillStyle = carrotGrad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Shiny vertical streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(-halfWidth * 0.15, tipY + 12);
  ctx.lineTo(-halfWidth * 0.55, baseY - 6);
  ctx.lineTo(-halfWidth * 0.25, baseY - 6);
  ctx.lineTo(-halfWidth * 0.05, tipY + 12);
  ctx.closePath();
  ctx.fill();

  // Horizontal ridges
  ctx.strokeStyle = 'rgba(140, 35, 5, 0.55)';
  ctx.lineWidth = 1.5;
  for (let cy = tipY + 14; cy < baseY - 4; cy += 10) {
    const progress = (cy - tipY) / length;
    const w = halfWidth * progress;
    ctx.beginPath();
    ctx.moveTo(-w * 0.65, cy);
    ctx.lineTo(w * 0.65, cy);
    ctx.stroke();
  }

  drawNeonLeavesDownward(ctx, baseY, leafLength);

  ctx.restore();
}

function drawNeonLeavesDownward(
  ctx: CanvasRenderingContext2D,
  baseY: number,
  length: number
) {
  ctx.save();
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 2.2;

  ctx.beginPath();
  ctx.ellipse(0, baseY + length * 0.52, 4.8, length * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-6, baseY + length * 0.44, 3.6, length * 0.42, 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(6, baseY + length * 0.44, 3.6, length * 0.42, -0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawNeonLeaves(
  ctx: CanvasRenderingContext2D,
  baseY: number,
  length: number,
  isHit?: boolean
) {
  ctx.save();
  ctx.fillStyle = isHit ? '#f87171' : '#22c55e';
  ctx.strokeStyle = isHit ? '#ef4444' : '#4ade80';
  ctx.lineWidth = 2.0;

  ctx.beginPath();
  ctx.ellipse(0, baseY + length * 0.5, 4.2, length * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-5, baseY + length * 0.42, 3.2, length * 0.4, -0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(5, baseY + length * 0.42, 3.2, length * 0.4, 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the flying carrot speeding straight UP toward the 6 o'clock soil rim.
 */
function drawFlyingCarrot(
  ctx: CanvasRenderingContext2D,
  tipY: number,
  config: GameConfig,
  progress: number
) {
  ctx.save();
  ctx.translate(0, tipY);

  // Subtle vertical stretch from launch speed
  const length = config.carrotBodyLength * (1.22 + progress * 0.08);
  const halfWidth = (config.carrotBodyWidth * 1.18) / 2;

  // Dynamic glowing motion trail behind the speeding carrot
  const trailGrad = ctx.createLinearGradient(0, 12, 0, length + 56);
  trailGrad.addColorStop(0, 'rgba(255, 160, 64, 0.52)');
  trailGrad.addColorStop(1, 'rgba(255, 122, 0, 0)');
  ctx.fillStyle = trailGrad;
  ctx.beginPath();
  ctx.moveTo(-halfWidth * 0.7, 14);
  ctx.lineTo(-halfWidth * 0.2, length + 56);
  ctx.lineTo(halfWidth * 0.2, length + 56);
  ctx.lineTo(halfWidth * 0.7, 14);
  ctx.closePath();
  ctx.fill();

  const carrotGrad = ctx.createLinearGradient(0, 0, 0, length);
  carrotGrad.addColorStop(0, '#ffb35c');
  carrotGrad.addColorStop(0.35, '#ff7a00');
  carrotGrad.addColorStop(1, '#ea580c');

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-halfWidth, length);
  ctx.quadraticCurveTo(0, length + 3.5, halfWidth, length);
  ctx.lineTo(0, 0);
  ctx.closePath();

  ctx.fillStyle = carrotGrad;
  ctx.fill();

  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Horizontal ridges on flying carrot so it looks identical to ready/embedded carrot
  ctx.strokeStyle = 'rgba(140, 35, 5, 0.5)';
  ctx.lineWidth = 1.4;
  for (let cy = 14; cy < length - 4; cy += 10) {
    const w = halfWidth * (cy / length);
    ctx.beginPath();
    ctx.moveTo(-w * 0.65, cy);
    ctx.lineTo(w * 0.65, cy);
    ctx.stroke();
  }

  drawNeonLeavesDownward(ctx, length, config.carrotLeafLength * 1.1);

  ctx.restore();
}

/**
 * Spawns rich brown soil clods & specks bursting outward sideways from the puncture site.
 */
function spawnSoilEntryBurst(
  particlesRef: React.MutableRefObject<Particle[]>,
  x: number,
  y: number,
  count: number,
  isCollision?: boolean
) {
  const dirtColors = isCollision
    ? ['#ef4444', '#f97316', '#fde047', '#4a2c17']
    : ['#4a2c17', '#6b4428', '#8c603e', '#a16207', '#2c180c'];

  for (let i = 0; i < count; i++) {
    // Spray outward left/right and slightly downward so it looks carved out of the rim
    const side = i % 2 === 0 ? 1 : -1;
    const spreadAngle = side * (0.35 + Math.random() * 1.15);
    const speed = 1.8 + Math.random() * (isCollision ? 5.8 : 4.2);
    particlesRef.current.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 3,
      vx: Math.sin(spreadAngle) * speed,
      vy: Math.abs(Math.cos(spreadAngle)) * speed * 0.85 - Math.random() * 1.2,
      color: dirtColors[Math.floor(Math.random() * dirtColors.length)],
      size: 2.2 + Math.random() * 4.2,
      alpha: 1,
      life: 0,
      maxLife: 24 + Math.random() * 14,
    });
  }
}

function updateAndDrawParticles(
  ctx: CanvasRenderingContext2D,
  particlesRef: React.MutableRefObject<Particle[]>,
  dt: number
) {
  const scale = dt / 16.67;
  const particles = particlesRef.current;
  const surviving: Particle[] = [];

  for (const p of particles) {
    p.life += scale;
    p.x += p.vx * scale;
    p.y += p.vy * scale;
    p.vy += 0.16 * scale;
    p.alpha = Math.max(0, 1 - p.life / p.maxLife);

    if (p.life < p.maxLife) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      surviving.push(p);
    }
  }

  particlesRef.current = surviving;
}

function updateAndDrawFloatingTexts(
  ctx: CanvasRenderingContext2D,
  textsRef: React.MutableRefObject<FloatingText[]>,
  dt: number
) {
  const scale = dt / 16.67;
  const texts = textsRef.current;
  const surviving: FloatingText[] = [];

  for (const t of texts) {
    t.life += scale;
    t.y -= 0.6 * scale;
    t.alpha = Math.max(0, 1 - t.life / 60);

    if (t.life < 60) {
      ctx.save();
      ctx.font = '900 20px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.95)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = t.color;
      ctx.globalAlpha = t.alpha;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
      surviving.push(t);
    }
  }

  textsRef.current = surviving;
}

function drawMiniOpponentSoilBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  score: number,
  oppCarrots: CarrotGeometry[],
  oppName: string
) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(18, 15, 13, 0.85)';
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-radius - 10, -radius - 18, (radius + 10) * 2, (radius + 14) * 2, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#c084fc';
  ctx.font = 'bold 9px Outfit, sans-serif';
  ctx.textAlign = 'center';
  const shortName = oppName.length > 9 ? oppName.substring(0, 8) + '…' : oppName;
  ctx.fillText(`${shortName}'s Soil`, 0, -radius - 7);

  // Embedded carrots on opponent's mini soil (aligned correctly with angle - PI/2)
  ctx.save();
  for (const c of oppCarrots) {
    const angle = c.soilAngleRad + rotation;
    ctx.save();
    ctx.rotate(angle - Math.PI / 2);
    const tipR = radius - 3;
    const bodyL = 12;
    ctx.fillStyle = '#ff7a00';
    ctx.fillRect(-1.2, tipR, 2.4, bodyL);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(0, tipR + bodyL + 1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Mini soil face
  ctx.save();
  ctx.rotate(rotation);
  const grad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, 2, 0, 0, radius);
  grad.addColorStop(0, '#8c603e');
  grad.addColorStop(1, '#2c180c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d2010';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Mini score in center
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(score.toString(), 0, 1);

  ctx.restore();
}

function drawCollisionEffect(
  ctx: CanvasRenderingContext2D,
  collisionEvent: any,
  soilRotation: number,
  config: GameConfig
) {
  const angle = collisionEvent.triggerCarrotAngle + soilRotation;
  const radius = config.soilRadius * 1.15;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;

  ctx.save();
  const pulse = (Math.sin(Date.now() / 150) + 1) * 0.5;
  ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.6})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 22 + pulse * 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 12px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CRASH', x, y - 28);
  ctx.restore();
}
