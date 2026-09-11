import type { Metadata } from 'next';
import { Geist } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Mandigo Backoffice',
  description: 'Build programmes, assign them to members, and track progress.',
};

/* Runs before the first paint so a dark-mode user never sees a white flash.
   It has to be inline and blocking -- a React effect runs too late. */
const noFlashTheme = `
(function () {
  try {
    var saved = localStorage.getItem('mandigo-theme');
    var dark = saved ? saved === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* suppressHydrationWarning because browser extensions rewrite the first
            script in <head>, and React reports the swap as a mismatch it
            "won't patch up" -- noise that buries real hydration bugs. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: noFlashTheme }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
