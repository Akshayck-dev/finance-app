'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
const items = [
  { href: '/', label: 'Home', icon: '🏠' },
  { href: '/transactions', label: 'Activity', icon: '🧾' },
  { href: '/reports', label: 'Reports', icon: '📊' },
  { href: '/loans', label: 'Loans', icon: '💳' },
  { href: '/accounts', label: 'Accounts', icon: '🏦' },
  { href: '/settings', label: 'Settings', icon: '⚙️' },
];
export default function Nav() {
  const p = usePathname();
  if (p.startsWith('/login') || p.startsWith('/signup') || p.startsWith('/reset-password') || p.startsWith('/setup')) return null;
  return (<nav className="fixed bottom-0 inset-x-0 z-40"><div className="mx-auto max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
    {items.map((i) => (<Link key={i.href} href={i.href} className={`py-3 text-center text-xs ${p === i.href ? 'text-emerald-600 font-bold' : 'text-slate-500'}`}><div className="text-xl leading-none">{i.icon}</div>{i.label}</Link>))}
  </div></nav>);
}
