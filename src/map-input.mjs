export function mapInput(
  svg,
  { view, transform, move, select, focus, finish, zoomAt },
) {
  let last
  const points = new Map()

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    if (points.size === 1) {
      const first = points.values().next().value
      if (first.moved && first.handle) finish(first.page)
      first.handle = false
      first.moved = true
    }
    const page = e.target.closest('[data-page]')?.dataset.page
    const handle = !!e.target.closest('[data-handle]')
    const element = e.target.closest('[data-element]')?.dataset.element
    const drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      page,
      handle,
      element,
      moved: points.size > 0,
    }
    points.set(e.pointerId, drag)
    svg.setPointerCapture(e.pointerId)
  })

  svg.addEventListener('pointermove', (e) => {
    const drag = points.get(e.pointerId)
    if (!drag) return

    const { x, y, page, handle } = drag
    const dx = e.clientX - x
    const dy = e.clientY - y

    if (points.size === 2) {
      const other = [...points.values()].find((p) => p !== drag)
      const prev = Math.hypot(x - other.x, y - other.y) || 1
      const rect = svg.getBoundingClientRect()
      drag.moved = other.moved = true
      drag.handle = other.handle = false
      drag.x = e.clientX
      drag.y = e.clientY
      const ratio = Math.hypot(drag.x - other.x, drag.y - other.y) / prev
      transform(
        zoomAt(
          view(),
          {
            x: (drag.x + other.x) / 2 - rect.left,
            y: (drag.y + other.y) / 2 - rect.top,
          },
          view().k * ratio,
        ),
      )
      return
    }
    if (drag.moved || Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      if (handle) {
        drag.moved = true
        move(page, dx / view().k, dy / view().k)
      } else {
        drag.moved = true
        transform({ ...view(), x: view().x + dx, y: view().y + dy })
      }
      drag.x = e.clientX
      drag.y = e.clientY
    }
  })

  svg.addEventListener('pointerup', (e) => {
    const drag = points.get(e.pointerId)
    if (!drag) return

    if (drag.moved && drag.handle) {
      finish(drag.page)
    } else if (!drag.moved) {
      select(drag.page, drag.element)
      if (
        drag.page &&
        last?.page === drag.page &&
        e.timeStamp - last.at < 380 &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) < 14
      ) {
        focus(drag.page)
        last = null
      } else
        last = { page: drag.page, x: e.clientX, y: e.clientY, at: e.timeStamp }
    }
    points.delete(e.pointerId)
  })

  svg.addEventListener('pointercancel', (e) => {
    const drag = points.get(e.pointerId)
    if (drag?.handle && drag.moved) finish(drag.page)
    points.delete(e.pointerId)
  })

  svg.addEventListener('wheel', (e) => {
    if (document.activeElement === svg || e.ctrlKey) {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const centerInSvg = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      }
      const newK = view().k * Math.exp(-e.deltaY * 0.002)
      transform(zoomAt(view(), centerInSvg, newK))
    }
  })

  svg.addEventListener('keydown', (e) => {
    const pan = {
      ArrowLeft: [32, 0],
      ArrowRight: [-32, 0],
      ArrowUp: [0, 32],
      ArrowDown: [0, -32],
    }[e.key]
    if (pan) {
      e.preventDefault()
      transform({ ...view(), x: view().x + pan[0], y: view().y + pan[1] })
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const centerInSvg = {
        x: rect.width / 2,
        y: rect.height / 2,
      }
      const newK = view().k * 1.25
      transform(zoomAt(view(), centerInSvg, newK))
    }
    if (e.key === '-') {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const centerInSvg = {
        x: rect.width / 2,
        y: rect.height / 2,
      }
      const newK = view().k * 0.8
      transform(zoomAt(view(), centerInSvg, newK))
    }
  })
}
