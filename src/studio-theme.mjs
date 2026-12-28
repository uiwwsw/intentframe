export const studioTheme = `

  :root {
    --studio-accent: #3158da;
    --studio-accent-dark: #2a26b8;
    --studio-accent-light: #eef3ff;
    --studio-border: #e0e0e0;
    --studio-border-dark: #dddde5;
    --studio-bg-primary: #ffffff;
    --studio-bg-secondary: #f7f8fc;
    --studio-bg-accent: #eef3ff;
    --studio-text-primary: #1a1a1a;
    --studio-text-secondary: #686876;
    --studio-text-tertiary: #58586c;
    --studio-muted: #515473;
    --studio-success: #65a34d;
    --studio-warning: #f59e0b;
    --studio-error: #dc2626;
  }

  /* Base styles */
  [hidden] {
    display: none !important;
  }

  button, input, select {
    font: inherit;
  }

  button {
    transition: none;
    font-size: 14px;
    border-radius: 6px;
    border: 1px solid transparent;
    padding: 6px 12px;
    cursor: pointer;
  }

  button:hover {
    opacity: 0.9;
  }

  button:focus-visible {
    outline: 2px solid var(--studio-accent);
    outline-offset: 2px;
  }

  button.primary {
    background: var(--studio-accent);
    color: white;
    border-color: var(--studio-accent);
  }

  button.primary:hover {
    background: var(--studio-accent-dark);
  }

  button.primary:focus-visible {
    box-shadow: 0 0 0 2px var(--studio-accent-light);
  }

  button:not(.primary):hover,
  button.active {
    background: var(--studio-bg-accent);
    color: var(--studio-accent);
    border-color: #8781e9;
  }

  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  button.selected {
    background: #ecebff;
    color: var(--studio-accent);
  }

  /* Header - white header with sophisticated blue logo */
  header {
    gap: 14px;
    background: var(--studio-bg-primary);
    border-bottom: 1px solid var(--studio-border);
    padding: 12px 24px;
    position: sticky;
    top: 0;
    z-index: 100;
  }

  header strong {
    font-weight: 700;
    margin: 0 auto 0 0;
    letter-spacing: -0.5px;
    font-size: 19px;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  header strong span {
    color: var(--studio-accent);
    font-weight: 700;
    font-size: 22px;
    font-family: monospace;
  }

  header > button {
    border: none;
    background: transparent;
    padding: 8px 12px;
    font-size: 14px;
    color: var(--studio-text-secondary);
  }

  header > button.active {
    color: var(--studio-accent);
    background: var(--studio-bg-accent);
  }

  /* Tabs with bottom border */
  #homeTab, #editTab, #qaTab {
    border-bottom: 3px solid transparent;
  }

  #homeTab.active, #editTab.active, #qaTab.active {
    border-bottom-color: var(--studio-accent);
  }

  /* Overview page */
  #overview .wrap {
    width: 100%;
    padding: clamp(16px, 4vw, 52px) clamp(12px, 3vw, 36px);
  }

  #overview .hero,
  #overview article,
  #overview .pages {
    border: 1px solid var(--studio-border);
    border-radius: 14px;
    padding: 24px;
    background: var(--studio-bg-primary);
    margin-bottom: 24px;
  }

  #overview .hero {
    padding: 32px;
    overflow-wrap: anywhere;
    background: var(--studio-bg-secondary);
  }

  #overview .hero h1 {
    font-size: 27px;
    letter-spacing: -1px;
    margin: 0 0 16px 0;
    font-weight: 700;
    color: var(--studio-text-primary);
  }

  #overview .hero p {
    line-height: 1.7;
    margin: 10px 0 22px;
    color: var(--studio-text-secondary);
  }

  #overview .hero button {
    padding: 12px 26px;
    font-weight: 600;
  }

  #overview .metrics article small,
  #overview .pages .route small.status {
    color: var(--studio-text-tertiary);
    font-size: 14px;
  }

  #overview .metrics article strong {
    font-size: 22px;
    margin: 12px 0;
    color: var(--studio-text-primary);
    font-weight: 700;
  }

  #overview .pages button.route {
    border: 0;
    border-radius: 0;
    border-top: 1px solid var(--studio-border-dark);
    padding: 16px 6px;
    text-align: left;
    gap: 20px;
    overflow-wrap: anywhere;
    font-size: 14px;
    background: transparent;
    width: 100%;
  }

  #overview .pages button.route:hover {
    background: var(--studio-bg-accent);
  }

  #overview .name {
    font-weight: 600;
    color: var(--studio-text-primary);
  }

  #overview .name small {
    display: block;
    font-weight: 400;
    margin-top: 6px;
    color: var(--studio-text-secondary);
  }

  #overview .percent {
    color: var(--studio-accent);
    font-weight: 600;
  }


  body{font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;letter-spacing:-.015em;color:#192339}
  header strong span{background:#3158da;color:white;border-radius:9px;width:31px;height:31px;display:grid;place-items:center;font-size:17px;letter-spacing:-1px}
  header>button.active{border-radius:0;background:white}
  #overview .hero{background:linear-gradient(110deg,#fff 43%,#eef3ff);position:relative;isolation:isolate;overflow:hidden}
  #overview .hero:after{content:'';position:absolute;right:8%;top:26%;width:115px;height:88px;border-radius:14px;transform:rotate(-12deg);border:2px solid #829df5;box-shadow:10px 10px #cedcff,20px 20px #89a7fb;z-index:-1;background:linear-gradient(#6289fa 0 0) 14px 16px/36% 6px,linear-gradient(#b3c8ff 0 0) 14px 37px/70% 5px,linear-gradient(#b3c8ff 0 0) 14px 53px/55% 5px,white;background-repeat:no-repeat}
  #overview .hero>*{max-width:70%}
  #overview .metrics article{margin:0}
  #overview .metrics article,#overview .hero,#overview .pages{border-color:#e0e5f0;box-shadow:0 3px 10px #19295404}
  #overview .wrap{max-width:1024px}
  #overview .metrics article strong{font-variant-numeric:tabular-nums}
  #overview .hero button.primary,button.primary,#save{background:#3158da;color:#fff;border-color:#3158da;border-radius:8px;font-weight:600}
  #overview .hero button.primary:hover,button.primary:hover,#save:hover{background:#2449ba}
  nav .file-buttons button.selected{background:#eef3ff;color:#234bbd}
  #plain{background:#f8faff}
  #request{background:white;color:#1a2641}
  #request:focus, .versionTools input:focus{outline:2px solid #7797ef}
  #final{background:#f7f9ff;border:1px solid #dae2f4;padding:15px;border-radius:10px;margin:12px 0;font-size:14px}
  #final summary{cursor:pointer;font-weight:600}
  #final .row{margin:14px 0;justify-content:flex-start;gap:16px}
  #final small,#finalResult{display:block;line-height:1.65;margin-top:6px}
  #finalResult:empty{display:none}
  #final input{vertical-align:middle}
  @media(max-width:1100px){header{padding:8px 12px;gap:4px}header>button{padding:8px}body{grid-template-rows:auto minmax(0,1fr) 45px}#overview .hero:after{display:none}#overview .hero>*{max-width:100%}}
  @media(max-width:768px){header{position:static}header strong{flex-basis:100%;margin-bottom:6px}#overview .hero{padding:20px}#overview .hero h1{font-size:22px}#overview .metrics{gap:8px}#overview .metrics article{padding:13px}#overview .metrics article strong{font-size:17px}#overview .pages .route{grid-template-columns:1fr auto}#editor{height:auto}#plain{padding:16px}}
`
