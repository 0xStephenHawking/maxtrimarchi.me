import type RAPIER_NS from '@dimforge/rapier2d-compat'
import { MAX_USER_SEGMENTS, MIN_STROKE_LENGTH, USER_WALL_RADIUS } from './constants'
import type { Body, Rapier, StrokePoint, UserStroke } from './types'

export function buildStroke(
  R: Rapier,
  world: RAPIER_NS.World,
  pointsPx: StrokePoint[],
  scale: number,
  userSegmentCount: number,
): { stroke: UserStroke; segments: number } | null {
  if (pointsPx.length < 2 || userSegmentCount >= MAX_USER_SEGMENTS) return null

  const points: StrokePoint[] = []
  let totalLen = 0
  for (const p of pointsPx) {
    const point = { x: p.x / scale, y: p.y / scale }
    if (points.length) {
      const prev = points[points.length - 1]
      totalLen += Math.hypot(point.x - prev.x, point.y - prev.y)
    }
    points.push(point)
  }
  if (totalLen < MIN_STROKE_LENGTH) return null

  const body = world.createRigidBody(R.RigidBodyDesc.fixed())
  let segments = 0

  for (let i = 1; i < points.length; i++) {
    if (userSegmentCount + segments >= MAX_USER_SEGMENTS) break
    const a = points[i - 1]
    const b = points[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 1e-4) continue

    const halfHeight = Math.max(len / 2 - USER_WALL_RADIUS, 1e-4)
    const angle = Math.atan2(dy, dx) - Math.PI / 2
    world.createCollider(
      R.ColliderDesc.capsule(halfHeight, USER_WALL_RADIUS)
        .setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2)
        .setRotation(angle)
        .setRestitution(0.4)
        .setFriction(0.7),
      body,
    )
    segments++
  }

  if (!segments) {
    world.removeRigidBody(body)
    return null
  }

  return { stroke: { points, body, segments }, segments }
}

export function removeUserWalls(world: RAPIER_NS.World, userWalls: UserStroke[]) {
  for (const stroke of userWalls) world.removeRigidBody(stroke.body)
}

export function wakeBodies(bodies: Body[]) {
  for (const item of bodies) item.body.wakeUp()
}
