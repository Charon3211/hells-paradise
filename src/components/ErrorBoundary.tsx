import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Monogram } from './icons';

interface State {
  error: Error | null;
}

/** Terminal-styled render fault guard — explicit, never a white screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // surfaced for diagnostics; never swallowed silently
    console.error('[FATAL // RENDER FAULT]', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="boot" role="alert">
          <Monogram size={72} />
          <h1 className="title" style={{ color: '#FF5CA0' }}>
            FATAL // RENDER FAULT
          </h1>
          <p className="body" style={{ textAlign: 'center', maxWidth: 320 }}>
            {this.state.error.message}
          </p>
          <button className="btn btn--primary" onClick={() => location.reload()}>
            REBOOT TERMINAL
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
