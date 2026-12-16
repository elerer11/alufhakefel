import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { strings, txt } from '../content/strings';
import { config } from '../domain/config';
import { ACCESSORY_SLOT, WORLD_ITEMS, unequipAccessory } from '../domain/kifli';
import { ACCESSORIES, equipAccessory, kifliProgress } from '../domain/scoring';
import type { AccessoryId } from '../domain/types';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { ProgressBar } from '../ui/ProgressBar';
import { Sticker } from '../ui/Sticker';

/** דף קיפלי (סעיף 8.3): שלב, תיאור, נקודות, הדרך לשלב הבא, מדבקות וארון אביזרים */
export function KifliPage() {
  const { envelope, update } = useApp();
  if (!envelope) return null;
  const p = envelope.profile;
  const K = strings.kifliPage;
  const niqqud = p.preferences.niqqud;
  const look = kifliLook(p);
  const prog = kifliProgress(p.kifli.evolutionPoints);
  const stages = config.kifliStages.length;
  const owned = p.kifli.accessories;
  const equipped = p.kifli.equippedAccessories;
  const daysLeft = config.accessoryEveryPracticeDays - (p.cumulativePracticeDays % config.accessoryEveryPracticeDays);
  const allOwned = ACCESSORIES.every((a) => owned.includes(a));
  // אביזר העולם מוצג רק כשאין אביזר לבוש באותו מקום
  const worldSlots = WORLD_ITEMS[p.currentTheme].map((w) => w.slot);
  const worldVisible = worldSlots.some((slot) => !equipped.some((e) => ACCESSORY_SLOT[e] === slot));

  const toggle = (id: AccessoryId) =>
    update((e) => {
      const k = e.profile.kifli;
      if (!k.accessories.includes(id)) return;
      k.equippedAccessories = k.equippedAccessories.includes(id) ? unequipAccessory(k.equippedAccessories, id) : equipAccessory(k.equippedAccessories, id);
    });

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
      <header className="flex items-center gap-3">
        <h1 className="flex-1 text-3xl font-extrabold">{txt(K.title, niqqud)}</h1>
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </header>

      <section className="glass flex flex-col items-center gap-3 p-5 text-center sm:flex-row sm:text-start" aria-labelledby="kifli-stage">
        <div className="float-slow">
          <Kifli {...look} pose="happy" size={160} />
        </div>
        <div className="flex w-full flex-1 flex-col gap-2">
          <p className="text-base text-ink-muted">{K.stageOf(look.stage, stages)}</p>
          <h2 id="kifli-stage" className="text-2xl font-extrabold text-glow-amber" data-testid="kifli-stage-name">
            {txt(K.stageNames[look.stage - 1]!, niqqud)}
          </h2>
          <p className="text-xl">{txt(K.stageLines[look.stage - 1]!, niqqud)}</p>
          <p className="num text-lg font-bold">{K.points(p.kifli.evolutionPoints)}</p>
          {prog.next !== null && prog.remaining !== null ? (
            <>
              <ProgressBar value={prog.percent} max={100} label={strings.home.kifliGrowth} color="var(--amber)" />
              <p className="text-base" data-testid="kifli-to-next">
                {K.toNext(prog.percent, prog.remaining)}
              </p>
            </>
          ) : null}
          <p className="text-base text-ink-muted">{K.growthOnly}</p>
        </div>
      </section>

      <section className="glass flex flex-col gap-3 p-4" aria-labelledby="wardrobe-title">
        <h2 id="wardrobe-title" className="text-xl font-bold">
          {K.wardrobe}
        </h2>
        <p className="text-base">{allOwned ? K.allAccessories : K.birthday(daysLeft)}</p>
        <p className="text-base text-ink-muted">{K.oneHat}</p>
        {worldVisible && <p className="text-base text-ink-muted">{K.worldItem(strings.worlds.items[p.currentTheme])}</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ACCESSORIES.map((id) => {
            const has = owned.includes(id);
            const on = equipped.includes(id);
            const name = strings.summary.accessories[id];
            return (
              <li key={id} className={`flex flex-col items-center gap-2 rounded-3xl border p-3 text-center ${on ? 'border-[color:var(--amber)] border-2' : 'border-line'}`} data-testid={`accessory-${id}`}>
                <div className={has ? '' : 'opacity-40 grayscale'}>
                  <Kifli stage={look.stage} pose="curious" size={72} equipped={[id]} decorative />
                </div>
                <p className="font-bold">{name}</p>
                {has ? (
                  <Button variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => toggle(id)} className="w-full">
                    {on ? K.takeOff : K.wear}
                  </Button>
                ) : (
                  <p className="text-base text-ink-muted">{K.notYet}</p>
                )}
                {on && <span className="sr-only">{K.wearing}</span>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="glass flex flex-col gap-3 p-4" aria-labelledby="stickers-title">
        <h2 id="stickers-title" className="text-xl font-bold">
          {K.stickers}
        </h2>
        {p.kifli.stickers.length ? (
          <ul className="flex flex-wrap gap-3">
            {p.kifli.stickers.map((id) => (
              <li key={id}>
                <Sticker id={id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-ink-muted">{K.noStickers}</p>
        )}
      </section>
    </main>
  );
}
