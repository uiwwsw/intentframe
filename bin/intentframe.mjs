#!/usr/bin/env node
// npm selects the executable matching the unscoped name for npx @uiwwsw/intentframe.
if (process.argv[2] === 'create') {
  process.argv.splice(2, 1)
  await import('./create.mjs')
} else {
  await import('./intent.mjs')
}
