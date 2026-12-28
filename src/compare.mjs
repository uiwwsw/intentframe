/**
 * Compare two RGBA pixel arrays and count changed pixels.
 * @param {Uint8ClampedArray} expected - Expected pixel data (RGBA format)
 * @param {Uint8ClampedArray} actual - Actual pixel data (RGBA format)
 * @returns {{changed: number, total: number, exact: boolean}}
 */
export function comparePixels(expected, actual) {
  // Validate inputs
  if (!expected || !actual) {
    throw new Error('Both expected and actual arrays are required')
  }

  if (
    !(expected instanceof Uint8ClampedArray) ||
    !(actual instanceof Uint8ClampedArray)
  ) {
    throw new Error('Both arguments must be Uint8ClampedArray')
  }

  if (expected.length === 0 || actual.length === 0) {
    throw new Error('Array length must be nonzero')
  }

  if (expected.length !== actual.length) {
    throw new Error('Arrays must have the same length')
  }

  if (expected.length % 4 !== 0) {
    throw new Error('Array length must be divisible by 4')
  }

  const total = expected.length / 4
  let changed = 0

  for (let i = 0; i < expected.length; i += 4) {
    // Check if ANY channel is different
    if (
      expected[i] !== actual[i] || // R
      expected[i + 1] !== actual[i + 1] || // G
      expected[i + 2] !== actual[i + 2] || // B
      expected[i + 3] !== actual[i + 3] // A
    ) {
      changed++
    }
  }

  return {
    changed,
    total,
    exact: changed === 0,
  }
}
