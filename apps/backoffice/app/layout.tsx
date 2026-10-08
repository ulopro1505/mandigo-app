import type { Metadata } from 'next';
import { Manrope } from 'next/font/google';
import './globals.css';

// The same face as the member app, so the two read as one product.
const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin', 'latin-ext'],
});

export const metadata: Metadata = {
  title: 'Mandigo Coach',
  description: 'Build programmes, assign them to members, and track progress.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
