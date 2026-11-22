/**
 * Pure, zero-allocation 3D kinetic scroll choreography & hardware tiering utilities
 * powering the NIA Group Shareholder Portal homepage.
 */

export const SLAB_COUNT = 9;

// Hero scroll timeline chapters (wide clean plateaus + unobstructed 3D motion interludes)
export const HERO_CHAPTERS = [
  { id: 'overview', label: 'Overview', targetProgress: 0.0 },
  { id: 'aperture', label: '3D Kinetic', targetProgress: 0.29 },
  { id: 'network', label: 'Network', targetProgress: 0.50 },
  { id: 'helix', label: '3D Motion', targetProgress: 0.67 },
  { id: 'sectors', label: 'Sectors', targetProgress: 0.84 }
];

// Narrow half-faded transition windows: settle gently only if scroll stops inside one of these
export const TRANSITION_ZONES = [
  { start: 0.16, end: 0.21, snapLow: 0.0, snapHigh: 0.29 },
  { start: 0.39, end: 0.44, snapLow: 0.29, snapHigh: 0.50 },
  { start: 0.56, end: 0.61, snapLow: 0.50, snapHigh: 0.67 },
  { start: 0.73, end: 0.78, snapLow: 0.67, snapHigh: 0.84 },
  { start: 0.90, end: 0.96, snapLow: 0.84, snapHigh: 1.0 }
];

export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Computes crisp Hermite opacity and subtle vertical glide across scroll stages.
 */
export function getStageStyle(progress, enterStart, enterEnd, exitStart, exitEnd) {
  let opacity = 0;
  let translateY = 20;
  let scale = 0.985;

  if (progress <= enterStart) {
    opacity = 0;
    translateY = 20;
    scale = 0.985;
  } else if (progress < enterEnd) {
    const t = (progress - enterStart) / (enterEnd - enterStart);
    const ease = t * t * (3 - 2 * t);
    opacity = ease;
    translateY = (1 - ease) * 20;
    scale = 0.985 + ease * 0.015;
  } else if (progress <= exitStart) {
    opacity = 1;
    translateY = 0;
    scale = 1;
  } else if (progress < exitEnd) {
    const t = (progress - exitStart) / (exitEnd - exitStart);
    const ease = t * t * (3 - 2 * t);
    opacity = 1 - ease;
    translateY = -ease * 18;
    scale = 1 - ease * 0.012;
  } else {
    opacity = 0;
    translateY = -18;
    scale = 0.988;
  }

  return {
    opacity: Number(opacity.toFixed(3)),
    transform: `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`,
    pointerEvents: opacity > 0.4 ? 'auto' : 'none',
    visibility: opacity > 0.01 ? 'visible' : 'hidden',
    willChange: 'transform, opacity'
  };
}

/**
 * Direct DOM style writer (0 React re-renders during scroll).
 */
export function applyStageStyleToElement(el, progress, enterStart, enterEnd, exitStart, exitEnd) {
  if (!el) return;
  const style = getStageStyle(progress, enterStart, enterEnd, exitStart, exitEnd);
  el.style.opacity = String(style.opacity);
  el.style.transform = style.transform;
  el.style.pointerEvents = style.pointerEvents;
  el.style.visibility = style.visibility;
}

/**
 * Returns the nearest clean plateau target if scroll stops inside an ambiguous
 * half-faded transition window, or null when already on a clean stage/interlude.
 */
export function findTransitionSettleTarget(progress) {
  if (progress <= 0.01 || progress >= 0.985) return null;
  for (let i = 0; i < TRANSITION_ZONES.length; i++) {
    const zone = TRANSITION_ZONES[i];
    if (progress > zone.start && progress < zone.end) {
      const mid = (zone.start + zone.end) / 2;
      return progress >= mid ? zone.snapHigh : zone.snapLow;
    }
  }
  return null;
}

/**
 * Returns the closest chapter index for the right-edge chapter navigation indicator.
 */
export function getActiveChapterIndex(progress) {
  let activeIdx = 0;
  let minDist = Infinity;
  for (let i = 0; i < HERO_CHAPTERS.length; i++) {
    const d = Math.abs(HERO_CHAPTERS[i].targetProgress - progress);
    if (d < minDist) {
      minDist = d;
      activeIdx = i;
    }
  }
  return activeIdx;
}

