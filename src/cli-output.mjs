export function decode(result, agent) {
  if (
    agent !== 'claude' &&
    agent !== 'gemini' &&
    agent !== 'opencode' &&
    agent !== 'custom' &&
    agent !== 'codex'
  ) {
    throw Error('Invalid or malformed response')
  }

  try {
    if (agent === 'claude') {
      const row = JSON.parse(result)
      if (row.is_error) throw Error('Provider returned an error')
      const models = Object.keys(row.modelUsage ?? {})
      return {
        body: row.result,
        metrics: row.usage,
        cost: row.total_cost_usd,
        model: models.length === 1 ? models[0] : null,
      }
    }

    if (agent === 'gemini') {
      const row = JSON.parse(result)
      if (row.error) throw Error('Provider returned an error')
      let input_tokens = undefined
      let output_tokens = undefined
      let model = null
      if (row.stats?.models) {
        const entries = Object.entries(row.stats.models)
        if (entries.length === 1) {
          const [key, value] = entries[0]
          model = key
          input_tokens = value.tokens?.prompt
          output_tokens = value.tokens?.candidates
        } else {
          for (const [, value] of entries) {
            input_tokens = (input_tokens ?? 0) + (value.tokens?.prompt ?? 0)
            output_tokens =
              (output_tokens ?? 0) + (value.tokens?.candidates ?? 0)
          }
          if (input_tokens === 0 && output_tokens === 0) {
            input_tokens = undefined
            output_tokens = undefined
          }
        }
      }
      return {
        body: row.response ?? '',
        metrics: {
          input_tokens,
          output_tokens,
        },
        cost: undefined,
        model,
      }
    }

    if (agent === 'opencode') {
      const lines = result.trim().split('\n').filter(Boolean)
      let body = ''
      let metrics = { input_tokens: undefined, output_tokens: undefined }
      let cost = undefined
      for (const line of lines) {
        if (line === '') continue
        const part = JSON.parse(line)
        if (part.type === 'text') {
          if (part.part?.text !== undefined) {
            body += part.part.text
          }
        } else if (part.type === 'error') {
          throw Error('Provider returned an error')
        } else if (part.type === 'step_finish') {
          if (part.part?.tokens?.input !== undefined) {
            metrics.input_tokens =
              (metrics.input_tokens ?? 0) + part.part.tokens.input
          }
          if (part.part?.tokens?.output !== undefined) {
            metrics.output_tokens =
              (metrics.output_tokens ?? 0) + part.part.tokens.output
          }
          if (part.part?.cost !== undefined) {
            cost = (cost ?? 0) + part.part.cost
          }
        }
      }
      return {
        body,
        metrics,
        cost: cost,
        model: null,
      }
    }

    if (agent === 'custom') {
      return {
        body: result,
        metrics: { input_tokens: undefined, output_tokens: undefined },
        cost: undefined,
        model: null,
      }
    }

    const rows = result
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
    if (rows.some((r) => r.type === 'turn.failed' || r.type === 'error'))
      throw Error('Provider returned an error')
    if (!rows.length) throw Error('Invalid or empty response')
    return {
      body:
        rows.findLast((r) => r.item?.type === 'agent_message')?.item.text ?? '',
      metrics: rows.findLast((r) => r.type === 'turn.completed')?.usage ?? {
        input_tokens: undefined,
        output_tokens: undefined,
      },
      cost: undefined,
      model: null,
    }
  } catch (e) {
    if (
      e.message === 'Provider returned an error' ||
      e.message === 'Invalid or empty response'
    )
      throw e
    throw Error('Invalid or malformed response')
  }
}
