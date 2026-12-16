import { Component, type ErrorInfo, type ReactNode } from 'react';
import { strings } from '../content/strings';

interface State {
  error: Error | null;
}

/** תופס שגיאות רינדור ומציג הודעה אמיתית במקום מסך ריק. הנתונים השמורים לא נמחקים. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('render error', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="safe-area mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 text-center" role="alert">
        <h1 className="text-2xl font-extrabold">{strings.app.errorTitle}</h1>
        <p>{strings.app.errorText}</p>
        <button type="button" className="touch-target rounded-2xl bg-accent px-6 py-3 font-bold text-accent-ink" onClick={() => { location.hash = '#/welcome'; location.reload(); }}>
          {strings.app.errorBack}
        </button>
      </main>
    );
  }
}
