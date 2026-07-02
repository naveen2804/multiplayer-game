import { motion } from 'framer-motion';
import type { Player } from '@parlor/shared';

/** Deterministic pastel gradient from a name, so avatars are stable and unique-ish. */
function hueFromName(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

interface PlayerBadgeProps {
  player: Player;
  isHost: boolean;
  isYou: boolean;
}

export function PlayerBadge({ player, isHost, isYou }: PlayerBadgeProps) {
  const hue = hueFromName(player.name);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24, scale: 0.85 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="flex flex-col items-center gap-2"
    >
      <div className="relative">
        <div
          className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-semibold text-ink-950 shadow-lg"
          style={{
            background: `linear-gradient(135deg, hsl(${hue} 80% 70%), hsl(${(hue + 50) % 360} 75% 58%))`,
            opacity: player.connected ? 1 : 0.35,
          }}
        >
          {player.name.slice(0, 1).toUpperCase()}
        </div>
        <span
          className={`absolute -right-0.5 -bottom-0.5 h-4 w-4 rounded-full border-2 border-ink-950 ${
            player.connected ? 'bg-mint' : 'bg-cream-dim/50'
          }`}
        />
        {isHost && (
          <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-sm" title="Host">
            👑
          </span>
        )}
      </div>
      <div className="text-center">
        <p className="max-w-24 truncate text-sm font-medium">{player.name}</p>
        <p className="text-xs text-cream-dim">
          {isYou ? 'you' : player.connected ? 'here' : 'away'}
        </p>
      </div>
    </motion.div>
  );
}

/** Dashed placeholder for an unfilled seat. */
export function EmptySeat() {
  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center gap-2"
    >
      <motion.div
        className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-ink-600 text-cream-dim/50"
        animate={{ opacity: [0.4, 0.8, 0.4] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        ?
      </motion.div>
      <p className="text-xs text-cream-dim/60">waiting…</p>
    </motion.div>
  );
}
