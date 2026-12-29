export const theme = `
  * {
    box-sizing: border-box;
    margin: 0;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Nanum Gothic', 'San Francisco', sans-serif;
    color: #16233c;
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
    color: #16233c;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }

  button.primary {
    background: #3158da;
    color: #ffffff;
    border-color: #3158da;
  }

  button.primary:hover {
    background: #2a4dc1;
    border-color: #2a4dc1;
  }

  button.primary:active,
  button.primary:focus-visible {
    background: #1e35a8;
    border-color: #1e35a8;
  }

  button.primary:disabled {
    background: #a8c0ff;
    border-color: #a8c0ff;
    cursor: not-allowed;
  }

  input,
  select,
  textarea {
    padding: 6px 10px;
    border: 1px solid #d0d0d0;
    border-radius: 4px;
    background: #ffffff;
    color: #16233c;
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
    background: #3158da;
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