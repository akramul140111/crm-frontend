import type { SelectHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';
import { fieldClass } from './field-class';

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cx(fieldClass, 'h-9 py-0', className)}>
      {children}
    </select>
  );
}
