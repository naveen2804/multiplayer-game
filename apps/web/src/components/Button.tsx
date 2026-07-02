import { motion, type HTMLMotionProps } from 'framer-motion';

type Variant = 'primary' | 'ghost';

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: Variant;
}

const styles: Record<Variant, string> = {
  primary:
    'bg-gradient-to-br from-ember to-[hsl(28,95%,58%)] text-ink-950 font-semibold shadow-[0_8px_32px_-8px_rgba(255,93,77,0.55)]',
  ghost:
    'border border-ink-600 bg-ink-900/60 text-cream backdrop-blur-sm hover:border-ink-600/0 hover:bg-ink-700/70',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      className={`cursor-pointer rounded-full px-6 py-3 text-sm tracking-wide transition-colors disabled:pointer-events-none disabled:opacity-40 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
