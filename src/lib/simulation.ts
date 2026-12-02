import type { Attachment } from 'svelte/attachments'
import type { Gravity } from './gravity'
import { DEFAULT_OBJECT_ID, type ObjectId } from './objects'
import { Physics, type Rapier, type StrokePoint } from './physics'
import { drawScene } from './render'
import { SpriteCache } from './sprite'

export interface SimState {
  physics: Physics | null
  sprites: SpriteCache | null
  activeObjectId: ObjectId | null
  menuOpen: boolean
  spawnRate: number
  drawing: boolean
  currentStroke: StrokePoint[] | null
}

export interface PointerState {
  active: boolean
  x: number
  y: number
}

export interface SimulationOptions {
  rapier: Rapier
  sim: SimState
  gravity: Gravity
  pointer: PointerState
  isFocused: () => boolean
  onCancelStroke: () => void
}

export function createSimulation({
  rapier,
  sim,
  gravity,
  pointer,
  isFocused,
  onCancelStroke,
}: SimulationOptions): Attachment<HTMLCanvasElement> {
  return (canvas) => {
    const ctx = canvas.getContext('2d')!
    let width = canvas.clientWidth || window.innerWidth
    let height = canvas.clientHeight || window.innerHeight
    let dpr = window.devicePixelRatio || 1

    const physics = new Physics(rapier, width, height)
    if (sim.activeObjectId) physics.setActiveObject(sim.activeObjectId)
    sim.physics = physics

    let sprites: SpriteCache | null = null
    let disposed = false
    SpriteCache.create(DEFAULT_OBJECT_ID).then((loaded) => {
      if (disposed) return
      sprites = loaded
      sim.sprites = loaded
      if (sim.activeObjectId) void loaded.ensure(sim.activeObjectId)
    })

    gravity.enable()

    function resize() {
      width = canvas.clientWidth
      height = canvas.clientHeight
      const nextDpr = window.devicePixelRatio || 1
      if (nextDpr !== dpr) {
        dpr = nextDpr
        sprites?.clear()
      }
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      physics.resize(width, height)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let spawnBudget = 0
    let last = performance.now()
    let frame = requestAnimationFrame(tick)

    function tick(now: number) {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now

      if (gravity.update()) physics.setGravity(gravity.x, gravity.y)

      if (sim.drawing && physics.exploding) onCancelStroke()

      if (
        isFocused() &&
        pointer.active &&
        sim.activeObjectId &&
        !sim.drawing &&
        !physics.exploding &&
        !sim.menuOpen
      ) {
        physics.setActiveObject(sim.activeObjectId)
        spawnBudget += dt * sim.spawnRate
        while (spawnBudget >= 1) {
          physics.spawn(pointer.x, pointer.y)
          spawnBudget -= 1
        }
      } else {
        spawnBudget = 0
      }

      physics.update(dt)
      if (sprites) {
        drawScene({
          ctx,
          physics,
          sprites,
          dpr,
          currentStroke: sim.currentStroke,
        })
      }
      frame = requestAnimationFrame(tick)
    }

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      gravity.dispose()
      physics.dispose()
      if (sim.physics === physics) sim.physics = null
      if (sim.sprites === sprites) sim.sprites = null
    }
  }
}
