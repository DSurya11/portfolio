import { lazy, Suspense, useRef } from 'react';
import { useInView } from 'framer-motion';
import { Lock } from 'lucide-react';
import { SectionHeading } from './fx/SectionHeading';
import { UpgradePipeline } from './UpgradePipeline';
import type { Diagram } from '../data/projects';
import { gsap, useGSAP, reducedMotion } from '../lib/motion';

const ArchDiagram = lazy(() => import('./ArchDiagram').then((m) => ({ default: m.ArchDiagram })));

// AMSense: the internal portal Surya built alone at Airspan (28 Oct – 11 Dec 2026). Every fact here
// comes from ~/projects/PROJECT_PORTFOLIO.md, which was written from the source code. The repository
// is private and the product is described generically, as in Experience: no internal system names.

const byHand = [
  'SSH into the server',
  'kubectl get pods · helm list',
  'Copy the Helm chart from a build server',
  'Uninstall, back up the volumes by hand',
  'Edit the config file, run the deploy script',
  'Wait for the pods',
  'Log in to the GUI to read the version',
  'Something failed: debug it by hand',
];

const guard = [
  {
    step: 'Rules',
    tag: 'no AI',
    what: 'Known failures are matched in code first: a node NotReady, disk pressure, too little CPU or memory, an image that will not pull.',
  },
  {
    step: 'Memory',
    tag: 'no AI',
    what: "An answer from the last 30 days is reused when the failure's fingerprint matches: a SHA-256 of chart, trigger and pod:reason pairs, with random suffixes stripped.",
  },
  {
    step: 'Claude, on portal tools',
    tag: 'Haiku · Sonnet · Opus',
    what: 'A difficulty score picks the model. Claude has no shell: its tools come from an in-process MCP server, names are checked against the live cluster, and free-form reads pass a bash-aware allow-list.',
  },
  {
    step: 'A person presses Allow',
    tag: 'risk set by code',
    what: 'Any change is a card: the commands, the backups, what is lost, how to undo it. The portal decides amber or red, not the model; red needs the server name typed.',
  },
  {
    step: 'Check, then act',
    tag: 'no TOCTOU',
    what: 'The read-only checks run again just before execution. If any output changed since the card was shown, nothing runs.',
  },
];

const triage: Diagram = {
  nodes: [
    { id: 'jenkins', label: 'Jenkins run', sub: 'Robot Framework', x: 70, y: 60 },
    { id: 'parse', label: 'Stream parse', sub: 'output.xml, 100s MB', x: 240, y: 60 },
    { id: 'sonnet', label: 'Sonnet triage', sub: 'verdict + quote', x: 410, y: 60 },
    { id: 'live', label: 'Live re-check', sub: 'read-only browser', x: 570, y: 60 },
    { id: 'opus', label: 'Opus verifies', sub: 'capped budget', x: 570, y: 190 },
    { id: 'fix', label: 'Fix it', sub: 'git worktree', x: 410, y: 190 },
    { id: 'pr', label: 'Pull request', sub: 'one per trigger', x: 240, y: 190 },
  ],
  edges: [
    ['jenkins', 'parse'],
    ['parse', 'sonnet'],
    ['sonnet', 'live'],
    ['live', 'opus'],
    ['opus', 'fix'],
    ['fix', 'pr'],
  ],
};

const decisions = [
  {
    name: 'Durable by design',
    what: 'Workflows run on DBOS with their state in Postgres: no Celery, no Redis. A portal restart resumes an upgrade at its first unfinished stage; advisory locks allow one run per server.',
  },
  {
    name: 'Postgres as the event bus',
    what: 'Row changes fire pg_notify from PL/pgSQL triggers; one LISTEN per process fans out over WebSocket in 150 ms batches. If LISTEN drops, browsers switch to polling.',
  },
  {
    name: 'Fleet health every minute',
    what: 'TCP and HTTP checks each minute, a full SSH check with kubectl, helm and /proc. A 9-level status with debounce and hysteresis; HA pairs found with union-find over heartbeat logs.',
  },
  {
    name: 'Read-only unless asked',
    what: 'SSH is read-only unless a code path asks for write. Secrets are Fernet-encrypted at rest and masked in every log, prompt and mail; sudo gets its password on stdin.',
  },
  {
    name: 'Enterprise login and audit',
    what: 'Active Directory over LDAP with StartTLS, no passwords stored. Anything outside your access returns 404. The audit log is append-only, enforced by a database trigger.',
  },
  {
    name: 'Deploys that wait',
    what: 'GitHub Actions on a self-hosted runner: lint, tests, build. A deploy waits until no run is in flight, dumps the database, health-checks, and puts the old image back if it fails.',
  },
];

