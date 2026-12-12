import * as D from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

export function Modal({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild><motion.div className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} /></D.Overlay>
            <D.Content asChild>
              <motion.div className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-[14px] border border-line bg-paper p-6 shadow-[0_20px_50px_-20px_rgba(120,98,127,.45)]"
                initial={{ opacity: 0, scale: 0.97, x: '-50%', y: '-48%' }} animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }} exit={{ opacity: 0, scale: 0.97, x: '-50%', y: '-48%' }}
                transition={{ duration: 0.15 }}>
                <D.Title className="font-display text-xl">{title}</D.Title>
                <D.Description className="mt-1 text-sm text-muted">{description ?? ' '}</D.Description>
                <div className="mt-4">{children}</div>
                <D.Close aria-label="Close" className="absolute right-4 top-4 rounded-full p-1.5 text-muted hover:bg-powder"><X size={16} /></D.Close>
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}
