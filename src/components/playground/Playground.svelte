<script lang="ts">
  import ContextMenu from '@components/menu/ContextMenu.svelte'
  import eraserIcon from '@assets/eraser.svg'
  import { Gravity } from '@lib/gravity'
  import { DEFAULT_OBJECT_ID, OBJECT_LIST, type ObjectId } from '@lib/objects'
  import type { Physics, Rapier, StrokePoint } from '@lib/physics'
  import { createSimulation, type SimState } from '@lib/simulation'
  import type { SpriteCache } from '@lib/sprite'

  let { rapier }: { rapier: Rapier } = $props()

  let activeObjectId = $state<ObjectId | null>(DEFAULT_OBJECT_ID)
  let lastObjectId = $state<ObjectId>(DEFAULT_OBJECT_ID)
  let menu = $state<{ x: number; y: number } | null>(null)

  const menuActions = $derived([
    {
      id: 'clear-items',
      label: 'clear items',
      iconUrl: OBJECT_LIST.find((o) => o.id === (activeObjectId ?? lastObjectId))?.spriteUrl,
      iconStrike: true,
    },
    { id: 'clear-drawing', label: 'clear drawing', iconUrl: eraserIcon },
  ])
  let rateHud = $state<{
    x: number
    y: number
    progress: number
    visible: boolean
  } | null>(null)

  const MIN_SPAWN_RATE = 3
  const MAX_SPAWN_RATE = MIN_SPAWN_RATE * 2 // interval at 50% of default
  const SPAWN_RATE_STEP = 0.25
  const RATE_HUD_OFFSET_X = 18
  const RATE_HUD_HIDE_MS = 700
  const RATE_HUD_FADE_MS = 200
  const STROKE_SAMPLE_PX = 6

  const pointer = { active: false, x: 0, y: 0 }
  const gravity = new Gravity()
  let focused = document.hasFocus() && document.visibilityState === 'visible'
  let hideRateHudTimer: ReturnType<typeof setTimeout> | null = null
  let removeRateHudTimer: ReturnType<typeof setTimeout> | null = null

  const sim: SimState = {
    physics: null as Physics | null,
    sprites: null as SpriteCache | null,
    activeObjectId: DEFAULT_OBJECT_ID as ObjectId | null,
    menuOpen: false,
    spawnRate: MIN_SPAWN_RATE,
    drawing: false,
    currentStroke: null as StrokePoint[] | null,
  }

  $effect(() => {
    const id = activeObjectId
    sim.activeObjectId = id
    if (id) {
      sim.physics?.setActiveObject(id)
      void sim.sprites?.ensure(id)
    }
  })

  $effect(() => {
    sim.menuOpen = menu !== null
  })

  $effect(() => () => {
    if (hideRateHudTimer) clearTimeout(hideRateHudTimer)
    if (removeRateHudTimer) clearTimeout(removeRateHudTimer)
  })

  function updateFocus() {
    focused = document.hasFocus() && document.visibilityState === 'visible'
    if (!focused) {
      cancelStroke()
      closeMenu()
      hideRateHud(true)
    }
  }

  function clearRateHudTimers() {
    if (hideRateHudTimer) {
      clearTimeout(hideRateHudTimer)
      hideRateHudTimer = null
    }
    if (removeRateHudTimer) {
      clearTimeout(removeRateHudTimer)
      removeRateHudTimer = null
    }
  }

  function hideRateHud(immediate = false) {
    clearRateHudTimers()
    if (!rateHud) return
    if (immediate) {
      rateHud = null
      return
    }
    rateHud = { ...rateHud, visible: false }
    removeRateHudTimer = setTimeout(() => {
      rateHud = null
      removeRateHudTimer = null
    }, RATE_HUD_FADE_MS)
  }

  function showRateHud(x: number, y: number) {
    const range = MAX_SPAWN_RATE - MIN_SPAWN_RATE
    const progress = range === 0 ? 0 : (sim.spawnRate - MIN_SPAWN_RATE) / range
    clearRateHudTimers()
    rateHud = { x: x + RATE_HUD_OFFSET_X, y, progress, visible: true }
    hideRateHudTimer = setTimeout(() => {
      hideRateHudTimer = null
      hideRateHud()
    }, RATE_HUD_HIDE_MS)
  }

  function track(event: PointerEvent) {
    pointer.x = event.clientX
    pointer.y = event.clientY
    if (rateHud) {
      rateHud = {
        ...rateHud,
        x: event.clientX + RATE_HUD_OFFSET_X,
        y: event.clientY,
      }
    }
  }

  function appendStrokePoint(x: number, y: number) {
    const stroke = sim.currentStroke
    if (!stroke) return
    const last = stroke[stroke.length - 1]
    if (last && Math.hypot(x - last.x, y - last.y) < STROKE_SAMPLE_PX) return
    stroke.push({ x, y })
  }

  function cancelStroke() {
    sim.drawing = false
    sim.currentStroke = null
  }

  function finishStroke() {
    const stroke = sim.currentStroke
    sim.drawing = false
    sim.currentStroke = null
    if (stroke && stroke.length >= 2) sim.physics?.addStroke(stroke)
  }

  function onpointerdown(event: PointerEvent) {
    if (!event.isPrimary) return
    gravity.enable(true)
    track(event)

    if (event.pointerType === 'mouse') {
      if (event.button !== 0 || sim.menuOpen) return
      sim.drawing = true
      pointer.active = false
      sim.currentStroke = [{ x: event.clientX, y: event.clientY }]
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
      return
    }

    pointer.active = true
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  function onpointermove(event: PointerEvent) {
    if (!event.isPrimary) return
    if (sim.drawing) {
      track(event)
      appendStrokePoint(event.clientX, event.clientY)
      return
    }
    if (event.pointerType === 'mouse') pointer.active = true
    if (pointer.active || rateHud) track(event)
  }

  function release(event: PointerEvent) {
    if (!event.isPrimary) return
    if (sim.drawing) {
      finishStroke()
      if (event.pointerType === 'mouse') pointer.active = true
      return
    }
    if (event.pointerType !== 'mouse') pointer.active = false
  }

  function onpointerleave(event: PointerEvent) {
    if (sim.drawing) return
    if (event.pointerType === 'mouse') pointer.active = false
  }

  function oncontextmenu(event: MouseEvent) {
    event.preventDefault()
    cancelStroke()
    pointer.active = false
    hideRateHud(true)
    menu = { x: event.clientX, y: event.clientY }
  }

  function onwheel(event: WheelEvent) {
    event.preventDefault()
    if (sim.menuOpen || event.deltaY === 0) return
    const next = sim.spawnRate - Math.sign(event.deltaY) * SPAWN_RATE_STEP
    sim.spawnRate = Math.min(MAX_SPAWN_RATE, Math.max(MIN_SPAWN_RATE, next))
    pointer.x = event.clientX
    pointer.y = event.clientY
    showRateHud(event.clientX, event.clientY)
  }

  function closeMenu() {
    menu = null
  }

  function selectObject(id: string) {
    const objectId = id as ObjectId
    if (objectId === activeObjectId) {
      activeObjectId = null
      sim.activeObjectId = null
      closeMenu()
      return
    }
    activeObjectId = objectId
    lastObjectId = objectId
    sim.activeObjectId = objectId
    void sim.sprites?.ensure(objectId)
    sim.physics?.replaceAll(objectId)
    closeMenu()
  }

  function onMenuAction(id: string) {
    if (id === 'clear-items') sim.physics?.clearBodies()
    else if (id === 'clear-drawing') {
      cancelStroke()
      sim.physics?.clearUserWalls()
    }
    closeMenu()
  }

  const simulation = createSimulation({
    rapier,
    sim,
    gravity,
    pointer,
    isFocused: () => focused,
    onCancelStroke: cancelStroke,
  })
</script>

<svelte:window onfocus={updateFocus} onblur={updateFocus} />
<svelte:document onvisibilitychange={updateFocus} />

<canvas
  {@attach simulation}
  {onpointerdown}
  {onpointermove}
  onpointerup={release}
  onpointercancel={release}
  {onpointerleave}
  {oncontextmenu}
  {onwheel}
  aria-label="Football playground"
></canvas>

{#if rateHud}
  <div
    class="rate-hud"
    class:rate-hud-visible={rateHud.visible}
    style="left: {rateHud.x}px; top: {rateHud.y}px"
    aria-hidden="true"
  >
    <div class="rate-hud-fill" style="height: {rateHud.progress * 100}%"></div>
  </div>
{/if}

{#if menu}
  <ContextMenu
    items={OBJECT_LIST.map((o) => ({ id: o.id, label: o.label, iconUrl: o.spriteUrl }))}
    selectedId={activeObjectId}
    x={menu.x}
    y={menu.y}
    actions={menuActions}
    onselect={selectObject}
    onaction={onMenuAction}
    onclose={closeMenu}
  />
{/if}

<style>
  canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  .rate-hud {
    position: fixed;
    z-index: 20;
    width: 6px;
    height: 48px;
    transform: translateY(-50%);
    pointer-events: none;
    overflow: hidden;
    border-radius: 999px;
    background: rgb(22 24 28 / 55%);
    opacity: 0;
    transition: opacity 200ms ease;
  }

  .rate-hud-visible {
    opacity: 1;
  }

  .rate-hud-fill {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    border-radius: inherit;
    background: #16a34a;
  }
</style>
