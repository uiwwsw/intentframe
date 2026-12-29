export const historyTheme = `
  /* Korean local Studio QA theme with indigo #3d37cf accents */
  :root {
    --history-accent: #3d37cf;
    --history-border: #e0e0e0;
    --history-bg: #ffffff;
    --history-text: #1a1a1a;
    --history-muted: #6b7280;
    --history-pin: #ef4444;
  }

  #historyPanel {
    width: 100%;
    font-family: inherit;
  }

  #historyPanel details {
    border: 1px solid var(--history-border);
    border-radius: 8px;
    background: var(--history-bg);
    margin-bottom: 12px;
    transition: border-color 0.2s;
  }

  #historyPanel details[open] {
    border-color: var(--history-accent);
  }

  #historyPanel summary {
    padding: 12px 16px;
    cursor: pointer;
    font-weight: 500;
    color: var(--history-text);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  #historyPanel summary::marker {
    color: var(--history-accent);
  }

  #historyPanel .entry b, #historyPanel li small {display:block;margin-top:6px}
  #historyPanel .entry ul {padding-left:20px;overflow-wrap:anywhere}
  #historyPanel .entry li {margin-bottom:6px}
  #historyPanel .entry {
    padding: 16px;
    border-top: 1px solid var(--history-border);
  }

  #historyPanel .entry:first-child {
    padding-top: 16px;
  }

  #historyPanel .entry h3 {
    margin: 0 0 8px 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--history-text);
  }

  #historyPanel .entry small {
    display: block;
    margin-bottom: 8px;
    font-size: 12px;
    color: var(--history-muted);
  }

  #historyPanel .entry p {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--history-text);
    white-space: pre-wrap;
    word-break: break-word;
  }

  /* .feedback wraps h3 textarea#requestText and .row with button.primary */
  .feedback h3 {
    margin: 0 0 8px 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--history-text);
  }

  .feedback textarea#requestText {
    width: 100%;
    min-height: 60px;
    padding: 8px;
    border: 1px solid var(--history-border);
    border-radius: 4px;
    font-size: 13px;
    font-family: inherit;
    color: var(--history-text);
    background: var(--history-bg);
    resize: vertical;
  }

  .feedback .row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .feedback button.primary {
    background: var(--history-accent);
    color: #ffffff;
    border: none;
    padding: 8px 16px;
    border-radius: 4px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.2s;
  }

  .feedback button.primary:hover {
    background: #2a26b8;
  }

  .feedback button.primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* #pin absolute circular red dot on image */
  #pin {
    position: absolute;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--history-pin);
    border: 2px solid var(--history-bg);
    cursor: pointer;
    z-index: 10;
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.5);
  }

  #pin[data-label] {
    position: absolute;
  }

  /* Hidden state - works without JS */
  #historyPanel[hidden],
  .entry[hidden] {
    display: none !important;
  }

  @media (max-width: 600px) {
    #historyPanel details {
      border-width: 1px;
    }

    #historyPanel .entry {
      padding: 12px;
    }

    #historyPanel .entry h3 {
      font-size: 13px;
    }

    .feedback button.primary {
      padding: 6px 12px;
      font-size: 12px;
    }
  }
`
