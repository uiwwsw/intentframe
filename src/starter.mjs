export const starter = {
  'routes/home/page.md': `# IntentFrame

## Basic

- Path: /
- Title: IntentFrame
- Description: A minimal vanilla JavaScript framework for building intent-driven web applications
- Robots: index
- Visibility: public

## Requirements

- Vanilla JavaScript (no external dependencies)
- Responsive design
- Accessible interactive components

## Design

Clean, minimal aesthetic with focus on usability.

## Owns

- src/index.html
- src/style.css

## Acceptance

- HTML \`<title>IntentFrame</title>\` matches page.md title
- Meta description and robots tag present and correct
- No external dependencies
- Functional button toggling "Next steps" panel via inline JS

## Implementation

The welcome page should feature:
- Clear headline introducing IntentFrame
- Brief description of the framework
- Call-to-action button
- Collapsible "Next steps" panel that reveals additional information when clicked
- Mobile-responsive layout
- Keyboard-accessible navigation
`,
  'src/index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>IntentFrame</title>
  <meta name="description" content="A minimal vanilla JavaScript framework for building intent-driven web applications">
  <meta name="robots" content="index">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <h1>Welcome to IntentFrame</h1>
    <p>A minimal vanilla JavaScript framework for building intent-driven web applications.</p>
    <button type="button" id="toggle-btn" aria-expanded="false" aria-controls="next-steps">
      Show Next Steps
    </button>
    <section id="next-steps" hidden>
      <h2>Next Steps</h2>
      <ul>
        <li>Create your first route in <code>routes/home/page.md</code></li>
        <li>Run the development server to see your changes</li>
        <li>Build and deploy your application</li>
      </ul>
    </section>
  </main>
  <script>
    const btn = document.getElementById('toggle-btn');
    const panel = document.getElementById('next-steps');
    btn.addEventListener('click', () => {
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', !isExpanded);
      panel.hidden = isExpanded;
      btn.textContent = isExpanded ? 'Show Next Steps' : 'Hide Next Steps';
    });
  </script>
</body>
</html>`,
  'src/style.css': `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  line-height: 1.6;
  color: #333;
  background-color: #fff;
  padding: 2rem;
}

main {
  max-width: 600px;
  margin: 0 auto;
}

h1 {
  font-size: 2rem;
  margin-bottom: 1rem;
  color: #0066cc;
}

h2 {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
  margin-top: 1.5rem;
  color: #333;
}

p {
  margin-bottom: 1.5rem;
  color: #666;
}

button {
  background-color: #0066cc;
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  font-size: 1rem;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.2s;
}

button:hover {
  background-color: #0052a3;
}

button:focus {
  outline: 2px solid #0066cc;
  outline-offset: 2px;
}

ul {
  list-style-position: inside;
  padding-left: 1.5rem;
}

li {
  margin-bottom: 0.5rem;
}

code {
  background-color: #f5f5f5;
  padding: 0.125rem 0.25rem;
  border-radius: 3px;
  font-family: 'Courier New', Courier, monospace;
  font-size: 0.875rem;
}

@media (max-width: 600px) {
  body {
    padding: 1rem;
  }

  main {
    padding: 0;
  }

  h1 {
    font-size: 1.5rem;
  }
}`,
  'project.md': `# IntentFrame Starter

A minimal vanilla JavaScript framework for building intent-driven web applications.

## Overview

IntentFrame is a lightweight framework that focuses on creating web applications driven by user intent. This starter provides a basic welcome page demonstrating key concepts.

## Structure

\`src/\` - Application source files
\`routes/\` - Page content and routing

## Getting Started

1. Open \`src/index.html\` in a browser
2. Click the "Show Next Steps" button
3. Use screen reader navigation or keyboard tab to test accessibility
`,
}
