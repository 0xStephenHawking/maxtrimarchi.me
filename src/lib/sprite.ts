import type { ObjectId } from './objects'
import { OBJECTS } from './objects'

/**
 * Rasterizes object artwork once per (id, device-pixel diameter) so drawing
 * stays a cheap `drawImage` per frame. Smoothing is off so pixel art stays crisp.
 */
export class SpriteCache {
  private images = new Map<ObjectId, HTMLImageElement>()
  private sprites = new Map<string, HTMLCanvasElement>()
  private loading = new Map<ObjectId, Promise<void>>()

  static async create(initial: ObjectId = 'ball'): Promise<SpriteCache> {
    const cache = new SpriteCache()
    await cache.ensure(initial)
    return cache
  }

  ensure(id: ObjectId): Promise<void> {
    if (this.images.has(id)) return Promise.resolve()
    let pending = this.loading.get(id)
    if (pending) return pending
    pending = this.load(id)
    this.loading.set(id, pending)
    return pending
  }

  private async load(id: ObjectId): Promise<void> {
    const image = new Image()
    image.decoding = 'async'
    image.src = OBJECTS[id].spriteUrl
    await image.decode()
    this.images.set(id, image)
    this.loading.delete(id)
  }

  ready(id: ObjectId): boolean {
    return this.images.has(id)
  }

  sprite(id: ObjectId, diameterDevicePx: number): HTMLCanvasElement | null {
    const image = this.images.get(id)
    if (!image) return null
    const size = Math.max(1, Math.round(diameterDevicePx))
    const key = `${id}:${size}`
    let canvas = this.sprites.get(key)
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(image, 0, 0, size, size)
      this.sprites.set(key, canvas)
    }
    return canvas
  }

  clear() {
    this.sprites.clear()
  }
}
