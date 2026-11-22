import { describe, it, expect } from 'vitest';
import {
  SLAB_COUNT,
  HERO_CHAPTERS,
  TRANSITION_ZONES,
  smoothstep,
  lerp,
  getStageStyle,
  findTransitionSettleTarget,
  getActiveChapterIndex,
  detectPerformanceTier,
  createPoseBuffer,
  evaluateSlabPoseInto
} from './kineticMotion';

describe('kineticMotion math & scroll choreography', () => {
  it('smoothstep clamps and interpolates monotonically', () => {
    expect(smoothstep(0, 1, -0.5)).toBe(0);
    expect(smoothstep(0, 1, 0)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 5);
    expect(smoothstep(0, 1, 1)).toBe(1);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0.5, 0.5, 0.4)).toBe(0);
    expect(smoothstep(0.5, 0.5, 0.5)).toBe(1);

    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const val = smoothstep(0.2, 0.8, i / 20);
      expect(val).toBeGreaterThanOrEqual(prev);
      prev = val;
    }
  });

  it('lerp interpolates linearly', () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(lerp(10, 20, 1)).toBe(20);
  });

  it('getStageStyle produces clean full-opacity plateaus and fully hidden off-stage states', () => {
    // Stage 1: (-0.1, 0.0, 0.16, 0.21)
    const stage1Active = getStageStyle(0.08, -0.1, 0.0, 0.16, 0.21);
    expect(stage1Active.opacity).toBe(1);
    expect(stage1Active.pointerEvents).toBe('auto');
    expect(stage1Active.visibility).toBe('visible');

    const stage1Hidden = getStageStyle(0.29, -0.1, 0.0, 0.16, 0.21);
    expect(stage1Hidden.opacity).toBe(0);
    expect(stage1Hidden.pointerEvents).toBe('none');
    expect(stage1Hidden.visibility).toBe('hidden');

    // Stage 2: (0.39, 0.44, 0.56, 0.61)
    const stage2Before = getStageStyle(0.29, 0.39, 0.44, 0.56, 0.61);
    expect(stage2Before.opacity).toBe(0);
    expect(stage2Before.visibility).toBe('hidden');

    const stage2Mid = getStageStyle(0.50, 0.39, 0.44, 0.56, 0.61);
    expect(stage2Mid.opacity).toBe(1);
    expect(stage2Mid.pointerEvents).toBe('auto');
  });

  it('findTransitionSettleTarget returns null on clean plateaus and snaps out of transition zones', () => {
    // All chapter target positions must NEVER trigger a settle nudge
    for (const ch of HERO_CHAPTERS) {
      expect(findTransitionSettleTarget(ch.targetProgress)).toBeNull();
    }

    // Extremes never settle
    expect(findTransitionSettleTarget(0.005)).toBeNull();
    expect(findTransitionSettleTarget(0.99)).toBeNull();

    // Stopping inside any transition zone snaps cleanly to snapLow or snapHigh
    for (const zone of TRANSITION_ZONES) {
      const lowSide = zone.start + (zone.end - zone.start) * 0.25;
      const highSide = zone.start + (zone.end - zone.start) * 0.75;
      expect(findTransitionSettleTarget(lowSide)).toBe(zone.snapLow);
      expect(findTransitionSettleTarget(highSide)).toBe(zone.snapHigh);
    }
  });

  it('getActiveChapterIndex maps every chapter target to its exact index', () => {
    HERO_CHAPTERS.forEach((ch, idx) => {
      expect(getActiveChapterIndex(ch.targetProgress)).toBe(idx);
    });
  });
});

describe('detectPerformanceTier adaptive hardware classification', () => {
  it('selects low tier for saveData, low core count, or low memory devices', () => {
    const lowSaveData = detectPerformanceTier({ width: 1440, hardwareConcurrency: 8, deviceMemory: 16, saveData: true });
    expect(lowSaveData.tier).toBe('low');
    expect(lowSaveData.maxDpr).toBe(1.0);
    expect(lowSaveData.usePhysicalGold).toBe(false);
    expect(lowSaveData.tileW).toBe(256);

    const lowCores = detectPerformanceTier({ width: 1440, hardwareConcurrency: 2, deviceMemory: 8, saveData: false });
    expect(lowCores.tier).toBe('low');

    const lowMem = detectPerformanceTier({ width: 1440, hardwareConcurrency: 8, deviceMemory: 2, saveData: false });
    expect(lowMem.tier).toBe('low');
  });

  it('selects medium tier for mobile viewports and mid-range hardware', () => {
    const mobile = detectPerformanceTier({ width: 390, hardwareConcurrency: 8, deviceMemory: 8, saveData: false });
    expect(mobile.tier).toBe('medium');
    expect(mobile.isMobile).toBe(true);
    expect(mobile.maxDpr).toBe(1.35);
    expect(mobile.tileW).toBe(384);
  });

  it('selects high tier for capable desktop hardware', () => {
    const desktop = detectPerformanceTier({ width: 1440, hardwareConcurrency: 8, deviceMemory: 8, saveData: false });
    expect(desktop.tier).toBe('high');
    expect(desktop.isMobile).toBe(false);
    expect(desktop.maxDpr).toBe(1.75);
    expect(desktop.usePhysicalGold).toBe(true);
    expect(desktop.tileW).toBe(512);
    expect(desktop.starCols * desktop.starRows).toBe(150);
  });
});

describe('evaluateSlabPoseInto zero-allocation 3D pose evaluation & performance', () => {
  it('returns finite poses across all 9 slabs and all scroll progress steps on desktop & mobile', () => {
    const out = createPoseBuffer();
    for (const isMobile of [false, true]) {
      for (let step = 0; step <= 100; step++) {
        const progress = step / 100;
        for (let i = 0; i < SLAB_COUNT; i++) {
          const ret = evaluateSlabPoseInto(i, progress, isMobile, out);
          expect(ret).toBe(out); // Mutates caller buffer in place (0 allocations)
          expect(Number.isFinite(out.x)).toBe(true);
          expect(Number.isFinite(out.y)).toBe(true);
          expect(Number.isFinite(out.z)).toBe(true);
          expect(Number.isFinite(out.rx)).toBe(true);
          expect(Number.isFinite(out.ry)).toBe(true);
          expect(Number.isFinite(out.rz)).toBe(true);
          expect(out.s).toBeGreaterThan(0.5);
          expect(out.s).toBeLessThan(1.5);
        }
      }
    }
  });

  it('is C0-continuous across all formation boundaries (no visual teleportation)', () => {
    const boundaries = [0.28, 0.50, 0.70, 0.87];
    const eps = 1e-4;
    const before = createPoseBuffer();
    const after = createPoseBuffer();

    for (const b of boundaries) {
      for (let i = 0; i < SLAB_COUNT; i++) {
        evaluateSlabPoseInto(i, b - eps, false, before);
        evaluateSlabPoseInto(i, b + eps, false, after);
        expect(Math.abs(after.x - before.x)).toBeLessThan(0.05);
        expect(Math.abs(after.y - before.y)).toBeLessThan(0.05);
        expect(Math.abs(after.z - before.z)).toBeLessThan(0.05);
        expect(Math.abs(after.s - before.s)).toBeLessThan(0.02);
      }
    }
  });

  it('evaluates 10,000 slab poses (>1,100 frames) in under 50ms', () => {
    const buf = createPoseBuffer();
    const start = performance.now();
    for (let iter = 0; iter < 10000; iter++) {
      evaluateSlabPoseInto(iter % SLAB_COUNT, (iter % 1000) / 1000, false, buf);
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(50);
  });
});
