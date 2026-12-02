import type RAPIER_NS from '@dimforge/rapier2d-compat'
import { clamp } from '@lib/math'
import { OBJECTS, type ObjectId, type ObjectShape } from '@lib/objects'
import {
  FILL_RATIO,
  GRAVITY,
  MAX_OBJECTS,
  MAX_STEPS_PER_FRAME,
  OBJECT_RADIUS_MAX,
  OBJECT_RADIUS_MIN,
  STEP,
  WALL_THICKNESS,
} from './constants'
import { advanceEffects, advanceExplosionState, createExplosionPending } from './explosion'
import { buildStroke, removeUserWalls, wakeBodies } from './strokes'
import type { Body, PendingPop, Pop, Rapier, Shard, StrokePoint, UserStroke } from './types'

export type { Rapier, StrokePoint, Body, Pop, Shard } from './types'

/**
 * Simulation in meters with y pointing down, so screen coordinates map
 * directly through `scale` (pixels per meter).
 */
export class Physics {
  readonly scale: number
  width = 0
  height = 0

  bodies: Body[] = []
  pops: Pop[] = []
  shards: Shard[] = []

  private R: Rapier
  private world: RAPIER_NS.World
  private walls: RAPIER_NS.RigidBody | null = null
  private userWalls: UserStroke[] = []
  private userSegmentCount = 0
  private accumulator = 0
  private filledArea = 0
  private gravityX = 0
  private gravityY = GRAVITY
  private explosion: { elapsed: number; pending: PendingPop[] } | null = null
  private scratch = { x: 0, y: 0 }
  private activeObjectId: ObjectId = 'ball'

  constructor(R: Rapier, widthPx: number, heightPx: number) {
    this.R = R
    this.scale = Math.min(widthPx, heightPx) / 4
    this.world = new R.World({ x: 0, y: GRAVITY })
    this.world.timestep = STEP
    this.resize(widthPx, heightPx)
  }

  get exploding(): boolean {
    return this.explosion !== null
  }

  /** Interpolation factor between the last two physics steps. */
  get alpha(): number {
    return this.accumulator / STEP
  }

  get activeObject(): ObjectId {
    return this.activeObjectId
  }

  setActiveObject(id: ObjectId) {
    this.activeObjectId = id
  }

  /** Committed user-drawn wall polylines in meters (for rendering). */
  get userStrokes(): readonly StrokePoint[][] {
    return this.userWalls.map((stroke) => stroke.points)
  }

  /**
   * Adds a fixed wall stroke from pixel coordinates. No-op for short strokes
   * or when the segment budget is exhausted.
   */
  addStroke(pointsPx: StrokePoint[]) {
    if (this.explosion) return
    const built = buildStroke(this.R, this.world, pointsPx, this.scale, this.userSegmentCount)
    if (!built) return
    this.userWalls.push(built.stroke)
    this.userSegmentCount += built.segments
    wakeBodies(this.bodies)
  }

  clearUserWalls() {
    removeUserWalls(this.world, this.userWalls)
    this.userWalls = []
    this.userSegmentCount = 0
  }

  /** Instantly removes all dynamic bodies and FX; leaves user walls intact. */
  clearBodies() {
    this.explosion = null
    for (const item of this.bodies) this.world.removeRigidBody(item.body)
    this.bodies = []
    this.filledArea = 0
    this.pops = []
    this.shards = []
  }

  resize(widthPx: number, heightPx: number) {
    this.width = widthPx / this.scale
    this.height = heightPx / this.scale

    if (this.walls) this.world.removeRigidBody(this.walls)
    const { R, width: w, height: h } = this
    const t = WALL_THICKNESS
    this.walls = this.world.createRigidBody(R.RigidBodyDesc.fixed())
    const sides: [number, number, number, number][] = [
      [w / 2, h + t, w / 2 + t, t],
      [w / 2, -t, w / 2 + t, t],
      [-t, h / 2, t, h / 2 + t],
      [w + t, h / 2, t, h / 2 + t],
    ]
    for (const [x, y, hx, hy] of sides) {
      this.world.createCollider(
        R.ColliderDesc.cuboid(hx, hy).setTranslation(x, y).setRestitution(0.4).setFriction(0.7),
        this.walls,
      )
    }

    for (const item of this.bodies) {
      const p = item.body.translation()
      const x = clamp(p.x, item.radius, w - item.radius)
      const y = clamp(p.y, item.radius, h - item.radius)
      if (x !== p.x || y !== p.y) item.body.setTranslation({ x, y }, true)
    }
  }

