import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-sans-condensed/600.css';
import '@opengrid/react/styles.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'OpenGrid demo',
  description: 'An open-source data grid for React and Next.js, shown with 100,000 rows of made-up people.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
