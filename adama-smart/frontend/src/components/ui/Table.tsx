import type { ComponentProps } from 'react';
import { cn } from './cn';

/** Put the table inside a <div className="overflow-x-auto"> so it can scroll on phones. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table className={cn('w-full border-collapse text-left text-xs tabular-nums', className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cn('border-b border-slate-200 bg-slate-50 text-slate-600', className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('divide-y divide-slate-100', className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn('transition-colors in-[tbody]:hover:bg-slate-50', className)} {...props} />;
}

/** Column title */
export function TableHeader({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cn('px-3 py-2.5 font-semibold', className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-3 py-2.5', className)} {...props} />;
}
