import { useId, useState } from 'react';
import { useApp } from '../appContext';
import { strings } from '../../content/strings';
import { config } from '../../domain/config';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';

/** לפני יציאה מפרופיל אורח: הצעה לשמור אותו כפרופיל מקומי */
export function GuestSaveDialog({ open, onClose, onDone }: { open: boolean; onClose(): void; onDone(): void }) {
  const { envelope, update, repo, selectProfile } = useApp();
  const [nick, setNick] = useState('');
  const [error, setError] = useState(false);
  const id = useId();
  const errId = useId();
  const W = strings.welcome;
  if (!envelope) return null;
  const save = () => {
    const n = nick.trim();
    if (n.length < config.nicknameLength.min || n.length > config.nicknameLength.max) {
      setError(true);
      return;
    }
    const r = update((e) => {
      e.profile.nickname = n;
      e.profile.isGuest = false;
    });
    if (r?.ok) {
      onClose();
      onDone();
    }
  };
  const discard = () => {
    repo.remove(envelope.profile.profileId);
    selectProfile(null);
    onClose();
    onDone();
  };
  return (
    <Dialog open={open} onClose={onClose} title={W.guestSaveTitle}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p>{W.guestSaveHint}</p>
        <label htmlFor={id} className="font-bold">
          {W.nicknameLabel}
        </label>
        <input
          id={id}
          value={nick}
          onChange={(e) => {
            setNick(e.target.value);
            setError(false);
          }}
          maxLength={40}
          autoComplete="off"
          aria-invalid={error}
          aria-describedby={error ? errId : undefined}
          className="touch-target rounded-2xl border border-line bg-surface-2 px-4 py-3 text-xl"
        />
        {error && (
          <p id={errId} role="alert" className="font-bold text-[color:var(--rose)]">
            {W.nicknameError}
          </p>
        )}
        <Button type="submit" variant="primary">
          {W.guestSave}
        </Button>
        <Button variant="danger" onClick={discard}>
          {W.guestDiscard}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {W.cancel}
        </Button>
      </form>
    </Dialog>
  );
}