  /** Direction in screen space; magnitude 1 means full Earth gravity. */
  setGravity(x: number, y: number) {
    this.gravityX = x * GRAVITY
    this.gravityY = y * GRAVITY
    this.world.gravity = { x: this.gravityX, y: this.gravityY }
    wakeBodies(this.bodies)
  }

  /** Spawns the active object at the pointer, pushing aside whatever is already there. */
  spawn(xPx: number, yPx: number) {
    if (this.explosion) return
    const radius = OBJECT_RADIUS_MIN + Math.random() * (OBJECT_RADIUS_MAX - OBJECT_RADIUS_MIN)
    const x = clamp(xPx / this.scale, radius, this.width - radius)
    const y = clamp(yPx / this.scale, radius, this.height - radius)
    this.makeRoom(x, y, radius)
    this.createBody(this.activeObjectId, x, y, radius)
  }

  /**
   * Replaces every body in the scene with `id`, keeping pose, velocities, and
   * bounding radius so the swap does not introduce new overlaps.
   */
  replaceAll(id: ObjectId) {
    this.activeObjectId = id
    if (this.explosion || this.bodies.length === 0) return

    const snapshots = this.bodies.map((item) => {
      const p = item.body.translation()
      const v = item.body.linvel()
      return {
        x: p.x,
        y: p.y,
        angle: item.body.rotation(),
        vx: v.x,
        vy: v.y,
        angvel: item.body.angvel(),
        radius: item.radius,
      }
    })

    for (const item of this.bodies) this.world.removeRigidBody(item.body)
    this.bodies = []
    this.filledArea = 0

    for (const snap of snapshots) {
      this.createBody(id, snap.x, snap.y, snap.radius, {
        angle: snap.angle,
        vx: snap.vx,
        vy: snap.vy,
        angvel: snap.angvel,
      })
    }
  }

  update(dt: number) {
    this.accumulator += Math.min(dt, STEP * MAX_STEPS_PER_FRAME)
    while (this.accumulator >= STEP) {
      this.world.step()
      this.syncBodies()
      this.accumulator -= STEP
    }

    if (!this.explosion && this.isFull()) this.startExplosion()
    if (this.explosion) this.advanceExplosion(dt)
    const fx = advanceEffects(this.pops, this.shards, dt, this.gravityX, this.gravityY)
    this.pops = fx.pops
    this.shards = fx.shards
  }

  dispose() {
    this.userWalls = []
    this.userSegmentCount = 0
    this.world.free()
    this.bodies = []
    this.pops = []
    this.shards = []
  }