/**
 * Classifies client GPU/CPU/viewport capabilities into 'low' | 'medium' | 'high'
 * so the 3D kinetic obsidian scene maintains smooth 60fps across mobile & desktop devices.
 */
export function detectPerformanceTier(overrides = {}) {
  const win = typeof window !== 'undefined' ? window : null;
  const nav = typeof navigator !== 'undefined' ? navigator : null;

  const width = overrides.width ?? (win ? win.innerWidth : 1440);
  const cores = overrides.hardwareConcurrency ?? (nav?.hardwareConcurrency ?? 4);
  const memory = overrides.deviceMemory ?? (nav?.deviceMemory ?? 8);
  const saveData = overrides.saveData ?? Boolean(nav?.connection?.saveData);
  const isMobile = width < 768;

  let tier = 'high';
  if (saveData || cores <= 2 || memory <= 2) {
    tier = 'low';
  } else if (isMobile || cores <= 4 || memory <= 4) {
    tier = 'medium';
  }

  if (tier === 'low') {
    return {
      tier: 'low',
      isMobile,
      maxDpr: 1.0,
      antialias: false,
      tileW: 256,
      tileH: 512,
      anisotropy: 1,
      bevelSegments: 2,
      curveSegments: 8,
      usePhysicalGold: false,
      starCols: 8,
      starRows: 8,
      dustCount: 42
    };
  }

  if (tier === 'medium') {
    return {
      tier: 'medium',
      isMobile,
      maxDpr: isMobile ? 1.35 : 1.5,
      antialias: true,
      tileW: 384,
      tileH: 768,
      anisotropy: 2,
      bevelSegments: 3,
      curveSegments: 10,
      usePhysicalGold: true,
      starCols: isMobile ? 10 : 12,
      starRows: 9,
      dustCount: 72
    };
  }

  return {
    tier: 'high',
    isMobile,
    maxDpr: 1.75,
    antialias: true,
    tileW: 512,
    tileH: 1024,
    anisotropy: 4,
    bevelSegments: 4,
    curveSegments: 14,
    usePhysicalGold: true,
    starCols: 15,
    starRows: 10,
    dustCount: 105
  };
}

export function createPoseBuffer() {
  return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
}

// Module-private reusable scratch poses (0 heap allocations per frame)
const _poseA = createPoseBuffer();
const _poseB = createPoseBuffer();

function computeFormation0(angle, isMobile, out) {
  const f0Angle = angle - 0.18;
  const f0Rx = isMobile ? 2.05 : 2.52;
  const f0Ry = isMobile ? 1.48 : 1.56;
  const cosA = Math.cos(f0Angle);
  const sinA = Math.sin(f0Angle);
  out.x = cosA * f0Rx;
  out.y = sinA * f0Ry;
  out.z = Math.sin(f0Angle - 0.85) * 0.88 + (cosA > 0 ? 0.32 : -0.22);
  out.rx = sinA * 0.72 + 0.20;
  out.ry = -cosA * 0.68 - 0.20;
  out.rz = f0Angle + Math.PI * 0.28;
  out.s = 0.95;
}

function computeFormation1(angle, isMobile, out) {
  const f1Angle = angle + Math.PI * 0.56;
  const f1Rx = isMobile ? 2.38 : 3.02;
  const f1Ry = isMobile ? 1.78 : 2.04;
  const cosA = Math.cos(f1Angle);
  const sinA = Math.sin(f1Angle);
  out.x = cosA * f1Rx;
  out.y = sinA * f1Ry;
  out.z = Math.cos(f1Angle * 2.0) * 0.85 + 0.38;
  out.rx = sinA * 0.52 - 0.14;
  out.ry = cosA * 0.62 + 0.22;
  out.rz = f1Angle + Math.PI * 0.52;
  out.s = 1.0;
}

