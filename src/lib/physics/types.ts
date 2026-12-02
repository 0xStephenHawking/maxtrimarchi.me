import type RAPIER_NS from '@dimforge/rapier2d-compat'
import type { ObjectId } from '@lib/objects'

export type Rapier = typeof RAPIER_NS

export interface StrokePoint {
  x: number
  y: number
}

export interface UserStroke {
  points: StrokePoint[]
  body: RAPIER_NS.RigidBody
  segments: number
}

export interface Body {
  body: RAPIER_NS.RigidBody
  objectId: ObjectId
  /** Bounding-circle radius used for walls, makeRoom, and drawing size. */
  radius: number
  x: number
  y: number
  angle: number
  prevX: number
  prevY: number
  prevAngle: number
}

export interface Pop {
  x: number
  y: number
  angle: number
  radius: number
  objectId: ObjectId
  t: number
}

export interface Shard {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  spin: number
  size: number
  life: number
  maxLife: number
  dark: boolean
}

export interface PendingPop {
  item: Body
  delay: number
}
