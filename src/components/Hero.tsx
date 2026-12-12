import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Code2, Trophy, ExternalLink } from 'lucide-react';
import { GithubIcon, LinkedinIcon } from './icons';
import { DecryptCycle } from './fx/Decrypt';
import { gsap, SplitText, useGSAP, reducedMotion } from '../lib/motion';
import { scrollToId } from '../lib/scroll';
import { onReady, useAppReady, markDone } from '../lib/ready';

const typingPhrases = [
  'I build platforms on Kubernetes and AWS',
  'I automate Kubernetes upgrades, with rollback',
  'I automate delivery: CI, GitOps, Terraform',
  'I build AI agents whose answers are checked in code',
  'I build full-stack and ML systems',
  'LeetCode Knight | Top 3% globally',
];

const socialLinks = [
  { label: 'GitHub', href: 'https://github.com/DSurya11', icon: <GithubIcon size={18} /> },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/surya-dantuluri-2a2b4a280/', icon: <LinkedinIcon size={18} /> },
  { label: 'LeetCode', href: 'https://leetcode.com/u/this_is_surya/', icon: <Trophy size={18} /> },
  { label: 'Codeforces', href: 'https://codeforces.com/profile/_.surya._', icon: <Code2 size={18} /> },
  { label: 'CodeChef', href: 'https://www.codechef.com/users/this_is_surya', icon: <ExternalLink size={18} /> },
];

const rise = (delay: number, ready: boolean) => ({
  initial: { opacity: 0, y: 20 },
  animate: ready ? { opacity: 1, y: 0 } : undefined,
  transition: { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] as const },
});

