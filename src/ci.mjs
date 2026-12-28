export const workflow = `name: IntentFrame
on: pull_request
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - name: Check scope against the base revision
        env:
          BASE: \${{ github.event.pull_request.base.sha }}
          SCOPE: \${{ vars.INTENT_SCOPE || 'routes' }}
        run: |
          git archive "$BASE" .intentframe/bin .intentframe/src | tar -x -C "$RUNNER_TEMP"
          node "$RUNNER_TEMP/.intentframe/bin/intent.mjs" plan --base "$BASE" --scope "$SCOPE"
      - run: npm ci --ignore-scripts
      - run: npm run build
      - run: node .intentframe/bin/intent.mjs test
`
