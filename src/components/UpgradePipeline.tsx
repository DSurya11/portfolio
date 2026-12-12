import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollTrigger, useGSAP, reducedMotion } from '../lib/motion';

// AMSense's upgrade pipeline (pipelines/upgrade.py), stage by stage, with the rollback branch it
// takes when pods never settle. Facts from PROJECT_PORTFOLIO.md §4.4. Played on click (and once
// when it scrolls into view); nothing follows the cursor.
type Stage = { key: string; name: string; how: string };

const main: Stage[] = [
  { key: 'm0', name: 'Preflight', how: 'Probes the server again and rebuilds the plan. Stops if the running chart changed since the preview: the browser is never trusted.' },
  { key: 'm1', name: 'Copy', how: 'SFTP from the build server to the target, into a folder whose name is checked against a safe pattern.' },
  { key: 'm2', name: 'Space', how: 'Prunes old backups, measures volume data with du and works out the disk left after the backup. If it is tight, it asks a person (15 min).' },
  { key: 'm3', name: 'Uninstall', how: 'helm uninstall --wait, then polls until the old pods are gone. Skipped on resume when no release exists.' },
  { key: 'm4', name: 'Backup', how: 'sudo tar --numeric-owner of every hostPath volume, the config file and the volume objects, then gzip -t to prove the archive reads back.' },
  { key: 'm5', name: 'Volumes', how: 'Only for a type change, or when chosen: deletes the volume claims and waits for the volumes to go.' },
  { key: 'm6', name: 'Config', how: 'Atomic write (temp file + rename), a .bak copy, read back, and a key-by-key diff with secrets hidden.' },
  { key: 'm7', name: 'Deploy', how: "Streams the product's deploy script (20 min cap). Success is decided by helm list, not by the script's output." },
  { key: 'm8', name: 'Stabilize', how: 'Polls every 20 s against the highest desired pod count seen per workload, so a scaled-down workload cannot fake success.' },
  { key: 'm9', name: 'Verify', how: 'Helm release deployed and every pod ready, then a forced fleet re-sync.' },
  { key: 'm10', name: 'GUI check', how: 'Headless Chromium (Playwright) logs in, opens the Version dialog, screenshots it and compares the version text.' },
];

const back: Stage[] = [
  { key: 'r0', name: 'Copy old', how: 'Rollback starts: the previous build is copied back to the server.' },
  { key: 'r1', name: 'Uninstall', how: 'The release that never settled is removed.' },
  { key: 'r2', name: 'Restore', how: 'Recreates the volumes pre-bound to their claims (claimRef) and untars the backed-up data into them.' },
  { key: 'r3', name: 'Deploy old', how: 'The previous build is deployed again.' },
  { key: 'r4', name: 'Verify', how: 'The same pod and Helm checks as an upgrade, now on the old version.' },
];

const all = [...main, ...back];
const byKey = Object.fromEntries(all.map((s) => [s.key, s]));
const label = (key: string) => (key.startsWith('m') ? `Stage ${String(Number(key.slice(1)) + 1).padStart(2, '0')}` : `Rollback ${Number(key.slice(1)) + 1}`);

type Mode = 'upgrade' | 'rollback';
const sequences: Record<Mode, string[]> = {
  upgrade: main.map((s) => s.key),
  rollback: [...main.slice(0, 9).map((s) => s.key), ...back.map((s) => s.key)],
};

const edges: [string, string][] = [
  ...main.slice(1).map((s, i): [string, string] => [main[i].key, s.key]),
  ['m8', 'r0'],
  ...back.slice(1).map((s, i): [string, string] => [back[i].key, s.key]),
];

const R = 14;
type Pt = { x: number; y: number; lx: number; ly: number; anchor: 'start' | 'middle' | 'end' };

