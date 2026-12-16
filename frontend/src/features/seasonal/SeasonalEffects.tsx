import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Gift, Sparkles, X } from 'lucide-react';
import { useTheme } from '../settings/ThemeContext';
import { getNewYear, getSeason, getSeasonOverride, Season } from './season';

const CONFETTI_COLORS = ['#D4AF37', '#F5D76E', '#C0C0C0', '#E5E7EB', '#2C6291', '#9AC640'];

/** Draws one six-armed crystal snowflake onto a small offscreen canvas, reused for every flake. */
const makeSnowflakeSprite = (color: string, size = 96) => {
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  if (!g) return sprite;

  const r = size / 2 - 4;
  g.translate(size / 2, size / 2);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (let arm = 0; arm < 6; arm++) {
    g.save();
    g.rotate((arm * Math.PI) / 3);
    // main arm
    g.lineWidth = size * 0.07;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.stroke();
    // two pairs of side branches, the inner pair longer
    g.lineWidth = size * 0.055;
    for (const [at, len] of [[0.42, 0.3], [0.7, 0.2]] as const) {
      const y = -r * at;
      const l = r * len;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(-l * 0.75, y - l * 0.75);
      g.moveTo(0, y);
      g.lineTo(l * 0.75, y - l * 0.75);
      g.stroke();
    }
    // small diamond tip
    g.beginPath();
    g.moveTo(0, -r - size * 0.02);
    g.lineTo(-size * 0.04, -r + size * 0.05);
    g.lineTo(0, -r + size * 0.1);
    g.lineTo(size * 0.04, -r + size * 0.05);
    g.closePath();
    g.fill();
    g.restore();
  }

  // hollow centre ring like classic snowflake icons
  g.lineWidth = size * 0.06;
  g.beginPath();
  g.arc(0, 0, size * 0.09, 0, Math.PI * 2);
  g.stroke();
  return sprite;
};

interface Particle {
  alpha: number;
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  rotation: number;
  spin: number;
  color: string;
}

