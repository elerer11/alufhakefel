import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'violet' | 'danger';
const styles: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-extrabold',
  secondary: 'bg-surface-2 border border-line font-bold',
  ghost: 'border border-line font-bold',
  violet: 'bg-[color:var(--violet)] text-[color:var(--violet-ink)] font-extrabold',
  danger: 'border-2 border-[color:var(--rose)] font-bold',
};

export function Button({ variant = 'secondary', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; children: ReactNode; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button type="button" className={`touch-target rounded-2xl px-4 py-3 disabled:opacity-40 ${styles[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}