const numbers = [
  { big: '6', unit: 'weeks · sole developer', what: '172 commits between 28 Oct and 11 Dec 2026: design, backend, frontend, CI/CD and the AI agents' },
  { big: '~69k', unit: 'lines', what: 'Python (FastAPI) and TypeScript (React 19), plus 13.6k lines of tests' },
  { big: '168', unit: 'API endpoints', what: 'REST and WebSocket, in 19 routers' },
  { big: '45', unit: 'tables', what: 'PostgreSQL 16, 55 Alembic migrations' },
  { big: '558', unit: 'tests', what: 'Parser fixtures are real outputs captured from a live server' },
  { big: '11 + 1', unit: 'pipeline stages', what: 'Eleven forward stages and a rollback: backup, deploy, GUI check, restart-safe' },
];

const stack = ['FastAPI', 'SQLAlchemy 2', 'PostgreSQL 16', 'DBOS', 'asyncssh', 'Playwright', 'Claude Agent SDK', 'MCP', 'React 19', 'TypeScript', 'TanStack', 'Docker Compose', 'GitHub Actions'];

export default function AMSense() {
  const ref = useRef<HTMLElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const flowInView = useInView(flow, { once: true, margin: '-15% 0px' });

  useGSAP(
    () => {
      if (reducedMotion()) {
        gsap.set('.ams-strike', { scaleX: 1 });
        return;
      }
      // The manual steps are struck through one by one as the list scrolls up the screen.
      gsap.utils.toArray<HTMLElement>('.ams-strike').forEach((line) => {
        gsap.fromTo(
          line,
          { scaleX: 0 },
          { scaleX: 1, ease: 'none', scrollTrigger: { trigger: line.parentElement, start: 'top 72%', end: 'top 58%', scrub: 0.4 } },
        );
      });
      gsap.fromTo(
        '.ams-line',
        { scaleY: 0 },
        { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.ams-guard', start: 'top 70%', end: 'bottom 70%', scrub: 0.5 } },
      );
      gsap.utils.toArray<HTMLElement>('.ams-step').forEach((node) => {
        gsap.fromTo(
          node,
          { opacity: 0.25, x: 16 },
          { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: node, start: 'top 74%', toggleActions: 'play none none reverse' } },
        );
      });
      gsap.from('.ams-card', {
        y: 24,
        opacity: 0,
        stagger: 0.08,
        duration: 0.7,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.ams-cards', start: 'top 82%', once: true },
      });
      gsap.from('.ams-num', {
        y: 30,
        opacity: 0,
        stagger: 0.08,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.ams-nums', start: 'top 82%', once: true },
      });
    },
    { scope: ref },
  );

  return (
    <section id="amsense" ref={ref} className="relative py-24 lg:py-[8.25rem]">
      <div className="page-x relative z-10">
        <SectionHeading eyebrow="Flagship project · built at Airspan">
          AMS<span className="text-[#00d4ff]">ense</span>
        </SectionHeading>

        <p className="mx-auto -mt-6 max-w-3xl text-center text-lg leading-relaxed text-slate-300">
          An internal portal I built alone in six weeks. It monitors, upgrades and repairs the team's fleet of servers running a
          telecom network-management product on Kubernetes, and runs the test loop around them: start test suites on Jenkins,
          triage the failures with Claude, let AI fix the test code and open GitHub pull requests.
        </p>
        <p className="mx-auto mt-5 flex max-w-3xl items-center justify-center gap-2 text-center font-mono text-xs uppercase tracking-widest text-slate-500">
          <Lock size={12} className="shrink-0" />
          Internal tool · Oct – Dec 2026 · repository private
        </p>
        <div className="mx-auto mt-8 flex max-w-4xl flex-wrap justify-center gap-2">
          {stack.map((t) => (
            <span key={t} className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-xs text-slate-300">
              {t}
            </span>
          ))}
        </div>

        {/* Before and after */}
        <div className="mt-24 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-slate-500">Before · per server, by hand</p>
            <ol className="mt-5 space-y-3">
              {byHand.map((s, i) => (
                <li key={s} className="flex items-baseline gap-4">
                  <span className="w-6 shrink-0 font-mono text-xs text-slate-600">{String(i + 1).padStart(2, '0')}</span>
                  <span className="relative text-slate-400">
                    {s}
                    <span aria-hidden className="ams-strike absolute left-0 right-0 top-1/2 h-px origin-left bg-slate-400" style={{ transform: 'scaleX(0)' }} />
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="min-w-0 lg:pt-8">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#00d4ff]">Now</p>
            <h3 className="mt-3 text-3xl font-bold leading-tight text-white">Pick a server, pick a build, press Start</h3>
            <p className="mt-4 leading-relaxed text-slate-300">
              The wizard classifies every catalogued build against what the server runs (install, upgrade, same, older, cross-type)
              and blocks downgrades. A pure planner, with no I/O, shows the exact commands and checks before anything runs, and a
              validator reads the config the way the deploy script will. When Start is pressed the server trusts none of it: it
              probes again, plans again and validates again.
            </p>
            <p className="mt-4 leading-relaxed text-slate-300">
              Servers with auto-upgrade move to the newest release of their own type by themselves, only when they are healthy and
              idle and the plan has no warnings. A failed auto-upgrade rolls itself back.
            </p>
          </div>
        </div>

        {/* The pipeline */}
        <div className="mt-28">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#00d4ff]">Upgrade pipeline</p>
          <h3 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-white">Eleven stages, a backup, and a way back</h3>
          <p className="mt-4 max-w-3xl leading-relaxed text-slate-300">
            Each stage is a DBOS step that never retries by itself and is safe to resume. In the code's own words: repeating a
            half-done change on a server must be a decision, not a reflex. If the pods never settle, the run offers a rollback at 15
            minutes, asks at 20, and rolls back on its own when nobody answers. Play both runs below, or click a stage.
          </p>
          <div className="mt-8">
            <UpgradePipeline />
          </div>
        </div>

        {/* AI with guard rails */}
        <div className="mt-28 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#00d4ff]">AI fix assistant</p>
            <h3 className="mt-3 text-3xl font-bold leading-tight text-white">Claude gets no shell</h3>
            <p className="mt-4 leading-relaxed text-slate-300">
              When a deploy fails, pods stay unready or the GUI check fails, an agent on the Claude Agent SDK looks into it. It is
              the last step of a funnel, not the first, and the model only chooses what to do: the portal builds every command from
              names that exist, and a person approves every change.
            </p>
            <p className="mt-4 leading-relaxed text-slate-300">
              It ends with a structured verdict: fixed, needs a person, a product bug with a Jira draft, or unknown. "Fixed" with no
              successful action is downgraded to unknown. Every command it runs is shown live in the run, with secrets masked.
            </p>
          </div>

          <div className="ams-guard relative min-w-0 pl-8 sm:pl-10">
            <div aria-hidden className="absolute bottom-2 left-[7px] top-2 w-px bg-white/10 sm:left-[9px]" />
            <div aria-hidden className="ams-line absolute bottom-2 left-[7px] top-2 w-px origin-top bg-[#00d4ff] sm:left-[9px]" />
            <ol className="space-y-10">
              {guard.map((g, i) => (
                <li key={g.step} className="ams-step relative">
                  <span
                    aria-hidden
                    className="absolute -left-8 top-1 grid h-4 w-4 place-items-center rounded-full border border-[#00d4ff] bg-black sm:-left-10 sm:h-5 sm:w-5"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#00d4ff]" />
                  </span>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-xs text-slate-500">{String(i + 1).padStart(2, '0')}</span>
                    <h4 className="text-xl font-semibold text-white">{g.step}</h4>
                    <span className="font-mono text-xs uppercase tracking-[0.15em] text-[#00d4ff]">{g.tag}</span>
                  </div>
                  <p className="mt-2 leading-relaxed text-slate-400">{g.what}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Test triage */}
        <div className="mt-28 grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#00d4ff]">Test triage and fixes</p>
            <h3 className="mt-3 text-3xl font-bold leading-tight text-white">Failed runs, sorted by code-checked AI</h3>
            <p className="mt-4 leading-relaxed text-slate-300">
              Robot Framework reports of hundreds of MB are streamed and parsed keeping only the failures, then grouped. Sonnet
              sorts each group into automation, product, setup or no issue, and must quote its proof: if the quote is not in the
              evidence, confidence drops. Opus only verifies, on a budget capped below what an all-Opus run would cost. A live
              re-check drives the real test bed through a browser that can only read.
            </p>
            <p className="mt-4 leading-relaxed text-slate-300">
              "Fix it" lets Claude edit test code in its own git worktree. The portal then checks the change itself: declared
              against actual diff, syntax, and that no one else's lines were lost. Fixes land on one branch per trigger, never
              force-pushed, and open or update a single pull request.
            </p>
          </div>
          <div ref={flow} className="min-w-0 rounded-2xl border border-white/10 bg-[#07070b] p-4 sm:p-6">
            <div className="-mx-1 overflow-x-auto px-1">
              <div className="min-w-[540px]">
                {flowInView ? (
                  <Suspense fallback={<div className="aspect-[640/250]" />}>
                    <ArchDiagram diagram={triage} accent="#00d4ff" />
                  </Suspense>
                ) : (
                  <div className="aspect-[640/250]" />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Engineering decisions */}
        <div className="mt-28">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#00d4ff]">Under the hood</p>
          <h3 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-white">Built to run beside production</h3>
          <p className="mt-4 max-w-3xl leading-relaxed text-slate-300">
            The portal runs on one of the servers it manages, in three containers. Its ports avoid the ones Kubernetes reserves, the
            database listens only on localhost, and an in-browser IDE runs in its own container and network with a Linux user per
            person.
          </p>
          <div className="ams-cards mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {decisions.map((d) => (
              <div key={d.name} className="ams-card rounded-xl border border-white/10 bg-[#0b0b12] p-5">
                <p className="font-mono text-sm font-semibold text-white">{d.name}</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{d.what}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Numbers */}
        <div className="ams-nums mt-16 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {numbers.map((n) => (
            <div key={n.unit} className="ams-num bg-[#07070b] p-6">
              <p className="text-4xl font-black tracking-tight text-white">{n.big}</p>
              <p className="mt-1 font-mono text-xs uppercase tracking-widest text-[#00d4ff]">{n.unit}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{n.what}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