function computeFormation2(centeredIdx, isMobile, out) {
  const arcAngle = centeredIdx * 0.24;
  const f2Radius = isMobile ? 4.4 : 5.4;
  const cosArc = Math.cos(arcAngle);
  const absIdx = Math.abs(centeredIdx);
  out.x = Math.sin(arcAngle) * f2Radius;
  out.y = (isMobile ? -1.42 : -1.52) + cosArc * 0.45 - absIdx * 0.08;
  out.z = -1.3 + (1 - cosArc) * 2.1;
  out.rx = -0.68 + absIdx * 0.03;
  out.ry = -arcAngle * 0.82;
  out.rz = -arcAngle * 0.26;
  out.s = 0.96;
}

function computeFormation3(angle, centeredIdx, isMobile, out) {
  const f3Angle = angle + Math.PI * 1.18;
  const f3R = isMobile ? 2.15 : 2.68;
  const cosA = Math.cos(f3Angle);
  const sinA = Math.sin(f3Angle);
  out.x = cosA * f3R;
  out.y = centeredIdx * (isMobile ? 0.24 : 0.28);
  out.z = sinA * f3R * 0.75 + 0.32;
  out.rx = 0.18 + sinA * 0.32;
  out.ry = -f3Angle + Math.PI * 0.5;
  out.rz = 0.25 + cosA * 0.22;
  out.s = 1.04;
}

function computeFormation4(angle, isMobile, out) {
  const f4Angle = angle + Math.PI * 1.62;
  const f4Rx = isMobile ? 2.75 : 3.78;
  const f4Ry = isMobile ? 2.15 : 2.52;
  const cosA = Math.cos(f4Angle);
  const sinA = Math.sin(f4Angle);
  out.x = cosA * f4Rx;
  out.y = sinA * f4Ry;
  out.z = -0.95 + Math.sin(f4Angle * 3) * 0.42;
  out.rx = sinA * 0.34;
  out.ry = -cosA * 0.46;
  out.rz = f4Angle + Math.PI * 0.5;
  out.s = 0.93;
}

function blendPoseInto(a, b, t, out) {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.rx = a.rx + (b.rx - a.rx) * t;
  out.ry = a.ry + (b.ry - a.ry) * t;
  out.rz = a.rz + (b.rz - a.rz) * t;
  out.s = a.s + (b.s - a.s) * t;
  return out;
}

/**
 * Zero-allocation sculptural pose evaluator: computes ONLY the 2 active formations
 * for the current scroll progress and writes directly into `outPose`.
 */
export function evaluateSlabPoseInto(index, progress, isMobile, outPose) {
  const p = Math.max(0, Math.min(1, progress));
  const frac = index / SLAB_COUNT;
  const angle = frac * Math.PI * 2;
  const centeredIdx = index - (SLAB_COUNT - 1) / 2;

  if (p <= 0.28) {
    computeFormation0(angle, isMobile, _poseA);
    computeFormation1(angle, isMobile, _poseB);
    return blendPoseInto(_poseA, _poseB, smoothstep(0.0, 0.28, p), outPose);
  }
  if (p <= 0.50) {
    computeFormation1(angle, isMobile, _poseA);
    computeFormation2(centeredIdx, isMobile, _poseB);
    return blendPoseInto(_poseA, _poseB, smoothstep(0.28, 0.50, p), outPose);
  }
  if (p <= 0.70) {
    computeFormation2(centeredIdx, isMobile, _poseA);
    computeFormation3(angle, centeredIdx, isMobile, _poseB);
    return blendPoseInto(_poseA, _poseB, smoothstep(0.50, 0.70, p), outPose);
  }
  if (p <= 0.87) {
    computeFormation3(angle, centeredIdx, isMobile, _poseA);
    computeFormation4(angle, isMobile, _poseB);
    return blendPoseInto(_poseA, _poseB, smoothstep(0.70, 0.87, p), outPose);
  }

  computeFormation4(angle, isMobile, _poseA);
  const exitT = smoothstep(0.87, 1.0, p);
  outPose.x = _poseA.x * (1 + exitT * 0.14);
  outPose.y = _poseA.y + exitT * 1.1;
  outPose.z = _poseA.z - exitT * 1.6;
  outPose.rx = _poseA.rx - exitT * 0.22;
  outPose.ry = _poseA.ry + exitT * 0.25;
  outPose.rz = _poseA.rz + exitT * 0.18;
  outPose.s = _poseA.s * (1 - exitT * 0.12);
  return outPose;
}
