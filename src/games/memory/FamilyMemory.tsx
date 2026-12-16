import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings, txt } from '../../content/fullStrings';
import { ltr } from '../../content/format';
import { config } from '../../domain/config';
import { createRng } from '../../domain/rng';
import type { PairRecord } from '../../domain/types';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { GameShell, type ShellApi } from '../GameShell';
import { faceValue, gridMove, isMatch, memoryAccuracy, memoryDeck, type Face, type MemCard, type MemoryLevel } from './logic';

const M = strings.memory;
const COLS = 4;

function faceText(f: Face): string {
  switch (f.kind) {
    case 'expr':
      return ltr(`${f.a} × ${f.b}`);
    case 'num':
      return String(f.n);
    case 'div':
      return ltr(`${f.n} ÷ ${f.by}`);
    case 'array':
      return M.array(f.rows, f.cols);
  }
}

/** תיאור עם הערך – לנימוק כשאין התאמה */
function faceWithValue(f: Face): string {
  if (f.kind === 'num') return String(f.n);
  if (f.kind === 'array') return `${M.array(f.rows, f.cols)} (${faceValue(f)})`;
  return f.kind === 'expr' ? ltr(`${f.a} × ${f.b} = ${faceValue(f)}`) : ltr(`${f.n} ÷ ${f.by} = ${faceValue(f)}`);
}

function MiniArray({ rows, cols }: { rows: number; cols: number }) {
  const d = 10;
  return (
    <svg viewBox={`0 0 ${cols * d + 4} ${rows * d + 4}`} width={Math.min(76, cols * d + 4)} aria-hidden="true">
      {Array.from({ length: rows * cols }, (_, i) => (
        <circle key={i} cx={(i % cols) * d + d / 2 + 2} cy={Math.floor(i / cols) * d + d / 2 + 2} r={3.6} fill="var(--cyan-2)" />
      ))}
    </svg>
  );
}

/** זוגות מהאימון כשמתאים: זוגות שכבר נפגשו בהם (לא unseen) */
function practicedPairs(pairs: Record<string, PairRecord>): [number, number][] {
  return Object.values(pairs)
    .filter((p) => p.masteryState !== 'unseen' && p.a >= 2 && p.b >= 2)
    .map((p) => [p.a, p.b] as [number, number]);
}

