import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Folio ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (friendly.includes('Missing or insufficient permissions')) {
        friendly = 'Your session does not have permission to access this record. Please sign out and sign back in.';
      }
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--desk-bg)', color: 'var(--ink)' }}
        >
          <div
            className="max-w-md w-full p-6 rounded-xl border"
            style={{
              backgroundColor: 'var(--paper-bg)',
              borderColor: 'var(--border-col)',
              boxShadow: 'var(--paper-shadow)',
            }}
          >
            <h1
              className="text-xl font-semibold mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Something interrupted your page
            </h1>
            <p className="text-sm mb-5 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg cursor-pointer transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Reload Folio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
