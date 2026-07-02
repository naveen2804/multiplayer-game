import { motion } from 'framer-motion';
import type { GameManifest } from '@parlor/shared';

const TAG_LABELS: Record<string, string> = {
  'couple-friendly': 'couple-friendly',
  party: 'party',
  quick: 'quick',
  creative: 'creative',
  deep: 'deep',
};

interface GameCardProps {
  game: GameManifest;
  onPlay: (game: GameManifest) => void;
  index: number;
}

export function GameCard({ game, onPlay, index }: GameCardProps) {
  const comingSoon = game.availability === 'coming-soon';
  return (
    <motion.article
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + index * 0.12, type: 'spring', stiffness: 120, damping: 18 }}
      whileHover={comingSoon ? undefined : { y: -6 }}
      onClick={() => !comingSoon && onPlay(game)}
      className={`accent-scope group relative overflow-hidden rounded-3xl border border-ink-700 bg-ink-900/70 p-7 backdrop-blur-md transition-shadow ${
        comingSoon
          ? 'opacity-70'
          : 'cursor-pointer hover:shadow-[0_24px_60px_-24px_var(--accent)]'
      }`}
      style={{ '--hue': game.hue } as React.CSSProperties}
    >
      <div
        className="absolute -top-24 -right-24 h-48 w-48 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-50"
        style={{ background: 'var(--accent)' }}
      />
      <div className="relative">
        <div className="mb-4 flex items-center justify-between">
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold tracking-wider uppercase"
            style={{ background: 'var(--accent-deep)', color: 'var(--accent-soft)' }}
          >
            {game.mode === 'realtime' ? '● Live' : '◐ Daily'}
          </span>
          <span className="text-xs text-cream-dim">
            {game.minPlayers === game.maxPlayers
              ? `${game.minPlayers} players`
              : `${game.minPlayers}–${game.maxPlayers} players`}
          </span>
        </div>
        <h3 className="font-display text-3xl font-semibold" style={{ color: 'var(--accent-soft)' }}>
          {game.name}
        </h3>
        <p className="mt-1 font-display text-lg text-cream italic">{game.tagline}</p>
        <p className="mt-3 text-sm leading-relaxed text-cream-dim">{game.description}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {game.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-ink-600 px-2.5 py-0.5 text-xs text-cream-dim"
            >
              {TAG_LABELS[tag] ?? tag}
            </span>
          ))}
          <span className="ml-auto text-sm font-medium" style={{ color: 'var(--accent)' }}>
            {comingSoon ? 'coming soon' : 'play →'}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
