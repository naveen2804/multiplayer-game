import { forwardRef, type InputHTMLAttributes } from 'react';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className = '', ...props }, ref) {
    return (
      <input
        ref={ref}
        className={`w-full rounded-2xl border border-ink-600 bg-ink-900/70 px-5 py-3.5 text-cream placeholder:text-cream-dim/60 outline-none backdrop-blur-sm transition-all focus:border-ember/70 focus:shadow-[0_0_0_4px_rgba(255,93,77,0.15)] ${className}`}
        {...props}
      />
    );
  }
);
