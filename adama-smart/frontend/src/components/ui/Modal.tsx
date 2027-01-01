import type { ComponentProps } from 'react';
import { cn } from './cn';

/** Dark background that centres a dialog. Put a <Card> inside for the dialog itself. */
export function Modal({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm',
        className
      )}
      {...props}
    />
  );
}