  /** Slides overlapping bodies out of the spawn circle and gives them an outward shove. */
  private makeRoom(x: number, y: number, radius: number) {
    const shape = new this.R.Ball(radius)
    const hits: { body: RAPIER_NS.RigidBody; radius: number; x: number; y: number }[] = []
    const point = { x: 0, y: 0 }
    this.world.intersectionsWithShape({ x, y }, 0, shape, (collider) => {
      const body = collider.parent()
      if (!body || !body.isDynamic()) return true
      const item = this.bodies.find((b) => b.body === body)
      if (!item) return true
      body.translation(point)
      hits.push({ body, radius: item.radius, x: point.x, y: point.y })
      return true
    })

    // Deduplicate: compound colliders can report the same body more than once.
    const seen = new Set<RAPIER_NS.RigidBody>()
    for (const hit of hits) {
      if (seen.has(hit.body)) continue
      seen.add(hit.body)

      let dx = hit.x - x
      let dy = hit.y - y
      let dist = Math.hypot(dx, dy)
      if (dist < 1e-4) {
        const g = Math.hypot(this.gravityX, this.gravityY) || 1
        dx = -this.gravityY / g
        dy = this.gravityX / g
        dist = 1
      }
      const nx = dx / dist
      const ny = dy / dist
      const gap = radius + hit.radius - dist
      if (gap <= 0) continue
      const px = hit.x + nx * (gap + 0.004)
      const py = hit.y + ny * (gap + 0.004)
      hit.body.setTranslation({ x: px, y: py }, true)
      const speed = 0.8 + gap * 6
      const v = hit.body.linvel()
      hit.body.setLinvel({ x: v.x + nx * speed, y: v.y + ny * speed }, true)

      const item = this.bodies.find((b) => b.body === hit.body)
      if (item) {
        item.x = item.prevX = px
        item.y = item.prevY = py
      }
    }
  }

  private createBody(
    objectId: ObjectId,
    x: number,
    y: number,
    radius: number,
    motion?: { angle: number; vx: number; vy: number; angvel: number },
  ) {
    const { R } = this
    const def = OBJECTS[objectId]
    const rotation = motion?.angle ?? Math.random() * Math.PI * 2
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y)
        .setRotation(rotation)
        .setLinvel(motion?.vx ?? (Math.random() - 0.5) * 1.2, motion?.vy ?? (Math.random() - 0.5) * 1.2)
        .setAngvel(motion?.angvel ?? (Math.random() - 0.5) * 6)
        .setLinearDamping(0.05)
        .setAngularDamping(0.25),
    )
    this.attachColliders(body, def.shape, radius, def.density)
    this.bodies.push({
      body,
      objectId,
      radius,
      x,
      y,
      angle: rotation,
      prevX: x,
      prevY: y,
      prevAngle: rotation,
    })
    this.filledArea += Math.PI * radius * radius * def.areaFactor
  }

  private attachColliders(
    body: RAPIER_NS.RigidBody,
    shape: ObjectShape,
    radius: number,
    density: number,
  ) {
    const { R } = this
    if (shape.kind === 'ball') {
      this.world.createCollider(
        R.ColliderDesc.ball(radius).setDensity(density).setRestitution(0.6).setFriction(0.5),
        body,
      )
      return
    }

    for (const piece of shape.pieces) {
      const points = new Float32Array(piece.length)
      for (let i = 0; i < piece.length; i++) points[i] = piece[i] * radius
      const desc = R.ColliderDesc.convexHull(points)
      if (!desc) continue
      this.world.createCollider(desc.setDensity(density).setRestitution(0.35).setFriction(0.65), body)
    }
  }

  private syncBodies() {
    const p = this.scratch
    for (const item of this.bodies) {
      item.body.translation(p)
      item.prevX = item.x
      item.prevY = item.y
      item.prevAngle = item.angle
      item.x = p.x
      item.y = p.y
      item.angle = item.body.rotation()
    }
  }

  private isFull(): boolean {
    return this.bodies.length >= MAX_OBJECTS || this.filledArea >= this.width * this.height * FILL_RATIO
  }

  private startExplosion() {
    this.clearUserWalls()
    this.explosion = { elapsed: 0, pending: createExplosionPending(this.bodies) }
  }

  private advanceExplosion(dt: number) {
    const explosion = this.explosion!
    const result = advanceExplosionState(
      this.world,
      explosion,
      dt,
      this.bodies,
      this.pops,
      this.shards,
    )
    this.bodies = result.bodies
    if (result.done) {
      this.explosion = null
      this.filledArea = 0
    }
  }
}

export async function loadRapier(): Promise<Rapier> {
  if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') {
    throw new Error('WebAssembly is not available')
  }
  const { default: R } = await import('@dimforge/rapier2d-compat')
  await R.init()
  return R
}
