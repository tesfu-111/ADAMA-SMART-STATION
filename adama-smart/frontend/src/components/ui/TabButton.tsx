import type { ComponentProps } from 'react';
import { cn } from './cn';

const looks = {
  /** Selected tab is filled with the main colour */
  solid: { on: 'bg-primary text-primary-ink', off: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900' },
  /** Selected tab is white. Use inside a grey bar */
  segment: { on: 'bg-white text-slate-900 shadow-sm', off: 'text-slate-600 hover:text-slate-900' },
  /** Choices with a border, such as filters */
  outline: {
    on: 'border border-primary bg-primary text-primary-ink',
    off: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  },
};

export interface TabButtonProps extends ComponentProps<'button'> {
  active: boolean;
  look?: keyof typeof looks;
}

/** One tab or filter choice. The parent decides which one is active. */
export function TabButton({ active, look = 'solid', className, ...props }: TabButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        'disabled:cursor-not-allowed disabled:opacity-50',
        active ? looks[look].on : looks[look].off,
        className
      )}
      {...props}
    />
  );
}
