import { test } from 'node:test'
import assert from 'node:assert/strict'
import { revision, adjust, cartTotal } from '../demo/session.mjs'
import { diffVersions } from '../src/version-diff.mjs'

test('the third request keeps all earlier conditions and narrows the quantity rule', () => {
  const [one, two, three] = [1, 2, 3].map(revision)
  const diff = (a, b) =>
    diffVersions(a.items, b.items)
      .map((c) => c.kind)
      .sort()
  assert.deepEqual(diff(one, two), ['add', 'add'])
  assert.deepEqual(diff(two, three), ['add', 'edit'])
  assert.deepEqual(diff(one, three), ['add', 'add', 'add'])
  assert.deepEqual(
    three.items[1].children.map((c) => c.id),
    ['sum', 'count', 'remove', 'limit'],
  )
})
test('only the new implementation caps each pizza separately and never blocks decrement', () => {
  const cart = Object.freeze({ pepperoni: 10, margherita: 9 })
  assert.equal(adjust(cart, 'pepperoni', 1, 2).pepperoni, 11)
  assert.deepEqual(adjust(cart, 'pepperoni', 1, 3), cart)
  assert.equal(cartTotal(adjust(cart, 'margherita', 1, 3)), 340000)
  assert.equal(adjust(cart, 'pepperoni', -1, 3).pepperoni, 9)
  assert.equal(cartTotal(adjust({}, 'pepperoni', -1, 3)), 0)
})
