import './globals.css';
import type { Metadata, Viewport } from 'next';
import Nav from '../components/Nav';
export const metadata: Metadata = { title: 'Personal Finance', description: 'Where your money comes from, where it goes, and how much you save.', manifest: '/manifest.webmanifest', appleWebApp: { capable: true, title: 'Finance', statusBarStyle: 'default' } };
export const viewport: Viewport = { themeColor: '#059669', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" suppressHydrationWarning><head><link rel="apple-touch-icon" href="/icons/icon-192.png" /><meta name="apple-mobile-web-app-capable" content="yes" /></head>
  <body><script dangerouslySetInnerHTML={{ __html: `try{document.documentElement.classList.toggle('dark',localStorage.getItem('pf-dark')==='1'||(localStorage.getItem('pf-dark')===null&&matchMedia('(prefers-color-scheme: dark)').matches))}catch(e){}` }} />
  <div className="mx-auto max-w-lg min-h-screen pb-28 px-4 pt-4">{children}</div><Nav /></body></html>);
}
