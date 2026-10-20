import type { TextareaHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';
import { fieldClass } from './field-class';

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(fieldClass, className)} />;
}
