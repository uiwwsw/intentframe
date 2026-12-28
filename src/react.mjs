export const reactFiles = {
  'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="Build from a page brief." />
  <meta name="robots" content="index" />
  <title>IntentFrame</title>
  <script src="/intentframe-loading.js"></script>
  <script type="module" src="/src/main.tsx"></script>
</head>
<body>
  <div id="root"></div>
</body>
</html>`,
  'src/main.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import Home from './App.tsx';
const pages = import.meta.glob<{default: React.ComponentType}>('./pages/**/index.tsx', { eager:true });
const route = decodeURIComponent(location.pathname).replace(/\\/$/, '');
const App = route ? pages['./pages'+route+'/index.tsx']?.default : Home;
if (!App) throw new Error('Unknown page');

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
  'src/App.tsx': `import React from 'react';

export default function App() {
  return (
    <div style={{
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      minHeight: '100vh',
      margin: 0,
      padding: '2rem',
      backgroundColor: '#f8fafc',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#1e293b'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '2rem',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        maxWidth: '400px',
        width: '100%',
        textAlign: 'center'
      }}>
        <h1 style={{
          fontSize: '2rem',
          fontWeight: 600,
          margin: '0 0 0.5rem',
          color: '#0f172a'
        }}>
          IntentFrame
        </h1>
        <p style={{
          fontSize: '1rem',
          margin: '0 0 1.5rem',
          color: '#64748b'
        }}>
          Build from a page brief.
        </p>
        <details style={{ textAlign: 'left' }}>
          <summary style={{
            cursor: 'pointer',
            padding: '0.5rem 0',
            fontWeight: 500,
            color: '#334155',
            listStyle: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
            Next Steps
          </summary>
          <ul style={{
            margin: '1rem 0 0 1.5rem',
            paddingLeft: 0,
            color: '#475569'
          }}>
            <li style={{ marginBottom: '0.5rem' }}>Edit the brief in routes/page.md.</li>
            <li style={{ marginBottom: '0.5rem' }}>Update the layout in .intentframe/app/src/.</li>
          </ul>
        </details>
      </div>
    </div>
  );
}`,
}
