export const theme = `
  :root {
    --text-color: #16171d;
    --primary-color: #3d37cf;
    --divider-color: #d6d6df;
    --selected-color: #e6e6f0;
    --error-color: #ff4444;
    --status-green: #4caf50;
    --gutter-gray: #999999;
    --button-indigo: #3d37cf;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    color: var(--text-color);
    background: #ffffff;
    height: 100vh;
    display: grid;
    grid-template-rows: 62px minmax(0, 1fr) 45px;
    overflow: hidden;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px;
    background: #ffffff;
    border-bottom: 1px solid var(--divider-color);
  }

  header .logo {
    font-weight: bold;
    font-size: 20px;
  }

  header strong {
    margin-left: 12px;
    font-weight: 500;
  }

  header .buttons {
    display: flex;
    gap: 8px;
  }

  button {
    padding: 8px 16px;
    border: 1px solid var(--divider-color);
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    background: #ffffff;
    transition: background 0.2s, color 0.2s;
  }

  button.primary {
    background: var(--button-indigo);
    color: #ffffff;
    border-color: var(--button-indigo);
  }

  button.primary:hover {
    background: #5a52d1;
    border-color: #5a52d1;
  }

  main {
    display: grid;
    grid-template-columns: 18% 1fr 28%;
    height: 100%;
  }

  main.grid-main > nav {
    padding: 16px;
    overflow-y: auto;
    border-right: 1px solid var(--divider-color);
  }

  main.grid-main > nav .file-buttons {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  main.grid-main > nav .file-buttons button {
    text-align: left;
    padding: 10px 12px;
    border-radius: 6px;
    font-size: 14px;
  }

  main.grid-main > nav .file-buttons button.selected {
    background: var(--selected-color);
    color: var(--text-color);
  }

  main.grid-main > #overview {
    grid-column: 2 / 4;
    padding: 0;
    background: #f5f5f5;
    overflow-y: auto;
  }

  #overview .wrap {
    max-width: 960px;
    margin: 0 auto;
    padding: 24px;
  }

  #overview .hero {
    background: #ffffff;
    padding: 24px;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  #overview .hero .eyebrow {
    color: var(--button-indigo);
    font-size: 14px;
    font-weight: 500;
    margin-bottom: 12px;
  }

  #overview .hero h1 {
    font-size: 24px;
    margin-bottom: 8px;
  }

  #overview .hero p {
    color: #666666;
    font-size: 14px;
    margin-bottom: 16px;
  }

  #overview .hero button.primary {
    padding: 10px 20px;
    font-size: 14px;
    border-radius: 6px;
  }

  #overview .metrics {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
    margin-bottom: 16px;
  }

  #overview .metrics article {
    background: #ffffff;
    padding: 16px;
    border-radius: 8px;
  }

  #overview .metrics article small {
    color: #888888;
    font-size: 12px;
  }

  #overview .metrics article strong {
    display: block;
    font-size: 18px;
    margin-top: 8px;
  }

  #overview .metrics article .progress {
    height: 4px;
    background: var(--selected-color);
    border-radius: 2px;
    margin-top: 12px;
    overflow: hidden;
  }

  #overview .metrics article .progress div {
    height: 100%;
    background: var(--button-indigo);
  }

  #overview .pages {
    background: #ffffff;
    padding: 16px;
    border-radius: 8px;
  }

  #overview .pages h2 {
    font-size: 16px;
    margin-bottom: 12px;
  }

  #overview .pages .route {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--divider-color);
  }

  #overview .pages .route:last-child {
    border-bottom: none;
  }

  #overview .pages .route span.name {
    font-size: 14px;
  }

  #overview .pages .route small.status {
    font-size: 12px;
    color: #888888;
  }

  #overview .pages .route b.percent {
    font-size: 14px;
    font-weight: 500;
  }

  #overview .pages button.route {
    width: 100%;
    padding: 8px 12px;
    font-size: 14px;
    justify-content: flex-start;
    gap: 8px;
  }

  section {
    display: flex;
    flex-direction: column;
    padding: 16px;
    overflow: hidden;
  }

  section h2 {
    font-size: 18px;
    margin-bottom: 12px;
  }

  .editor {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  .editor pre {
    width: 50px;
    flex-shrink: 0;
    background: #f5f5f5;
    color: var(--gutter-gray);
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 16px;
    line-height: 1.5;
    text-align: right;
    padding: 16px 8px;
    overflow-y: auto;
    border: none;
  }

  .editor textarea {
    flex: 1;
    background: transparent;
    border: none;
    color: var(--text-color);
    font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
    font-size: 16px;
    line-height: 1.5;
    padding: 16px;
    resize: none;
    overflow: auto;
  }

  .editor textarea:focus {
    outline: none;
  }

  aside {
    padding: 16px;
    overflow-y: auto;
    border-left: 1px solid var(--divider-color);
  }

  aside .inspector label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
    font-size: 14px;
  }

  aside .inspector select,
  aside .inspector input {
    padding: 6px 10px;
    border: 1px solid var(--divider-color);
    border-radius: 4px;
    font-size: 14px;
  }

  footer {
    display: flex;
    align-items: center;
    padding: 0 16px;
    background: #ffffff;
    border-top: 1px solid var(--divider-color);
  }

  footer .status {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--status-green);
    margin-right: 8px;
  }

  footer .error {
    color: var(--error-color);
    margin-left: auto;
  }

  @media (max-width: 768px) {
    main {
      grid-template-columns: 1fr;
    }

    main.grid-main > nav {
      border-right: none;
      border-bottom: 1px solid var(--divider-color);
      height: auto;
      grid-column: 1;
    }

    main.grid-main > #overview {
      grid-column: 1;
      grid-row: 2;
      height: auto;
    }

    #overview .wrap {
      padding: 16px;
    }

    #overview .hero {
      padding: 16px;
    }

    #overview .metrics {
      grid-template-columns: 1fr;
    }

    #overview .pages .route {
      grid-template-columns: 1fr auto;
    }

    aside {
      border-left: none;
      border-top: 1px solid var(--divider-color);
      grid-column: 1;
    }

    body {
      grid-template-rows: 62px 1fr 45px;
    }

    section {
      padding: 12px;
    }

    .editor pre,
    .editor textarea {
      font-size: 14px;
      padding: 12px;
    }
  }
`