const usePrefersReducedMotion = () => {
  const [prefers, setPrefers] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const onChange = (event: MediaQueryListEvent) => setPrefers(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return prefers;
};

const bannerKey = (season: Season, year: number) => `imanya-season-banner-dismissed-${season}-${year}`;

const readDismissed = (key: string) => {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
};

/** Falling snow (Christmas) or confetti (New Year) drawn on one canvas that clicks pass through. */
const ParticleCanvas: React.FC<{ season: Season; dark: boolean }> = ({ season, dark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let frame = 0;
    let last = performance.now();

    const makeParticle = (startAnywhere: boolean): Particle => {
      const snow = season === 'christmas';
      return {
        x: Math.random() * width,
        y: startAnywhere ? Math.random() * height : -30,
        size: snow ? 10 + Math.random() * 16 : 4 + Math.random() * 4,
        speed: snow ? 20 + Math.random() * 35 : 50 + Math.random() * 60,
        alpha: snow ? 0.55 + Math.random() * 0.4 : 1,
        drift: snow ? 10 + Math.random() * 20 : 15 + Math.random() * 25,
        phase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * (snow ? 1.2 : 6),
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      };
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      const target = season === 'christmas' ? (width < 640 ? 18 : 40) : width < 640 ? 25 : 50;
      while (particles.length < target) particles.push(makeParticle(true));
      particles = particles.slice(0, target);
    };

    const flake = makeSnowflakeSprite(dark ? '#DCEFFB' : '#7FBFE3');

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += dt;
        p.y += p.speed * dt;
        p.x += Math.sin(p.phase) * p.drift * dt;
        p.rotation += p.spin * dt;

        if (p.y > height + 30 || p.x < -20 || p.x > width + 20) {
          particles[i] = makeParticle(false);
          continue;
        }

        if (season === 'christmas') {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.drawImage(flake, -p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        }
      }
      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else start();
    };

    resize();
    start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [season, dark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="seasonal-canvas"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
};

const GreetingStrip: React.FC<{ season: Season; year: number }> = ({ season, year }) => {
  const key = bannerKey(season, year);
  const [dismissed, setDismissed] = useState(() => readDismissed(key));

  useEffect(() => setDismissed(readDismissed(key)), [key]);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(key, 'true');
    } catch {
      // Hidden for this visit only when storage is unavailable.
    }
  };

  const closeButton = (
    <button
      type="button"
      onClick={dismiss}
      aria-label="Close greeting"
      className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
    >
      <X className="h-4 w-4" />
    </button>
  );

  if (season === 'christmas') {
    return (
      <div
        role="region"
        aria-label="Christmas greeting"
        className="relative overflow-hidden border-b border-[#D4AF37]/40 bg-gradient-to-r from-[#0B2E22] via-[#14532D] to-[#0B2E22] pb-3 pt-2 text-white"
      >
        {/* string of Christmas lights along the bottom edge */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-3">
          <svg className="absolute inset-x-0 top-0 h-2 w-full" preserveAspectRatio="none" viewBox="0 0 100 4">
            <path d="M0 0 Q 2.5 3 5 0 T 10 0 T 15 0 T 20 0 T 25 0 T 30 0 T 35 0 T 40 0 T 45 0 T 50 0 T 55 0 T 60 0 T 65 0 T 70 0 T 75 0 T 80 0 T 85 0 T 90 0 T 95 0 T 100 0" fill="none" stroke="#0A1F17" strokeWidth="0.4" />
          </svg>
          <div className="absolute inset-x-0 top-0.5 flex justify-around px-2">
            {Array.from({ length: 20 }, (_, i) => {
              const colors = ['#EF4444', '#FACC15', '#22C55E', '#3B82F6', '#F472B6'];
              const color = colors[i % colors.length];
              return (
                <span
                  key={i}
                  className={`season-bulb h-2.5 w-1.5 rounded-full ${i % 2 ? 'hidden sm:block' : ''}`}
                  style={{ backgroundColor: color, boxShadow: `0 0 6px 1px ${color}`, animationDelay: `${(i * 0.37) % 1.6}s` }}
                />
              );
            })}
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-10 sm:gap-4">
          <span aria-hidden="true" className="hidden text-lg sm:inline">🎄</span>
          <p className="flex flex-wrap items-baseline justify-center gap-x-2 text-center">
            <span className="season-gold-text font-serif text-lg font-bold italic sm:text-xl">Merry Christmas</span>
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80 md:inline">
              from Imanya Fancy Goods
            </span>
          </p>
          <Link
            to="/shop"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B91C1C] px-3 py-1 text-[11px] font-bold text-white shadow-md ring-1 ring-[#F5D76E]/50 transition-colors hover:bg-[#991B1B]"
          >
            <Gift className="h-3.5 w-3.5" />
            <span>Shop gifts</span>
            <ArrowRight className="hidden h-3 w-3 sm:block" />
          </Link>
          <span aria-hidden="true" className="hidden text-lg sm:inline">🎁</span>
        </div>
        {closeButton}
      </div>
    );
  }

  const sparkles = [
    { left: '4%', top: '25%', delay: '0s', size: 10 },
    { left: '12%', top: '60%', delay: '0.8s', size: 7 },
    { left: '22%', top: '20%', delay: '1.5s', size: 9 },
    { left: '78%', top: '30%', delay: '0.4s', size: 9 },
    { left: '87%', top: '65%', delay: '1.2s', size: 7 },
    { left: '94%', top: '22%', delay: '1.9s', size: 10 },
  ];

  return (
    <div
      role="region"
      aria-label="New Year greeting"
      className="relative overflow-hidden border-b border-[#D4AF37]/50 bg-gradient-to-r from-[#070B1F] via-[#1E1B4B] to-[#070B1F] py-2 text-white"
    >
      {sparkles.map((sparkle, i) => (
        <svg
          key={i}
          aria-hidden="true"
          viewBox="0 0 10 10"
          className={`season-sparkle pointer-events-none absolute ${i % 3 === 1 ? 'hidden sm:block' : ''}`}
          style={{ left: sparkle.left, top: sparkle.top, width: sparkle.size, height: sparkle.size, animationDelay: sparkle.delay }}
        >
          <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" fill="#F5D76E" />
        </svg>
      ))}

      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-10 sm:gap-4">
        <Sparkles aria-hidden="true" className="hidden h-4 w-4 text-[#F5D76E] sm:block" />
        <p className="flex flex-wrap items-baseline justify-center gap-x-2 text-center">
          <span className="font-serif text-base font-semibold italic text-white sm:text-lg">Happy New Year</span>
          <span className="season-gold-text text-xl font-black tracking-wider sm:text-2xl">{year}</span>
          <span className="hidden text-[11px] font-medium text-white/70 lg:inline">· Thank you for shopping with us</span>
        </p>
        <Link
          to="/shop"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F5D76E] px-3 py-1 text-[11px] font-bold text-[#1E1B4B] shadow-md transition-opacity hover:opacity-90"
        >
          <span>Shop new arrivals</span>
          <ArrowRight className="hidden h-3 w-3 sm:block" />
        </Link>
        <Sparkles aria-hidden="true" className="hidden h-4 w-4 text-[#F5D76E] sm:block" />
      </div>
      {closeButton}
    </div>
  );
};

/** Date-driven festive decorations for the storefront. Renders nothing out of season. */
export const SeasonalEffects: React.FC = () => {
  const { seasonalEffects, reducedMotion, resolvedTheme } = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();

  const now = new Date();
  const override = getSeasonOverride(window.location.search, import.meta.env.DEV);
  const season = override !== undefined ? override : getSeason(now);

  if (!season || !seasonalEffects) return null;

  const showMotion = !reducedMotion && !prefersReducedMotion;

  return (
    <>
      <GreetingStrip season={season} year={getNewYear(now)} />
      {showMotion && <ParticleCanvas season={season} dark={resolvedTheme === 'dark'} />}
    </>
  );
};
