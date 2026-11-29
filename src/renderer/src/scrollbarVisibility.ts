/** Fixed-size thumbs: visibility and fade are independent for each scroll axis. */
export function installScrollbarVisibility(doc: Document = document): () => void {
  type Axis = 'x' | 'y'
  type Activity = { element: HTMLElement; axis: Axis; timer?: ReturnType<typeof setTimeout> }
  const activities = new Map<HTMLElement, Partial<Record<Axis, Activity>>>()
  const positions = new WeakMap<HTMLElement, { x: number; y: number }>()
  let dragging: Activity | undefined
  const property = (axis: Axis) => `--eduba-scroll-opacity-${axis}`
  const activity = (element: HTMLElement, axis: Axis) => {
    let axes = activities.get(element)
    if (!axes) { axes = {}; activities.set(element, axes) }
    return axes[axis] ??= { element, axis }
  }
  const clear = (item: Activity) => { if (item.timer) clearTimeout(item.timer) }
  const show = (item: Activity) => {
    clear(item)
    item.element.style.setProperty(property(item.axis), '1')
  }
  const hideLater = (item: Activity) => {
    clear(item)
    let step = -1
    const fade = () => {
      if (dragging === item) return
      item.element.style.setProperty(property(item.axis), String(1 - ++step / 15))
      if (step === 15) {
        item.element.style.removeProperty(property(item.axis))
        const axes = activities.get(item.element)
        if (axes) {
          delete axes[item.axis]
          if (!axes.x && !axes.y) activities.delete(item.element)
        }
      } else item.timer = setTimeout(fade, 20)
    }
    item.timer = setTimeout(fade, 1600)
  }
  // Remember pre-scroll offsets, including restored/RTL horizontal positions.
  const prime = (event: Event) => {
    let element = event.target instanceof HTMLElement ? event.target : null
    while (element) {
      if (!positions.has(element)) positions.set(element, { x: element.scrollLeft, y: element.scrollTop })
      element = element.parentElement
    }
  }
  const onScroll = (event: Event) => {
    const element = event.target === doc ? doc.scrollingElement : event.target
    if (!(element instanceof HTMLElement)) return
    const previous = positions.get(element) ?? { x: 0, y: 0 }
    const current = { x: element.scrollLeft, y: element.scrollTop }
    positions.set(element, current)
    for (const axis of ['x', 'y'] as const) {
      if (current[axis] === previous[axis]) continue
      const item = activity(element, axis)
      show(item)
      hideLater(item)
    }
  }
  const onPointerDown = (event: PointerEvent) => {
    prime(event)
    if (!(event.target instanceof HTMLElement)) return
    const element = event.target, bounds = element.getBoundingClientRect()
    const axis = element.scrollHeight > element.clientHeight && event.clientX >= bounds.right - 8 ? 'y'
      : element.scrollWidth > element.clientWidth && event.clientY >= bounds.bottom - 8 ? 'x' : null
    if (axis) { dragging = activity(element, axis); show(dragging) }
  }
  const onPointerUp = () => {
    if (dragging) hideLater(dragging)
    dragging = undefined
  }
  doc.addEventListener('scroll', onScroll, true)
  doc.addEventListener('wheel', prime, { capture: true, passive: true })
  doc.addEventListener('pointerover', prime, true)
  doc.addEventListener('keydown', prime, true)
  doc.addEventListener('pointerdown', onPointerDown, true)
  doc.defaultView?.addEventListener('pointerup', onPointerUp)
  doc.defaultView?.addEventListener('blur', onPointerUp)
  return () => {
    doc.removeEventListener('scroll', onScroll, true)
    doc.removeEventListener('wheel', prime, true)
    doc.removeEventListener('pointerover', prime, true)
    doc.removeEventListener('keydown', prime, true)
    doc.removeEventListener('pointerdown', onPointerDown, true)
    doc.defaultView?.removeEventListener('pointerup', onPointerUp)
    doc.defaultView?.removeEventListener('blur', onPointerUp)
    for (const axes of activities.values()) for (const item of Object.values(axes)) {
      clear(item)
      item.element.style.removeProperty(property(item.axis))
    }
    activities.clear()
  }
}
