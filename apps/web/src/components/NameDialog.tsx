import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from './Button';
import { TextInput } from './TextInput';
import { loadLastName, saveLastName } from '../lib/session';

interface NameDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  cta: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
}

export function NameDialog({
  open,
  title,
  subtitle,
  cta,
  busy,
  error,
  onSubmit,
  onClose,
}: NameDialogProps) {
  const [name, setName] = useState(loadLastName);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    saveLastName(trimmed);
    onSubmit(trimmed);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-6 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 12, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="w-full max-w-sm rounded-3xl border border-ink-700 bg-ink-900 p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-2xl font-semibold">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-cream-dim">{subtitle}</p>}
            <form
              className="mt-6 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <TextInput
                autoFocus
                maxLength={24}
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {error && <p className="text-sm text-ember">{error}</p>}
              <Button type="submit" disabled={!name.trim() || busy}>
                {busy ? 'One sec…' : cta}
              </Button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
