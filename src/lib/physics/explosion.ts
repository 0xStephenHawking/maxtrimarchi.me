import type RAPIER_NS from '@dimforge/rapier2d-compat'
import { POP_DURATION, SHARDS_PER_OBJECT, SHOCKWAVE_DURATION } from './constants'
import type { Body, PendingPop, Pop, Shard } from './types'

export function createExplosionPending(bodies: Body[]): PendingPop[] {
  let cx = 0
  let cy = 0
  for (const item of bodies) {
    cx += item.x
    cy += item.y
  }
  cx /= bodies.length
  cy /= bodies.length

  let maxDist = 0
  const dists = bodies.map((item) => {
    const d = Math.hypot(item.x - cx, item.y - cy)
    maxDist = Math.max(maxDist, d)
    return d
  })

  const pending = bodies.map((item, i) => {
    const d = dists[i] || 1e-6
    const nx = (item.x - cx) / d
    const ny = (item.y - cy) / d
    const speed = 2 + Math.random() * 3
    const mass = item.body.mass()
    item.body.applyImpulse({ x: nx * speed * mass, y: (ny * speed - 1.5) * mass }, true)
    item.body.applyTorqueImpulse((Math.random() - 0.5) * mass * 0.05, true)
    return { item, delay: (dists[i] / (maxDist || 1)) * SHOCKWAVE_DURATION * 0.8 + Math.random() * 0.1 }
  })
  pending.sort((a, b) => a.delay - b.delay)
  return pending
}

export function popBody(
  world: RAPIER_NS.World,
  item: Body,
  pops: Pop[],
  shards: Shard[],
) {
  const v = item.body.linvel()
  world.removeRigidBody(item.body)
  pops.push({
    x: item.x,
    y: item.y,
    angle: item.angle,
    radius: item.radius,
    objectId: item.objectId,
    t: 0,
  })

  for (let i = 0; i < SHARDS_PER_OBJECT; i++) {
    const a = (i / SHARDS_PER_OBJECT) * Math.PI * 2 + Math.random() * 0.6
    const speed = 2 + Math.random() * 3.5
    const maxLife = 0.5 + Math.random() * 0.45
    shards.push({
      x: item.x + Math.cos(a) * item.radius * 0.5,
      y: item.y + Math.sin(a) * item.radius * 0.5,
      vx: v.x * 0.5 + Math.cos(a) * speed,
      vy: v.y * 0.5 + Math.sin(a) * speed,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 20,
      size: item.radius * (0.25 + Math.random() * 0.2),
      life: maxLife,
      maxLife,
      dark: i % 3 === 0,
    })
  }
}

export function advanceExplosionState(
  world: RAPIER_NS.World,
  explosion: { elapsed: number; pending: PendingPop[] },
  dt: number,
  bodies: Body[],
  pops: Pop[],
  shards: Shard[],
): { bodies: Body[]; filledArea: number; done: boolean } {
  explosion.elapsed += dt

  let popped = 0
  while (popped < explosion.pending.length && explosion.pending[popped].delay <= explosion.elapsed) {
    popBody(world, explosion.pending[popped].item, pops, shards)
    popped++
  }

  let nextBodies = bodies
  if (popped) {
    explosion.pending.splice(0, popped)
    const remaining = new Set(explosion.pending.map((p) => p.item))
    nextBodies = bodies.filter((b) => remaining.has(b))
  }

  if (!explosion.pending.length) {
    return { bodies: [], filledArea: 0, done: true }
  }
  return { bodies: nextBodies, filledArea: -1, done: false }
}

export function advanceEffects(
  pops: Pop[],
  shards: Shard[],
  dt: number,
  gravityX: number,
  gravityY: number,
): { pops: Pop[]; shards: Shard[] } {
  for (const pop of pops) pop.t += dt / POP_DURATION
  const nextPops = pops.filter((p) => p.t < 1)

  const drag = Math.exp(-1.5 * dt)
  for (const s of shards) {
    s.vx = (s.vx + gravityX * dt) * drag
    s.vy = (s.vy + gravityY * dt) * drag
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.angle += s.spin * dt
    s.life -= dt
  }
  return { pops: nextPops, shards: shards.filter((s) => s.life > 0) }
}
