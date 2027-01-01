import type { ComponentProps } from 'react';
import { cn } from './cn';

const variants = {
  /** Main action of a screen or form */
  primary: 'bg-primary text-primary-ink hover:bg-primary-hover',
  /** Other actions: cancel, refresh, edit */
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  /** Strong action next to a primary one */
  dark: 'bg-primary-ink text-white hover:bg-primary-ink/90',
  /** Positive actions in lists: approve, verify */
  success: 'border border-brand-primary/40 bg-emerald-50 text-brand-primary hover:bg-emerald-100',
  /** Actions that need care: suspend, pause */
  warning: 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100',
  /** Delete, reject, emergency */
  danger: 'bg-red-700 text-white hover:bg-red-800',
  /** Delete or reject inside a list */
  dangerOutline: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  /** Icon buttons and quiet actions */
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  /** Looks like a text link */
  link: 'text-brand-primary hover:underline',
};

const sizes = {
  /** sm: inside tables and toolbars. md: normal. lg: main button of a page. icon: only an icon, no text */
  sm: 'min-h-8 whitespace-nowrap px-2.5 py-1 text-xs',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-11 px-5 py-2.5 text-sm',
  icon: 'size-8 shrink-0 p-0',
  iconLg: 'size-11 shrink-0 p-0',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        'disabled:cursor-not-allowed disabled:opacity-50',
        sizes[size],
        variants[variant],
        variant === 'link' && 'min-h-0 p-0 text-xs',
        className
      )}
      {...props}
    />
  );
}