// Wide screens: the upgrade runs left to right and the rollback comes back underneath, right to
// left. Phones: the upgrade runs down and the rollback climbs back up beside it.
function layout(vertical: boolean): { w: number; h: number; at: Record<string, Pt> } {
  const at: Record<string, Pt> = {};
  if (vertical) {
    // Upgrade labels sit left of their column and rollback labels right of theirs, so the branch
    // between the two columns crosses no text.
    main.forEach((s, i) => (at[s.key] = { x: 126, y: 30 + i * 54, lx: 102, ly: 30 + i * 54 + 4, anchor: 'end' }));
    back.forEach((s, i) => (at[s.key] = { x: 208, y: 30 + (8 - i) * 54, lx: 232, ly: 30 + (8 - i) * 54 + 4, anchor: 'start' }));
    return { w: 330, h: 600, at };
  }
  // Upgrade labels above the row, rollback labels below, so the branch down from Stabilize crosses no text.
  main.forEach((s, i) => (at[s.key] = { x: 56 + i * 88.8, y: 72, lx: 56 + i * 88.8, ly: 42, anchor: 'middle' }));
  back.forEach((s, i) => (at[s.key] = { x: 56 + (8 - i) * 88.8, y: 196, lx: 56 + (8 - i) * 88.8, ly: 236, anchor: 'middle' }));
  return { w: 1000, h: 258, at };
}

function segment(a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  return `M ${a.x + ux * (R + 3)} ${a.y + uy * (R + 3)} L ${b.x - ux * (R + 3)} ${b.y - uy * (R + 3)}`;
}

const NARROW = '(max-width: 639px)';
const subscribeNarrow = (on: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener('change', on);
  return () => m.removeEventListener('change', on);
};
const useNarrow = () =>
  useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );

const CYAN = '#00d4ff';
const AMBER = '#f59e0b';

