export const theme = `
  * {
    box-sizing: border-box;
    margin: 0;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Nanum Gothic', 'San Francisco', sans-serif;
    color: #152e2a;
    background: #ffffff;
  }

  button,
  input,
  select,
  textarea {
    font-family: inherit;
    font-size: inherit;
  }

  button {
    padding: 6px 12px;
    border: 1px solid #d0d0d0;
    border-radius: 4px;
    background: #ffffff;
    color: #152e2a;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }

  button.primary {
    background: #006b55;
    color: #ffffff;
    border-color: #006b55;
  }

  button.primary:hover {
    background: #006b55;
    border-color: #006b55;
  }

  button.primary:active,
  button.primary:focus-visible {
    background: #006b55;
    border-color: #006b55;
  }

  button.primary:disabled {
    background: #9ccbbc;
    border-color: #9ccbbc;
    cursor: not-allowed;
  }

  input,
  select,
  textarea {
    padding: 6px 10px;
    border: 1px solid #d0d0d0;
    border-radius: 4px;
    background: #ffffff;
    color: #152e2a;
  }

  input:disabled,
  select:disabled,
  textarea:disabled {
    background: #f5f5f5;
    border-color: #e0e0e0;
    cursor: not-allowed;
  }

  small {
    color: #666666;
    font-size: 12px;
  }

  progress {
    height: 4px;
    background: #006b55;
    border-radius: 2px;
    overflow: hidden;
  }

  [hidden] {
    display: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  details > summary {
    list-style: none;
    cursor: pointer;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition-duration: 0ms !important;
    }
  }
`