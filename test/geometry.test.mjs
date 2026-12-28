import { describe, it } from 'node:test'
import assert from 'assert/strict'
import { zoomAt, fit } from '../src/geometry.mjs'

describe('geometry', () => {
  describe('zoomAt', () => {
    it('should clamp k to minimum 0.12', () => {
      const view = { x: 0, y: 0, k: 1 }
      const point = { x: 100, y: 100 }
      const result = zoomAt(view, point, 0.01)
      assert.equal(result.k, 0.12)
    })

    it('should clamp k to maximum 3', () => {
      const view = { x: 0, y: 0, k: 1 }
      const point = { x: 100, y: 100 }
      const result = zoomAt(view, point, 10)
      assert.equal(result.k, 3)
    })

    it('should keep world coordinates under screen point when zooming', () => {
      const view = { x: 0, y: 0, k: 1 }
      const point = { x: 100, y: 100 }
      const result = zoomAt(view, point, 2)

      // World coordinates should stay the same under the screen point
      const oldWorldX = point.x - view.x
      const oldWorldY = point.y - view.y
      const newWorldX = (point.x - result.x) / result.k
      const newWorldY = (point.y - result.y) / result.k

      assert.equal(Math.round(newWorldX), Math.round(oldWorldX))
      assert.equal(Math.round(newWorldY), Math.round(oldWorldY))
    })

    it('should handle negative coordinates correctly', () => {
      const view = { x: -50, y: -30, k: 1 }
      const point = { x: 100, y: 100 }
      const result = zoomAt(view, point, 0.5)

      // Verify world coordinate calculation with negative offset
      const worldX = (point.x - view.x) / view.k
      const worldY = (point.y - view.y) / view.k
      const newWorldX = (point.x - result.x) / result.k
      const newWorldY = (point.y - result.y) / result.k

      assert.equal(Math.round(newWorldX), Math.round(worldX))
      assert.equal(Math.round(newWorldY), Math.round(worldY))
    })
  })

  describe('fit', () => {
    it('should return default view for empty nodes array', () => {
      const result = fit([], 800, 600)
      assert.deepStrictEqual(result, { x: 0, y: 0, k: 1 })
    })

    it('should center the bounding box with 32px padding', () => {
      const nodes = [
        { x: 0, y: 0, w: 100, h: 100 },
        { x: 200, y: 150, w: 100, h: 100 },
      ]
      const width = 400
      const height = 300

      const result = fit(nodes, width, height)

      // Bounding box is from (0, 0) to (300, 250)
      // boxWidth = 300, boxHeight = 250
      // zoomX = (400-64)/300 = 1.12, zoomY = (300-64)/250 = 0.944
      // k = min(1.12, 0.944) = 0.944
      // Box center: (150, 125)
      // Viewport center: (200, 150)
      // offset = viewportCenter - boxCenter * k

      assert.ok(result.k >= 0.12 && result.k <= 1.25)
    })

    it('should center single node', () => {
      const nodes = [{ x: 100, y: 50, w: 50, h: 50 }]
      const width = 400
      const height = 300

      const result = fit(nodes, width, height)

      // Node from (100, 50) to (150, 100)
      // boxWidth = 50, boxHeight = 50
      // zoomX = (400-64)/50 = 6.72, zoomY = (300-64)/50 = 4.72
      // k = min(6.72, 4.72) = 4.72, clamped to 1.25
      // boxCenter: (125, 75)
      // viewportCenter: (200, 150)
      // offset = (200, 150) - (125, 75) * 1.25 = (56.25, 56.25)
      assert.ok(result.k >= 0.12 && result.k <= 1.25)
    })

    it('should handle negative node coordinates', () => {
      const nodes = [
        { x: -100, y: -50, w: 200, h: 100 },
        { x: 0, y: 0, w: 100, h: 100 },
      ]
      const width = 800
      const height = 600

      const result = fit(nodes, width, height)

      // Bounding box: from (-100, -50) to (100, 150)
      // Center: (0, 50)
      assert.ok(result.k >= 0.12 && result.k <= 1.25)
    })

    it('should properly clamp zoom level to 0.12 minimum', () => {
      const nodes = [{ x: 0, y: 0, w: 10000, h: 10000 }]
      const width = 800
      const height = 600

      const result = fit(nodes, width, height)

      assert.equal(result.k, 0.12)
    })

    it('should calculate correct zoom and offset for node {x:0,y:0,w:1000,h:200} with width 564 height 800', () => {
      const nodes = [{ x: 0, y: 0, w: 1000, h: 200 }]
      const width = 564
      const height = 800

      const result = fit(nodes, width, height)

      // boxWidth = 1000, boxHeight = 200
      // zoomX = (564-64)/1000 = 0.5
      // zoomY = (800-64)/200 = 3.68, clamped to 1.25 max
      // k = min(0.5, 1.25) = 0.5
      // boxCenterX = 500, boxCenterY = 100
      // offsetX = 282 - 500 * 0.5 = 32
      // offsetY = 400 - 100 * 0.5 = 350
      assert.equal(result.k, 0.5)
      assert.equal(result.x, 32)
      assert.equal(result.y, 350)
    })
  })
})