export function UpgradePipeline() {
  const box = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const { w, h, at } = layout(narrow);

  const [mode, setMode] = useState<Mode>('upgrade');
  const [pos, setPos] = useState(0); // index of the stage running now; seq.length when finished
  const [started, setStarted] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const seq = sequences[mode];
  const running = started && pos < seq.length;

  const play = (m: Mode) => {
    setPicked(null);
    setMode(m);
    setStarted(true);
    setPos(reducedMotion() ? sequences[m].length : 0);
  };

  // Plays the upgrade once, the first time the pipeline is well inside the screen.
  useGSAP(
    () => {
      ScrollTrigger.create({ trigger: box.current, start: 'top 75%', once: true, onEnter: () => play('upgrade') });
    },
    { scope: box },
  );

  useEffect(() => {
    if (!running) return;
    // In the rollback story, Stabilize is where the run waits: it offers "Roll back now" at
    // 15 min, asks at 20 min, and rolls back by itself when nobody answers.
    const hold = mode === 'rollback' && seq[pos] === 'm8' ? 2200 : seq[pos] === 'm7' ? 900 : 430;
    const t = window.setTimeout(() => setPos((p) => p + 1), hold);
    return () => window.clearTimeout(t);
  }, [running, pos, seq, mode]);

  const idx = (k: string) => seq.indexOf(k);
  const done = (k: string) => idx(k) >= 0 && idx(k) < pos;
  const active = (k: string) => running && idx(k) === pos;
  const failed = (k: string) => mode === 'rollback' && k === 'm8' && (done(k) || active(k));
  const finished = started && pos >= seq.length;

  const shown = picked ?? (running ? seq[pos] : finished ? seq[seq.length - 1] : 'm0');
  const stage = byKey[shown];

  let status: string;
  if (running) {
    status =
      mode === 'rollback' && seq[pos] === 'm8'
        ? 'Pods are not ready · 15 min: offers "Roll back now" · 20 min, no answer: rolling back by itself'
        : `${label(seq[pos])} of ${mode === 'upgrade' ? '11' : '9 + 5 rollback'} · ${byKey[seq[pos]].name}`;
  } else if (finished) {
    status =
      mode === 'upgrade'
        ? 'Upgraded · Helm says deployed · every pod ready · the GUI shows the new version'
        : 'Rolled back · data restored from the backup · the old version is running again';
  } else {
    status = ' ';
  }

  const nodeColor = (k: string) => (failed(k) || (k.startsWith('r') && (done(k) || active(k))) ? AMBER : CYAN);

  return (
    <div ref={box} className="rounded-2xl border border-white/10 bg-[#07070b] p-4 sm:p-6">
      <div className="mb-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-slate-500">One durable workflow · every stage a DBOS step</p>
        <div role="group" aria-label="Play the pipeline" className="inline-flex rounded-xl border border-white/15 bg-black p-1">
          {(
            [
              ['upgrade', 'Run an upgrade'],
              ['rollback', 'Pods never settle'],
            ] as const
          ).map(([m, text]) => {
            const current = mode === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={current}
                onClick={() => play(m)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 font-mono text-xs transition-colors duration-200 sm:px-4 sm:text-sm ${
                  current ? (m === 'upgrade' ? 'bg-[#00d4ff] font-semibold text-black' : 'bg-[#f59e0b] font-semibold text-black') : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${current ? 'bg-black' : 'bg-slate-600'}`} />
                {text}
              </button>
            );
          })}
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className={`mx-auto h-auto w-full ${narrow ? 'max-w-[360px]' : ''}`} role="img" aria-label="AMSense upgrade pipeline: eleven stages, with a rollback branch from Stabilize">
        {edges.map(([a, b]) => {
          const lit = (done(b) || active(b)) && (done(a) || active(a));
          const amber = b.startsWith('r');
          return (
            <g key={`${a}-${b}`}>
              <path d={segment(at[a], at[b])} stroke="rgba(255,255,255,0.12)" strokeWidth={1.5} fill="none" strokeDasharray={b.startsWith('r') ? '3 4' : undefined} />
              <path
                d={segment(at[a], at[b])}
                stroke={amber ? AMBER : CYAN}
                strokeWidth={2}
                fill="none"
                pathLength={1}
                strokeDasharray="1"
                style={{ strokeDashoffset: lit ? 0 : 1, transition: 'stroke-dashoffset 0.35s ease-out' }}
              />
            </g>
          );
        })}

        {all.map((s) => {
          const p = at[s.key];
          const d = done(s.key);
          const a = active(s.key);
          const c = nodeColor(s.key);
          const on = shown === s.key;
          const num = s.key.startsWith('m') ? String(Number(s.key.slice(1)) + 1) : `R${Number(s.key.slice(1)) + 1}`;
          return (
            <g
              key={s.key}
              role="button"
              tabIndex={0}
              aria-label={`${label(s.key)}: ${s.name}`}
              aria-pressed={on}
              onClick={() => setPicked(s.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPicked(s.key);
                }
              }}
              className="cursor-pointer outline-none"
            >
              {a && <circle cx={p.x} cy={p.y} r={R} fill="none" stroke={c} strokeWidth={1.5} className="stage-pulse" />}
              <circle cx={p.x} cy={p.y} r={R + 10} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={R}
                fill={d ? c : '#0b0b12'}
                stroke={d || a ? c : on ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.22)'}
                strokeWidth={on ? 2 : 1.5}
                style={{ transition: 'fill 0.25s, stroke 0.25s' }}
              />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={s.key.startsWith('r') ? 9.5 : 11} fontWeight={700} fontFamily="ui-monospace, monospace" fill={d ? '#000' : a ? c : '#94a3b8'}>
                {num}
              </text>
              <text x={p.lx} y={p.ly} textAnchor={p.anchor} fontSize={narrow ? 13 : 12} fontWeight={on ? 700 : 500} fill={on ? '#ffffff' : d || a ? '#e2e8f0' : '#64748b'}>
                {s.name}
              </text>
            </g>
          );
        })}

        {narrow ? (
          <text x={208} y={30 + 3 * 54 + 22} textAnchor="middle" fontSize={11} fill={AMBER} fillOpacity={0.8} fontFamily="ui-monospace, monospace">
            ↑ rollback
          </text>
        ) : (
          <text x={56 + 3 * 88.8} y={200} textAnchor="middle" fontSize={11} fill={AMBER} fillOpacity={0.8} fontFamily="ui-monospace, monospace">
            ← rollback
          </text>
        )}
      </svg>

      <div className="mt-5 grid gap-4 border-t border-white/10 pt-5 md:grid-cols-[11rem_minmax(0,1fr)]">
        <div>
          <p className={`font-mono text-xs uppercase tracking-[0.2em] ${shown.startsWith('r') || (mode === 'rollback' && shown === 'm8') ? 'text-[#f59e0b]' : 'text-[#00d4ff]'}`}>{label(shown)}</p>
          <p className="mt-1 text-xl font-semibold text-white">{stage.name}</p>
        </div>
        <p className="min-h-[3.5rem] leading-relaxed text-slate-300">{stage.how}</p>
      </div>
      <p className="mt-4 min-h-[1.25rem] text-center font-mono text-xs text-slate-400" aria-live="polite">
        {status}
        {finished && ' · click any stage'}
      </p>
    </div>
  );
}
