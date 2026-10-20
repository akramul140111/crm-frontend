import type { InputHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';
import { fieldClass } from './field-class';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(fieldClass, 'h-9 py-0', className)} />;
}
