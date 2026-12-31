import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { zipSync, strToU8 } from 'fflate'
import { runAgent } from '../src/agent.mjs'
import { history } from '../src/history.mjs'
import { setup, setupPlan } from '../src/projects.mjs'
import { state } from '../src/studio.mjs'
import { hash } from '../src/guard.mjs'

for (const agent of ['codex', 'claude'])
  test(
    'consistent pizza sources across outline, implementation, and tests for ' +
      agent,
    async (t) => {
      const root = mkdtempSync(join(tmpdir(), 'intent-pizza-'))
      t.after(() => rmSync(root, { recursive: true, force: true }))
      setup(root, setupPlan(root).signature, undefined, { agent })
      const directory = join(root, 'routes/resources')
      mkdirSync(directory, { recursive: true })
      const name = 'routes/resources/cart.docx'
      const doc = (limit) =>
        zipSync({
          'word/document.xml': strToU8(
            '<w:p><w:t>Limit ' +
              limit +
              ' pizzas. Block pizza 11. Re-enable + when removing one.</w:t></w:p>',
          ),
        })
      const bytes = doc(10)
      writeFileSync(join(root, name), bytes)
      writeFileSync(
        join(directory, 'ref.png'),
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      )
      writeFileSync(
        join(root, 'routes/page.md'),
        'requirements = pizza\nplan = ./resources/cart.docx\ndesign = ./resources/ref.png\n',
      )
      const page = () => state(root).nodes.find((n) => n.id === 'routes')
      const original = page().sources.find((i) => i.source === name).id
      for (const purpose of ['outline', 'implement', 'qa-case']) {
        let input
        await runAgent(root, 'routes', {
          execute: true,
          task:
            purpose === 'implement'
              ? undefined
              : { role: 'plan', instruction: 'Describe pizza', purpose },
          invoke: async (id, args, opts) => {
            const request = JSON.parse(opts.input)
            if (agent === 'claude') {
              assert.ok(args.includes('--input-format'))
              assert.equal(
                request.message.content[1].source.media_type,
                'image/png',
              )
              input = JSON.parse(request.message.content[0].text)
            } else {
              assert.equal(
                statSync(args[args.indexOf('--image') + 1]).mode & 0o777,
                0o400,
              )
              input = request
            }
            const answer = JSON.stringify({ question: 'Confirm limit' })
            return {
              status: 0,
              stdout: JSON.stringify(
                agent === 'claude'
                  ? { type: 'result', result: answer }
                  : { item: { type: 'agent_message', text: answer } },
              ),
            }
          },
        })
        assert.match(input.evidence[name], /Limit 10 pizzas.*11.*Re-enable/)
        assert.equal(
          input.sourceManifest.find((s) => s.name === name).digest,
          hash(bytes),
        )
        assert.ok(
          history(root, 'routes')
            .find((r) => r.type === 'start')
            .manifest.some((m) => m.name === name),
        )
      }
      writeFileSync(join(root, name), doc(9))
      assert.notEqual(
        original,
        page().sources.find((i) => i.source === name).id,
      )
    },
  )
