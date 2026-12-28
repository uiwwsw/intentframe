const nextFiles = {
  'src/app/layout.tsx': `import { Metadata } from 'next';
import Script from 'next/script';

export const metadata: Metadata = {
  title: 'IntentFrame',
  description: 'Build from a page brief.',
  robots: {
    index: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Script src="/intentframe-loading.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}`,
  'src/app/page.tsx': `export default function HomePage() {
  return (
    <div style={styles.container}>
      <div style={styles.content}>
        <h1 style={styles.title}>IntentFrame</h1>
        <p style={styles.description}>Build from a page brief.</p>
        <details>
          <summary>Next steps</summary>
          <p>Edit routes/page.md and .intentframe/app/src/</p>
        </details>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '2rem',
    backgroundColor: '#f8fafc',
  } as React.CSSProperties,
  content: {
    textAlign: 'center' as const,
    maxWidth: '600px',
    margin: '0 auto',
  } as React.CSSProperties,
  title: {
    fontSize: '3rem',
    fontWeight: 700,
    margin: '0 0 1rem',
    background: 'linear-gradient(to right, #0ea5e9, #64748b)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    backgroundClip: 'text',
  } as React.CSSProperties,
  description: {
    fontSize: '1.25rem',
    color: '#64748b',
    margin: '0 0 2rem',
  } as React.CSSProperties,
};`,
}

export { nextFiles }
