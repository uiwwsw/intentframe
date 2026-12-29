import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { storagePlan } from '../src/storage.mjs'

describe('storagePlan', () => {
  describe('vanilla(web) default', () => {
    it('returns sqlite database and local infrastructure for basic settings', () => {
      const result = storagePlan({})

      assert.equal(result.database, 'sqlite')
      assert.equal(result.infrastructure, 'local')
    })

    it('returns sqlite and local when existing is false (default)', () => {
      const result = storagePlan({}, false)

      assert.equal(result.database, 'sqlite')
      assert.equal(result.infrastructure, 'local')
    })
  })

  describe('framework react/next', () => {
    it('returns indexeddb database and local infrastructure for react framework', () => {
      const result = storagePlan({ framework: 'react' })

      assert.equal(result.database, 'indexeddb')
      assert.equal(result.infrastructure, 'local')
    })

    it('returns indexeddb database and local infrastructure for next framework', () => {
      const result = storagePlan({ framework: 'next' })

      assert.equal(result.database, 'indexeddb')
      assert.equal(result.infrastructure, 'local')
    })
  })

  describe('infrastructure static', () => {
    it('returns indexeddb database when infrastructure is static', () => {
      const result = storagePlan({ infrastructure: 'static' })

      assert.equal(result.database, 'indexeddb')
      assert.equal(result.infrastructure, 'static')
    })
  })

  describe('database none', () => {
    it('returns nothing database when database is explicitly none', () => {
      const result = storagePlan({ database: 'none' })

      assert.equal(result.database, 'none')
      assert.equal(result.infrastructure, 'local')
    })
  })

  describe('existing auto-configuration', () => {
    it('returns existing database and infrastructure when existing is true', () => {
      const result = storagePlan({}, true)

      assert.equal(result.database, 'existing')
      assert.equal(result.infrastructure, 'existing')
    })

    it('overrides other settings when existing is true', () => {
      const result = storagePlan(
        { framework: 'react', database: 'sqlite', infrastructure: 'static' },
        true,
      )

      assert.equal(result.database, 'existing')
      assert.equal(result.infrastructure, 'existing')
    })
  })
})