// Editorial cover: the real photo stands in front of a giant name. Depth comes from scrolling
// (name and photo travel at different speeds), never from the mouse.
export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const appReady = useAppReady();
  // The intro (name, photo, then the words) starts only when it can really be seen.
  const [started, setStarted] = useState(false);
  const ready = appReady && (started || reducedMotion());

  useGSAP(
    () => {
      if (reducedMotion()) return;
      const split = SplitText.create('.hero-name', { type: 'chars', tag: 'span', charsClass: 'split-char', aria: 'none' });
      // Motion starts a beat after setup, once the page's startup work has finished.
      const intro = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
      intro
        .from(split.chars, { yPercent: 105, rotateX: -80, transformOrigin: '50% 100%', stagger: 0.06, duration: 1.4 }, 0.35)
        .fromTo('.hero-person', { clipPath: 'inset(100% 0% 0% 0%)', y: 60 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 1.6 }, 0.6);
      // Plays once the loading screen lifts, but never unseen: it also waits until the photo is
      // decoded and the font is loaded (a slow network can outlast the loader's 1.6 s cap), and
      // until the tab is on screen (a page opened in a background tab used to finish its intro
      // there). Capped at 6 s, so a failed image can't keep the hero hidden.
      let cancelled = false;
      const off = onReady(() => {
        const img = root.current!.querySelector<HTMLImageElement>('.hero-person')!;
        const photo = new Promise<void>((res) => {
          if (img.complete) return res();
          img.addEventListener('load', () => res(), { once: true });
          img.addEventListener('error', () => res(), { once: true });
        }).then(() => img.decode().catch(() => {}));
        const font = document.fonts?.load('900 1em "Inter Variable"').catch(() => {}) ?? Promise.resolve();
        const cap = new Promise<void>((res) => window.setTimeout(res, 6000));
        const visible = () =>
          new Promise<void>((res) => {
            if (document.visibilityState === 'visible') return res();
            const on = () => {
              if (document.visibilityState !== 'visible') return;
              document.removeEventListener('visibilitychange', on);
              res();
            };
            document.addEventListener('visibilitychange', on);
          });
        Promise.race([Promise.all([photo, font]), cap])
          .then(visible)
          .then(() => {
            // Two frames later, so the first frames of the intro aren't lost to startup work.
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (cancelled) return;
                intro.play();
                setStarted(true);
              }),
            );
          });
      });

      const out = { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true };
      // Transform and opacity only while scrolling: anything that changes layout (like letter
      // spacing on 400px type) has to re-lay-out and repaint the text every frame.
      gsap.to('.hero-name', { yPercent: -18, scale: 0.96, ease: 'none', scrollTrigger: out });
      gsap.to('.hero-person', { yPercent: -14, scale: 1.04, ease: 'none', scrollTrigger: out });
      gsap.to('.hero-copy', { y: -60, opacity: 0, ease: 'none', scrollTrigger: { ...out, end: '60% top' } });
      return () => {
        cancelled = true;
        off();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} id="hero" className="relative overflow-hidden pt-24 lg:h-[100svh] lg:min-h-[680px] lg:pt-0">
      {/* A soft pool of light behind the subject, like a studio backdrop. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 45% 55% at 64% 55%, rgba(226,232,240,0.07), transparent 70%)' }}
      />

      {/* Layer 1 (back): the name. */}
      <div className="pointer-events-none relative z-0 flex select-none justify-center lg:absolute lg:inset-x-0 lg:top-[11svh]">
        <p className="hero-name hero-name-size will-change-transform font-black uppercase leading-[0.78] tracking-[-0.045em] text-[#e9edf2] [perspective:800px]" aria-hidden>
          Surya
        </p>
      </div>

      {/* Layer 2: the photo, overlapping the bottom of the letters. */}
      <img
        src="/surya-cutout.webp"
        alt="Surya Dantuluri"
        width={715}
        height={1100}
        fetchPriority="high"
        ref={(img) => {
          if (img?.complete) markDone('hero-photo');
        }}
        onLoad={() => markDone('hero-photo')}
        onError={() => markDone('hero-photo')}
        className="hero-person will-change-transform relative z-10 mx-auto -mt-[13vw] block h-[64svh] w-auto max-w-none origin-bottom lg:absolute lg:bottom-0 lg:left-[64%] lg:mt-0 lg:h-[86svh] lg:-translate-x-1/2"
        style={{ maskImage: 'linear-gradient(to bottom, #000 72%, transparent 98%)', WebkitMaskImage: 'linear-gradient(to bottom, #000 72%, transparent 98%)' }}
      />

      {/* Layer 3 (front): the words and actions. */}
      <div className="hero-copy page-x relative z-20 -mt-24 pb-14 text-center lg:absolute lg:inset-x-0 lg:bottom-0 lg:mt-0 lg:pb-16 lg:text-left">
        <div className="lg:max-w-[34rem]">
          <motion.div {...rise(0.6, ready)}>
            <span className="hero-badge mb-5 inline-flex items-center gap-2 rounded-full border border-[#00d4ff55] bg-black/85 px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[#00d4ff] sm:text-xs sm:tracking-widest">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00d4ff] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00d4ff]" />
              </span>
              Open to full-time roles from 2027
            </span>
          </motion.div>

          <h1 className="text-2xl font-semibold text-white sm:text-3xl">
            Hi, I'm Surya
          </h1>
          <motion.p {...rise(0.7, ready)} className="hero-typing mt-2 flex min-h-[2.6em] items-start justify-center font-mono text-lg text-slate-300 sm:text-2xl lg:justify-start">
            <span>
              <span className="text-[#00d4ff]">&gt; </span>
              <DecryptCycle phrases={typingPhrases} />
              <span className="ml-1 inline-block h-[1.05em] w-[0.5em] animate-[blink_1s_steps(1)_infinite] bg-[#00d4ff] align-middle" />
            </span>
          </motion.p>
          <p className="mb-8 mt-1 text-slate-400 sm:text-lg">
            Final year CSE @ <span className="font-medium text-slate-200">IIITDM Jabalpur</span> &nbsp;|&nbsp; CPI{' '}
            <span className="font-semibold text-[#00d4ff]">8.1</span>
          </p>

          <motion.div {...rise(0.85, ready)} className="hero-actions mb-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
            <button
              onClick={() => scrollToId('#projects')}
              className="group relative overflow-hidden rounded-lg bg-[#00d4ff] px-7 py-3.5 text-sm font-semibold text-[#0a0a0f] transition-colors hover:bg-[#33ddff]"
            >
              <span className="relative z-10">View Projects</span>
              <span className="absolute inset-0 -translate-x-full skew-x-12 bg-white/40 transition-transform duration-700 group-hover:translate-x-full" />
            </button>
            <a
              href="https://drive.google.com/file/d/1OnWTHYiekFKXI4mdxLkn_Xm9-qNFXkOA/view?usp=sharing"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-[#00d4ff77] bg-black/80 px-7 py-3.5 text-sm font-semibold text-[#00d4ff] transition-colors duration-200 hover:bg-[#00d4ff18]"
            >
              Download Resume
            </a>
          </motion.div>

          <motion.div {...rise(1, ready)} className="hero-socials flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            {socialLinks.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                title={s.label}
                aria-label={s.label}
                className="hero-social flex items-center gap-2 rounded-lg border border-[#ffffff20] bg-black/80 px-3.5 py-2 text-sm text-slate-400 transition-colors duration-200 hover:border-[#00d4ff66] hover:text-[#00d4ff]"
              >
                {s.icon}
                <span className="hidden sm:inline">{s.label}</span>
              </a>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
