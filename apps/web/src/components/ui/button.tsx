import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from '@radix-ui/react-slot';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const button = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none',
  { variants: {
      variant: { primary: 'bg-brand-600 text-white hover:bg-brand-700', secondary: 'bg-surface border border-line hover:bg-brand-50',
        ghost: 'hover:bg-brand-50', danger: 'bg-danger text-white hover:opacity-90' },
      size: { sm: 'h-8 px-3', md: 'h-10 px-4', icon: 'h-9 w-9' } },
    defaultVariants: { variant: 'primary', size: 'md' } });

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> { asChild?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...p }, ref) => {
  const C = asChild ? Slot : 'button';
  return <C ref={ref} className={cn(button({ variant, size }), className)} {...p} />;
});
