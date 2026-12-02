<script lang="ts">
  import type { Attachment } from 'svelte/attachments'

  type MenuItem = { id: string; label: string; iconUrl: string }
  type MenuAction = { id: string; label: string; iconUrl?: string; iconStrike?: boolean }

  let {
    items,
    selectedId,
    x,
    y,
    actions = [],
    onselect,
    onaction,
    onclose,
  }: {
    items: MenuItem[]
    selectedId: string | null
    x: number
    y: number
    actions?: MenuAction[]
    onselect: (id: string) => void
    onaction?: (id: string) => void
    onclose: () => void
  } = $props()

  let menuEl: HTMLDivElement | undefined = $state()
  let focusIndex = $state(0)

  const focusCount = $derived(items.length + actions.length)

  const menuAttach: Attachment<HTMLDivElement> = (node) => {
    menuEl = node

    const pad = 8
    node.style.left = `${x}px`
    node.style.top = `${y}px`
    const rect = node.getBoundingClientRect()
    let nextLeft = x
    let nextTop = y
    if (nextLeft + rect.width > window.innerWidth - pad) {
      nextLeft = Math.max(pad, window.innerWidth - rect.width - pad)
    }
    if (nextTop + rect.height > window.innerHeight - pad) {
      nextTop = Math.max(pad, window.innerHeight - rect.height - pad)
    }
    if (nextLeft < pad) nextLeft = pad
    if (nextTop < pad) nextTop = pad
    node.style.left = `${nextLeft}px`
    node.style.top = `${nextTop}px`

    const idx = selectedId ? Math.max(0, items.findIndex((item) => item.id === selectedId)) : 0
    focusIndex = idx
    queueMicrotask(() => {
      focusableButtons(node)[idx]?.focus()
    })

    const onPointerDown = (event: PointerEvent) => {
      if (!node.contains(event.target as Node)) onclose()
    }
    document.addEventListener('pointerdown', onPointerDown)

    const onResize = () => onclose()
    window.addEventListener('resize', onResize)

    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', onResize)
      if (menuEl === node) menuEl = undefined
    }
  }

  function focusableButtons(root: HTMLElement = menuEl!) {
    return root.querySelectorAll<HTMLButtonElement>('[data-menu-focus]')
  }

  function focusItem(index: number) {
    focusIndex = index
    focusableButtons()[index]?.focus()
  }

  function select(id: string) {
    onselect(id)
    onclose()
  }

  function runAction(id: string) {
    onaction?.(id)
    onclose()
  }

  function activateFocused() {
    if (focusIndex < items.length) {
      select(items[focusIndex].id)
      return
    }
    const action = actions[focusIndex - items.length]
    if (action) runAction(action.id)
  }

  function onkeydown(event: KeyboardEvent) {
    const count = focusCount
    if (count === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusItem((focusIndex + 1) % count)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusItem((focusIndex - 1 + count) % count)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      activateFocused()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onclose()
    }
  }
</script>

<div
  class="menu"
  {@attach menuAttach}
  role="menu"
  tabindex="-1"
  {onkeydown}
>
  {#each items as item, i (item.id)}
    <button
      type="button"
      class={['item', { selected: item.id === selectedId }]}
      role="menuitemradio"
      aria-checked={item.id === selectedId}
      data-menu-focus
      tabindex={i === focusIndex ? 0 : -1}
      onpointerdown={(event) => event.stopPropagation()}
      onclick={() => select(item.id)}
      onfocus={() => (focusIndex = i)}
    >
      <span class="icon-slot">
        <img src={item.iconUrl} alt="" width="20" height="20" />
      </span>
      <span>{item.label}</span>
    </button>
  {/each}

  {#if actions.length}
    <div class="divider" role="separator"></div>
    {#each actions as action, i (action.id)}
      {@const index = items.length + i}
      <button
        type="button"
        class="item"
        role="menuitem"
        data-menu-focus
        tabindex={index === focusIndex ? 0 : -1}
        onpointerdown={(event) => event.stopPropagation()}
        onclick={() => runAction(action.id)}
        onfocus={() => (focusIndex = index)}
      >
        {#if action.iconUrl}
          <span class={['icon-slot', { strike: action.iconStrike }]}>
            <img src={action.iconUrl} alt="" width="20" height="20" />
          </span>
        {:else}
          <span class="icon-slot" aria-hidden="true"></span>
        {/if}
        <span>{action.label}</span>
      </button>
    {/each}
  {/if}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 100;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 140px;
    padding: 4px;
    border: 1px solid #2a2e35;
    border-radius: 8px;
    background: #0b0d10;
    color: #e6e8eb;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
    outline: none;
  }

  .divider {
    height: 1px;
    margin: 4px 6px;
    background: #2a2e35;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    margin: 0;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 13px;
    line-height: 1.2;
    text-align: left;
    cursor: pointer;
  }

  .item:hover,
  .item:focus-visible {
    background: #16191e;
    outline: none;
  }

  .item.selected {
    background: #1a1e24;
  }

  .icon-slot {
    position: relative;
    flex: none;
    width: 20px;
    height: 20px;
    overflow: hidden;
  }

  .icon-slot img {
    display: block;
    width: 20px;
    height: 20px;
    max-width: 20px;
    max-height: 20px;
    object-fit: contain;
    image-rendering: pixelated;
    image-rendering: crisp-edges;
  }

  .icon-slot.strike::after {
    content: '';
    position: absolute;
    left: 1px;
    right: 1px;
    top: 50%;
    height: 2px;
    background: #e11d48;
    transform: rotate(-45deg);
    pointer-events: none;
  }
</style>
