import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// A page that throws should not take the whole app with it: the shell, the sidebar and the
// way back stay on screen, and the failure is stated plainly instead of leaving a blank
// white page that looks like the app is broken everywhere.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // The console is the honest place for the stack: it is not shown to the person.
    // eslint-disable-next-line no-console
    console.error('Page crashed', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="rounded-card border border-danger/40 bg-danger/5 px-4 py-4">
          <p className="text-prose text-danger">This screen could not be drawn.</p>
          <p className="mt-1 text-data text-muted">{this.state.error.message}</p>
          <button
            type="button"
            className="mt-3 rounded-control border border-line px-3 py-1 text-data text-ink hover:bg-raised"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