function Board({ api, niqqud, onFinish }: { api: ShellApi; niqqud: boolean; onFinish(turns: number, found: number, players: number[]): void }) {
  const { envelope } = useApp();
  const [rng] = useState(() => createRng());
  const preferred = practicedPairs(envelope!.pairs);
  const [level, setLevel] = useState<MemoryLevel>(1);
  const [deck, setDeck] = useState<MemCard[]>(() => memoryDeck(1, rng, config.memory.pairs, preferred));
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [turns, setTurns] = useState(0);
  const [found, setFound] = useState(0);
  const [player, setPlayer] = useState(0);
  const [players, setPlayers] = useState([0, 0]);
  const [msg, setMsg] = useState('');
  const [focus, setFocus] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const nextRef = useRef<HTMLButtonElement>(null);
  const roundDone = matched.length === deck.length;

  useEffect(() => {
    if (roundDone) nextRef.current?.focus();
  }, [roundDone]);

  const flip = (card: MemCard) => {
    if (api.paused || matched.includes(card.id) || roundDone) return;
    // אחרי זוג שגוי: הקלפים נסגרים בבחירה הבאה (בלי טיימר)
    const current = open.length === 2 ? [] : open;
    if (current.includes(card.id)) return;
    if (current.length === 0) {
      setOpen([card.id]);
      setMsg('');
      return;
    }
    const first = deck.find((c) => c.id === current[0])!;
    setOpen([first.id, card.id]);
    setTurns((t) => t + 1);
    if (isMatch(first, card)) {
      audio.play('correct');
      setMatched((m) => [...m, first.id, card.id]);
      setOpen([]);
      setFound((f) => f + 1);
      setPlayers((ps) => ps.map((v, i) => (i === player ? v + 1 : v)));
      setMsg(M.match);
    } else {
      setMsg(M.noMatch(faceWithValue(first.face), faceWithValue(card.face)));
      if (api.pair) setPlayer((p) => 1 - p);
    }
  };

  const nextRound = () => {
    if (level >= config.memory.rounds) {
      onFinish(turns, found, players);
      return;
    }
    const l = (level + 1) as MemoryLevel;
    setLevel(l);
    setDeck(memoryDeck(l, rng, config.memory.pairs, preferred));
    setOpen([]);
    setMatched([]);
    setMsg('');
    setFocus(0);
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const to = gridMove(i, e.key, deck.length, COLS, document.documentElement.dir !== 'ltr');
    if (to !== i || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      setFocus(to);
      refs.current[to]?.focus();
    }
  };

  return (
    <section className="flex flex-col gap-3" data-testid="memory" data-level={level}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold">
          {M.roundOf(level, config.memory.rounds)}: {M.roundTitle[level - 1]}
        </h2>
        <span className="text-base font-bold" data-testid="memory-found">
          {M.pairsFound(matched.length / 2, deck.length / 2)}
        </span>
      </div>
      {api.pair && (
        <p className="rounded-full border border-[color:var(--violet)] px-3 py-1 text-lg font-bold" data-testid="memory-turn">
          {M.turn(M.player(player))} · {M.playerPairs(M.player(0), players[0]!)} · {M.playerPairs(M.player(1), players[1]!)}
        </p>
      )}
      <p className="text-base text-ink-muted">{M.keyboardNote}</p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={M.board}>
        {deck.map((c, i) => {
          const isOpen = open.includes(c.id) || matched.includes(c.id);
          const isMatched = matched.includes(c.id);
          const label = isMatched ? M.matched(faceText(c.face)) : isOpen ? M.shown(i + 1, faceText(c.face)) : M.hidden(i + 1);
          return (
            <button
              key={c.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              tabIndex={i === focus ? 0 : -1}
              onFocus={() => setFocus(i)}
              onClick={() => flip(c)}
              onKeyDown={(e) => onKey(e, i)}
              aria-label={label}
              aria-disabled={isMatched}
              className={`touch-target flex aspect-[3/4] items-center justify-center rounded-2xl border-2 p-1 text-center ${isMatched ? 'border-[color:var(--emerald)] bg-surface-2 opacity-70' : isOpen ? 'border-[color:var(--accent)] bg-surface-2' : 'border-line bg-[color:var(--violet)]/40'}`}
              data-card={i}
              data-pair={c.pair}
              data-open={isOpen}
            >
              {isOpen ? c.face.kind === 'array' ? <MiniArray rows={c.face.rows} cols={c.face.cols} /> : <span className="num text-xl font-extrabold sm:text-2xl">{faceText(c.face)}</span> : <span className="text-3xl font-extrabold text-ink-muted" aria-hidden="true">?</span>}
            </button>
          );
        })}
      </div>
      <p role="status" className="min-h-7 text-lg" data-testid="memory-feedback">
        {roundDone ? M.roundDone : msg}
      </p>
      {roundDone && (
        <Button ref={nextRef} variant="primary" onClick={nextRound} data-testid="memory-next">
          {level >= config.memory.rounds ? txt(strings.stories.finish, niqqud) : txt(M.nextRound, niqqud)}
        </Button>
      )}
    </section>
  );
}

/** זיכרון משפחות (סעיף 9.2.4): 3 סבבים מדורגים, בלי שעון, ומצב שני שחקנים בתורות */
export function FamilyMemory() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<{ turns: number; found: number; players: number[]; pair: boolean } | null>(null);
  return (
    <GameShell
      game="memory"
      title={M.title}
      instructions={M.instructions}
      demo={M.demo.map((caption) => ({ caption }))}
      bestMax={100}
      supportsPair
      pairLabel={M.pairLabel}
      pairNote={M.pairNote}
      center="practice"
      centerLabel={strings.practice.back}
      onStart={() => {
        setResult(null);
        setRun((r) => r + 1);
      }}
      endDetails={() =>
        result && (
          <div className="flex flex-col gap-1 text-lg" data-testid="memory-summary">
            <p>{M.accuracy(memoryAccuracy(result.found, result.turns), result.turns)}</p>
            {result.pair && (
              <>
                <p>{M.playerPairs(M.player(0), result.players[0]!)}</p>
                <p>{M.playerPairs(M.player(1), result.players[1]!)}</p>
                <p className="font-bold">{result.players[0] === result.players[1] ? M.tie : M.winner(M.player(result.players[0]! > result.players[1]! ? 0 : 1))}</p>
              </>
            )}
          </div>
        )
      }
    >
      {(api) => (
        <Board
          key={run}
          api={api}
          niqqud={niqqud}
          onFinish={(turns, found, players) => {
            setResult({ turns, found, players, pair: api.pair });
            api.finish({ score: memoryAccuracy(found, turns), max: 100, mathTasks: found });
          }}
        />
      )}
    </GameShell>
  );
}
