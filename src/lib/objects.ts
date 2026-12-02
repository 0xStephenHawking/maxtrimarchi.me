import ballUrl from '@assets/ball.svg'
import bananaUrl from '@assets/banana.svg'

export type ObjectId = 'ball' | 'banana'

/** Flat [x,y,...] points in unit space (−1…1), origin at sprite center. */
export type ConvexPiece = number[]

export type ObjectShape =
  | { kind: 'ball' }
  | { kind: 'convex'; pieces: ConvexPiece[] }

export interface GameObject {
  id: ObjectId
  label: string
  spriteUrl: string
  /** 2D density for Rapier colliders. */
  density: number
  /**
   * Occupied area as a fraction of the bounding disk πr².
   * Used for fill-ratio / explosion triggering.
   */
  areaFactor: number
  shape: ObjectShape
}

/** 2D density giving a 0.43 kg ball at the reference radius 0.11 m. */
const BALL_DENSITY = 0.43 / (Math.PI * 0.11 * 0.11)

/**
 * Matches the user banana SVG: stem top-left, sweep down then right.
 * Three convex segments keep the upper-right hollow empty.
 */
const BANANA_PIECES: ConvexPiece[] = [
  // Stem / upper tip
  [-0.6, -0.9, -0.2, -0.9, -0.1, -0.55, -0.3, -0.4, -0.55, -0.5, -0.7, -0.7],
  // Left mid body
  [-0.7, -0.55, -0.3, -0.4, -0.15, 0.05, -0.1, 0.35, -0.4, 0.45, -0.8, 0.2, -0.85, -0.15],
  // Bottom sweep to right tip
  [-0.4, 0.45, -0.1, 0.35, 0.25, 0.4, 0.55, 0.45, 0.8, 0.5, 0.9, 0.65, 0.55, 0.85, 0.1, 0.9, -0.2, 0.75],
]

export const OBJECTS: Record<ObjectId, GameObject> = {
  ball: {
    id: 'ball',
    label: 'Ball',
    spriteUrl: ballUrl,
    density: BALL_DENSITY,
    areaFactor: 1,
    shape: { kind: 'ball' },
  },
  banana: {
    id: 'banana',
    label: 'Banana',
    spriteUrl: bananaUrl,
    // Lighter than a football — roughly half the mass for the same bounding disk.
    density: BALL_DENSITY * 0.45,
    // Thin crescent occupies less of the bounding disk.
    areaFactor: 0.4,
    shape: { kind: 'convex', pieces: BANANA_PIECES },
  },
}

export const OBJECT_LIST: GameObject[] = [OBJECTS.ball, OBJECTS.banana]

export const DEFAULT_OBJECT_ID: ObjectId = 'ball'
