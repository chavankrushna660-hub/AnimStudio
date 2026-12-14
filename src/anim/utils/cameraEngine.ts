import { CameraEasing, CameraKeyframe, EvaluatedCamera } from '../types';

function applyEasing(t: number, easing: CameraEasing): number {
  const c = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeIn':
      return c * c * c;
    case 'easeOut':
      return 1 - Math.pow(1 - c, 3);
    case 'easeInOut':
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (c < 1 / d1) return n1 * c * c;
      if (c < 2 / d1) {
        const u = c - 1.5 / d1;
        return n1 * u * u + 0.75;
      }
      if (c < 2.5 / d1) {
        const u = c - 2.25 / d1;
        return n1 * u * u + 0.9375;
      }
      const u = c - 2.625 / d1;
      return n1 * u * u + 0.984375;
    }
    case 'linear':
    default:
      return c;
  }
}

export function createDefaultCameraKeyframe(frameIndex: number, artboardW: number, artboardH: number): CameraKeyframe {
  return {
    frameIndex,
    x: artboardW * 0.5,
    y: artboardH * 0.5,
    zoom: 1,
    rotation: 0,
    shakeIntensity: 0,
    shakeFrequency: 12,
    easing: 'easeInOut',
  };
}

/**
 * Evaluates smooth keyframed 2D camera state + deterministic multi-octave trauma shake
 */
export function evaluateCameraAtFrame(
  keyframes: CameraKeyframe[],
  frameIndex: number,
  fps: number,
  artboardW: number,
  artboardH: number
): EvaluatedCamera {
  if (!keyframes || keyframes.length === 0) {
    return {
      x: artboardW * 0.5,
      y: artboardH * 0.5,
      zoom: 1,
      rotation: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
      shakeRotation: 0,
    };
  }

  const sorted = [...keyframes].sort((a, b) => a.frameIndex - b.frameIndex);

  let kA = sorted[0];
  let kB = sorted[sorted.length - 1];
  let rawT = 0;

  if (frameIndex <= sorted[0].frameIndex) {
    kA = sorted[0];
    kB = sorted[0];
    rawT = 0;
  } else if (frameIndex >= sorted[sorted.length - 1].frameIndex) {
    kA = sorted[sorted.length - 1];
    kB = sorted[sorted.length - 1];
    rawT = 1;
  } else {
    for (let i = 0; i < sorted.length - 1; i++) {
      if (frameIndex >= sorted[i].frameIndex && frameIndex <= sorted[i + 1].frameIndex) {
        kA = sorted[i];
        kB = sorted[i + 1];
        const span = Math.max(1, kB.frameIndex - kA.frameIndex);
        rawT = (frameIndex - kA.frameIndex) / span;
        break;
      }
    }
  }

  const t = applyEasing(rawT, kA.easing || 'easeInOut');
  const lerp = (a: number, b: number) => a + (b - a) * t;

  const x = lerp(kA.x, kB.x);
  const y = lerp(kA.y, kB.y);
  const zoom = Math.max(0.1, lerp(kA.zoom, kB.zoom));
  const rotation = lerp(kA.rotation, kB.rotation);
  const shakeIntensity = lerp(kA.shakeIntensity, kB.shakeIntensity);
  const shakeFreq = lerp(kA.shakeFrequency, kB.shakeFrequency);

  // Deterministic procedural multi-frequency shake so playback & export match identically
  let shakeOffsetX = 0;
  let shakeOffsetY = 0;
  let shakeRotation = 0;
  if (shakeIntensity > 0.01) {
    const timeSec = frameIndex / Math.max(1, fps);
    const f = Math.max(1, shakeFreq);
    const nX = Math.sin(timeSec * f * 6.283 + 1.1) * 0.65 + Math.sin(timeSec * f * 13.7 + 4.2) * 0.35;
    const nY = Math.cos(timeSec * f * 5.712 + 2.7) * 0.65 + Math.cos(timeSec * f * 11.9 + 0.8) * 0.35;
    const nR = Math.sin(timeSec * f * 4.31 + 3.5);
    shakeOffsetX = nX * shakeIntensity;
    shakeOffsetY = nY * shakeIntensity;
    shakeRotation = nR * (shakeIntensity * 0.08);
  }

  return {
    x,
    y,
    zoom,
    rotation,
    shakeOffsetX,
    shakeOffsetY,
    shakeRotation,
  };
}
