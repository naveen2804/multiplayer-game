import { useState } from 'react';
import { motion } from 'framer-motion';

/** The room code as big letter tiles, click-to-copy the share link. */
export function CodeTiles({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const link = `${window.location.origin}/room/${code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard can fail on non-HTTPS mobile; the code is visible anyway.
    }
  };

  return (
    <button onClick={copy} className="group cursor-pointer" title="Copy invite link">
      <div className="flex gap-2">
        {code.split('').map((ch, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, rotateX: 90 }}
            animate={{ opacity: 1, rotateX: 0 }}
            transition={{ delay: 0.3 + i * 0.08, type: 'spring', stiffness: 200, damping: 16 }}
            className="flex h-14 w-12 items-center justify-center rounded-xl border border-ink-600 bg-ink-800 font-display text-3xl font-semibold text-cream shadow-inner transition-colors group-hover:border-ember/60 sm:h-16 sm:w-14"
          >
            {ch}
          </motion.span>
        ))}
      </div>
      <p className="mt-2 text-xs text-cream-dim transition-colors group-hover:text-cream">
        {copied ? '✓ invite link copied' : 'tap to copy invite link'}
      </p>
    </button>
  );
}
