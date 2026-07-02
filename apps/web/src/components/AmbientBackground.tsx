import { motion } from 'framer-motion';

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

interface OrbProps {
  className: string;
  animate: { x: number[]; y: number[] };
  duration: number;
}

function Orb({ className, animate, duration }: OrbProps) {
  return (
    <motion.div
      className={`absolute rounded-full blur-3xl ${className}`}
      animate={animate}
      transition={{ duration, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
    />
  );
}

/** Slow-drifting gradient orbs + film grain. Sits behind every page. */
export function AmbientBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <Orb
        className="-top-40 -left-32 h-[34rem] w-[34rem] bg-[radial-gradient(circle,rgba(255,93,77,0.32),transparent_65%)]"
        animate={{ x: [0, 90, 20], y: [0, 50, 110] }}
        duration={26}
      />
      <Orb
        className="top-1/3 -right-48 h-[40rem] w-[40rem] bg-[radial-gradient(circle,rgba(167,139,250,0.26),transparent_65%)]"
        animate={{ x: [0, -70, -10], y: [0, 60, -40] }}
        duration={32}
      />
      <Orb
        className="-bottom-56 left-1/4 h-[36rem] w-[36rem] bg-[radial-gradient(circle,rgba(110,231,199,0.16),transparent_65%)]"
        animate={{ x: [0, 60, -50], y: [0, -60, 10] }}
        duration={38}
      />
      <div
        className="absolute inset-0 opacity-[0.05] mix-blend-overlay"
        style={{ backgroundImage: NOISE }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(10,9,19,0.85)_100%)]" />
    </div>
  );
}
