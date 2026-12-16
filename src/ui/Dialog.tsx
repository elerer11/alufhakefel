import { useEffect, useRef, type ReactNode } from 'react';

/** דיאלוג נגיש (<dialog> מודאלי): מלכודת מיקוד מובנית, Escape סוגר, והמיקוד חוזר למקום הקודם. */
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose(): void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      const prev = document.activeElement as HTMLElement | null;
      d.showModal();
      return () => prev?.focus?.();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={title}
      className={`glass m-auto max-h-[90dvh] overflow-y-auto p-5 text-ink backdrop:bg-black/60`}
      style={{ width: `min(94vw, ${wide ? '44rem' : '30rem'})` }}
    >
      {open && (
        <>
          <h2 className="mb-3 text-2xl font-extrabold">{title}</h2>
          {children}
        </>
      )}
    </dialog>
  );
}
