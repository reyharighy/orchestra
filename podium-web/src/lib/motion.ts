export const MOTION_EASE = [0.4, 0, 0.2, 1] as const;

export const MOTION_MS = 160;

export function motionTransition(reduceMotion: boolean | null) {
  return {
    duration: reduceMotion ? 0 : MOTION_MS / 1000,
    ease: MOTION_EASE,
  };
}

export function enterShift(reduceMotion: boolean | null) {
  if (reduceMotion) {
    return false as const;
  }

  return { opacity: 0, y: 8 };
}
