export function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max)
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function lerpAngle(a: number, b: number, t: number) {
  let delta = b - a
  if (delta > Math.PI) delta -= Math.PI * 2
  else if (delta < -Math.PI) delta += Math.PI * 2
  return a + delta * t
}
