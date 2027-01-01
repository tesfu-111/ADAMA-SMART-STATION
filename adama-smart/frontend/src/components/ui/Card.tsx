import type { ComponentPropsWithRef, ElementType } from 'react';
import { cn } from './cn';

type CardProps<T extends ElementType> = { as?: T } & Omit<ComponentPropsWithRef<T>, 'as'>;

/** White box with a border. Use `as` to choose the HTML tag, for example as="section". */
export function Card<T extends ElementType = 'div'>({ as, className, ...props }: CardProps<T>) {
  const Tag: ElementType = as ?? 'div';
  return <Tag className={cn('rounded-xl border border-slate-200 bg-white', className)} {...props} />;
}
