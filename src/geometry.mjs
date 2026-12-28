/**
 * Geometry utilities for spatial map view calculations.
 * Pure functions with no dependencies.
 */

/**
 * Zoom at a specific point while keeping that world coordinate under the screen point.
 * @param {Object} view - Current view with {x, y, k}
 * @param {Object} point - Screen point with {x, y}
 * @param {number} k - New zoom level (clamped to 0.12 - 3)
 * @returns {Object} New view with updated zoom
 */
export function zoomAt(view, point, k) {
  const clampedK = Math.max(0.12, Math.min(3, k))

  // Calculate current world coordinates under the screen point
  // screenX = worldX * k + x  =>  worldX = (screenX - x) / k
  const worldX = (point.x - view.x) / view.k
  const worldY = (point.y - view.y) / view.k

  // Calculate new view offset to keep world coordinates under the same screen point
  const newX = point.x - worldX * clampedK
  const newY = point.y - worldY * clampedK

  return {
    x: newX,
    y: newY,
    k: clampedK,
  }
}

/**
 * Calculate view to fit all nodes with 32px padding.
 * @param {Array} nodes - Array of nodes with {x, y, w, h}
 * @param {number} width - Viewport width
 * @param {number} height - Viewport height
 * @returns {Object} View with {x, y, k}
 */
export function fit(nodes, width, height) {
  if (nodes.length === 0) {
    return { x: 0, y: 0, k: 1 }
  }

  // Calculate bounding box
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.w)
    maxY = Math.max(maxY, node.y + node.h)
  }

  const boxWidth = maxX - minX
  const boxHeight = maxY - minY

  // Calculate zoom level (clamped to 0.12 - 1.25)
  const zoomX = (width - 64) / boxWidth
  const zoomY = (height - 64) / boxHeight
  const k = Math.max(0.12, Math.min(1.25, Math.min(zoomX, zoomY)))

  // Center the box in the viewport
  const boxCenterX = minX + boxWidth / 2
  const boxCenterY = minY + boxHeight / 2

  const viewportCenterX = width / 2
  const viewportCenterY = height / 2

  const offsetX = viewportCenterX - boxCenterX * k
  const offsetY = viewportCenterY - boxCenterY * k

  return {
    x: offsetX,
    y: offsetY,
    k: k,
  }
}
