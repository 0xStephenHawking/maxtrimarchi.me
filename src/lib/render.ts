import { lerp, lerpAngle } from './math'
import type { ObjectId } from './objects'
import type { Physics, StrokePoint } from './physics'
import type { SpriteCache } from './sprite'

export interface DrawSceneInput {
  ctx: CanvasRenderingContext2D
  physics: Physics
  sprites: SpriteCache
  dpr: number
  currentStroke: StrokePoint[] | null
}

export function drawScene({ ctx, physics, sprites, dpr, currentStroke }: DrawSceneInput) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  const s = physics.scale
  const alpha = physics.alpha

  drawStrokes(ctx, physics, dpr, currentStroke, s)

  for (const body of physics.bodies) {
    const x = lerp(body.prevX, body.x, alpha) * s
    const y = lerp(body.prevY, body.y, alpha) * s
    const angle = lerpAngle(body.prevAngle, body.angle, alpha)
    drawBody(ctx, sprites, dpr, body.objectId, x, y, angle, body.radius * s)
  }

  for (const pop of physics.pops) {
    ctx.globalAlpha = 1 - pop.t
    drawBody(
      ctx,
      sprites,
      dpr,
      pop.objectId,
      pop.x * s,
      pop.y * s,
      pop.angle,
      pop.radius * s * (1 + 0.45 * pop.t),
    )
  }

  for (const shard of physics.shards) {
    const size = shard.size * s
    const cos = Math.cos(shard.angle) * dpr
    const sin = Math.sin(shard.angle) * dpr
    ctx.setTransform(cos, sin, -sin, cos, shard.x * s * dpr, shard.y * s * dpr)
    ctx.globalAlpha = Math.min(1, (shard.life / shard.maxLife) * 1.5)
    ctx.fillStyle = shard.dark ? '#16181c' : '#f7f7f5'
    ctx.beginPath()
    ctx.moveTo(size, 0)
    ctx.lineTo(-size * 0.6, size * 0.7)
    ctx.lineTo(-size * 0.4, -size * 0.8)
    ctx.closePath()
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawStrokes(
  ctx: CanvasRenderingContext2D,
  physics: Physics,
  dpr: number,
  currentStroke: StrokePoint[] | null,
  scale: number,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (const stroke of physics.userStrokes) {
    paintStroke(ctx, stroke, scale)
  }

  if (currentStroke && currentStroke.length >= 2) paintStroke(ctx, currentStroke, 1)
}

function paintStroke(
  ctx: CanvasRenderingContext2D,
  points: readonly StrokePoint[],
  scale: number,
) {
  // Dark rim + light core so walls read solid on the dark canvas.
  ctx.lineWidth = 12
  ctx.strokeStyle = '#9a968c'
  strokePath(ctx, points, scale)
  ctx.lineWidth = 8
  ctx.strokeStyle = '#e8e4da'
  strokePath(ctx, points, scale)
}

function strokePath(
  ctx: CanvasRenderingContext2D,
  points: readonly StrokePoint[],
  scale: number,
) {
  if (points.length < 2) return
  ctx.beginPath()
  ctx.moveTo(points[0].x * scale, points[0].y * scale)
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x * scale, points[i].y * scale)
  }
  ctx.stroke()
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  sprites: SpriteCache,
  dpr: number,
  objectId: ObjectId,
  x: number,
  y: number,
  angle: number,
  r: number,
) {
  const d = r * 2 * dpr
  const sprite = sprites.sprite(objectId, d)
  if (!sprite) return
  const cos = Math.cos(angle) * dpr
  const sin = Math.sin(angle) * dpr
  ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sprite, -r, -r, r * 2, r * 2)
}
