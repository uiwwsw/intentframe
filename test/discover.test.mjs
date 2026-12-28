import { discover } from '../src/discover.mjs'
import { strict as assert } from 'node:assert/strict'
import { describe, it } from 'node:test'

describe('discover', () => {
  it('returns empty array for empty source', () => {
    const result = discover('', [])
    assert.deepEqual(result, [])
  })

  it('extracts button text', () => {
    const source = `<button>Click Me</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Click Me', tag: 'button', line: 1 }])
  })

  it('extracts anchor text from links with href', () => {
    const source = `<a href="/home">Home</a>`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Home', tag: 'a', line: 1 }])
  })

  it('excludes anchor with href="#" or javascript', () => {
    const source = `<a href="#">Placeholder</a><a href="javascript:void(0)">Also placeholder</a>`
    const result = discover(source, [])
    assert.deepEqual(result, [])
  })

  it('extracts input placeholder', () => {
    const source = `<input type="text" placeholder="Enter name">`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Enter name', tag: 'input', line: 1 }])
  })

  it('extracts select aria-label', () => {
    const source = `<select aria-label="Country selection">...</select>`
    const result = discover(source, [])
    assert.deepEqual(result, [
      { label: 'Country selection', tag: 'select', line: 1 },
    ])
  })

  it('extracts aria-label from any element', () => {
    const source = `<div aria-label="Navigation menu">...</div>`
    const result = discover(source, [])
    assert.deepEqual(result, [
      { label: 'Navigation menu', tag: 'div', line: 1 },
    ])
  })

  it('excludes labels found in documented array', () => {
    const source = `<button>Click Me</button>`
    const result = discover(source, ['Click Me'])
    assert.deepEqual(result, [])
  })

  it('case-insensitive matching for documented exclusion', () => {
    const source = `<button>Submit</button>`
    const result = discover(source, [
      'submit',
      'SUBMIT',
      'Submit',
      ' s u b m i t ',
    ])
    assert.deepEqual(result, [])
  })

  it('excludes HTML comments', () => {
    const source = `<!-- <button>hidden</button> -->
<button>Action</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Action', tag: 'button', line: 2 }])
  })

  it('excludes script and style blocks', () => {
    const source = `<script>console.log("test")</script>
<button>Action</button>
<style>.btn { color: red; }</style>
<a href="/link">Link Text</a>`
    const result = discover(source, [])
    assert.deepEqual(result, [
      { label: 'Action', tag: 'button', line: 2 },
      { label: 'Link Text', tag: 'a', line: 4 },
    ])
  })

  it('deduplicates labels', () => {
    const source = `<button>Duplicate</button>
<button>Duplicate</button>
<a href="/link">Duplicate</a>`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Duplicate', tag: 'button', line: 1 }])
  })

  it('reports correct line numbers', () => {
    const source = `<div>
  <button>First</button>
  <button>Second</button>
</div>`
    const result = discover(source, [])
    assert.equal(result[0].line, 2)
    assert.equal(result[1].line, 3)
  })

  it('limits results to 40 items', () => {
    const buttons = Array.from(
      { length: 50 },
      (_, i) => '<button>Button ' + i + '</button>',
    ).join('\n')
    const result = discover(buttons, [])
    assert.equal(result.length, 40)
  })

  it('extracts multiple element types in one source', () => {
    const source = `<button>Submit</button>
<input type="text" placeholder="Email">
<a href="/home">Home</a>`
    const result = discover(source, [])
    assert.equal(result.length, 3)
    assert.equal(result[0].tag, 'button')
    assert.equal(result[1].tag, 'input')
    assert.equal(result[2].tag, 'a')
  })

  it('excludes labels with dynamic expressions, secrets, URLs', () => {
    const source = `<button>{dynamicText}</button>
<button>secret_key_123</button>
<button>https://example.com</button>
<button>Action</button>`
    const result = discover(source, [])
    // dynamicText는 {} 표현식, secret는 비밀값, URL도 제외
    assert.deepEqual(result, [{ label: 'Action', tag: 'button', line: 4 }])
  })

  it('excludes aria-label with secrets', () => {
    const source = `<button aria-label="api_key_abc123">Action</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [])
  })

  it('handles JSX button', () => {
    const source = `<button onClick={handleClick}>Click Me</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [{ label: 'Click Me', tag: 'button', line: 1 }])
  })

  it('handles self-closing or malformed tags gracefully', () => {
    const source = `<input type="text" placeholder="Name">
<button>Submit</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [
      { label: 'Name', tag: 'input', line: 1 },
      { label: 'Submit', tag: 'button', line: 2 },
    ])
  })

  it('extracts multiple buttons in one line', () => {
    const source = `<button>First</button><button>Second</button>`
    const result = discover(source, [])
    assert.deepEqual(result, [
      { label: 'First', tag: 'button', line: 1 },
      { label: 'Second', tag: 'button', line: 1 },
    ])
  })

  it('excludes login button when document contains login-related text', () => {
    const source = `<button>로그인한다</button>`
    const result = discover(source, ['로그인', '로그인한다'])
    assert.deepEqual(result, [])
  })
})
