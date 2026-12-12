import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import * as DM from '@radix-ui/react-dropdown-menu';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/auth/auth';
import { navFor } from './nav';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <div className="px-3 pb-4 pt-2 font-display text-lg leading-tight text-brand-700">Room for<br />Thought</div>
      {navFor(user!.role).map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} onClick={onNavigate}
          className={({ isActive }) => cn('relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-brand-50 hover:text-ink', isActive && 'text-brand-700 font-medium')}>
          {({ isActive }) => (<>
            {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 -z-0 rounded-lg bg-brand-50" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <Icon size={18} className="relative" /><span className="relative">{label}</span>
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth(); const [open, setOpen] = useState(false); const loc = useLocation();
  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block"><Sidebar /></aside>
      <AnimatePresence>
        {open && (<>
          <motion.div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.aside className="fixed inset-y-0 left-0 z-40 w-64 bg-surface shadow-xl lg:hidden" initial={{ x: -256 }} animate={{ x: 0 }} exit={{ x: -256 }} transition={{ duration: 0.2 }}>
            <Button variant="ghost" size="icon" aria-label="Close menu" className="absolute right-2 top-2" onClick={() => setOpen(false)}><X size={18} /></Button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </motion.aside>
        </>)}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={18} /></Button>
          <div className="lg:flex-1" />
          <DM.Root>
            <DM.Trigger className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-brand-50">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">{user!.name.slice(0, 1).toUpperCase()}</span>
              <span className="hidden sm:block">{user!.name}</span>
            </DM.Trigger>
            <DM.Portal>
              <DM.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-line bg-surface p-1 shadow-lg data-[state=open]:animate-in">
                <div className="px-3 py-2 text-xs text-muted">{user!.email}</div>
                <DM.Item onSelect={() => void logout()} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-brand-50"><LogOut size={14} />Sign out</DM.Item>
              </DM.Content>
            </DM.Portal>
          </DM.Root>
        </header>
        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} className="mx-auto max-w-6xl p-4 sm:p-8" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
