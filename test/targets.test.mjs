import { targets, targetFor } from '../src/targets.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

describe('targets', () => {
  describe('exports', () => {
    it('should have targets object', () => {
      assert.ok(targets)
    })

    it('should have all expected keys', () => {
      const expectedKeys = [
        'web',
        'mobile-web',
        'pwa',
        'ios',
        'android',
        'desktop',
      ]
      const actualKeys = Object.keys(targets)
      assert.deepStrictEqual(actualKeys, expectedKeys)
    })
  })

  describe('web target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets.web.label, '웹사이트')
    })

    it('should have correct hint', () => {
      assert.ok(targets.web.hint)
      assert.strictEqual(typeof targets.web.hint, 'string')
    })

    it('should have correct instruction', () => {
      assert.ok(targets.web.instruction)
      assert.strictEqual(typeof targets.web.instruction, 'string')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets.web.width, 1280)
      assert.strictEqual(targets.web.height, 800)
    })

    it('should have prototype as false', () => {
      assert.strictEqual(targets.web.prototype, false)
    })
  })

  describe('mobile-web target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets['mobile-web'].label, '모바일 웹')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets['mobile-web'].width, 390)
      assert.strictEqual(targets['mobile-web'].height, 844)
    })

    it('should have prototype as false', () => {
      assert.strictEqual(targets['mobile-web'].prototype, false)
    })
  })

  describe('pwa target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets.pwa.label, '설치형 웹앱 (PWA)')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets.pwa.width, 390)
      assert.strictEqual(targets.pwa.height, 844)
    })

    it('should have prototype as false', () => {
      assert.strictEqual(targets.pwa.prototype, false)
    })
  })

  describe('ios target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets.ios.label, 'iOS 앱')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets.ios.width, 390)
      assert.strictEqual(targets.ios.height, 844)
    })

    it('should have prototype as true', () => {
      assert.strictEqual(targets.ios.prototype, true)
    })
  })

  describe('android target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets.android.label, 'Android 앱')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets.android.width, 390)
      assert.strictEqual(targets.android.height, 844)
    })

    it('should have prototype as true', () => {
      assert.strictEqual(targets.android.prototype, true)
    })
  })

  describe('desktop target', () => {
    it('should have correct label', () => {
      assert.strictEqual(targets.desktop.label, '데스크톱 앱')
    })

    it('should have correct dimensions', () => {
      assert.strictEqual(targets.desktop.width, 1440)
      assert.strictEqual(targets.desktop.height, 900)
    })

    it('should have prototype as true', () => {
      assert.strictEqual(targets.desktop.prototype, true)
    })
  })
})

describe('targetFor', () => {
  describe('valid inputs', () => {
    it('should return web target by default', () => {
      const result = targetFor()
      assert.strictEqual(result, targets.web)
    })

    it('should return web target when passed "web"', () => {
      const result = targetFor('web')
      assert.strictEqual(result, targets.web)
    })

    it('should return mobile-web target', () => {
      const result = targetFor('mobile-web')
      assert.strictEqual(result, targets['mobile-web'])
    })

    it('should return pwa target', () => {
      const result = targetFor('pwa')
      assert.strictEqual(result, targets.pwa)
    })

    it('should return ios target', () => {
      const result = targetFor('ios')
      assert.strictEqual(result, targets.ios)
    })

    it('should return android target', () => {
      const result = targetFor('android')
      assert.strictEqual(result, targets.android)
    })

    it('should return desktop target', () => {
      const result = targetFor('desktop')
      assert.strictEqual(result, targets.desktop)
    })
  })

  describe('invalid inputs', () => {
    it('should throw error for unknown target', () => {
      assert.throws(() => targetFor('unknown'), /Unknown target/)
    })

    it('should throw error for non-existent key', () => {
      assert.throws(() => targetFor('web-site'), /Unknown target/)
    })

    it('should throw error for null value', () => {
      assert.throws(() => targetFor(null), /Invalid target value/)
    })

    it('defaults to web and rejects inherited keys', () => {
      assert.equal(targetFor(undefined), targets.web)
      assert.throws(() => targetFor('__proto__'))
      assert.throws(() => targetFor('constructor'))
    })

    it('should throw error for number value', () => {
      assert.throws(() => targetFor(123), /Invalid target value/)
    })

    it('should throw error for object value', () => {
      assert.throws(() => targetFor({}), /Invalid target value/)
    })
  })
})
