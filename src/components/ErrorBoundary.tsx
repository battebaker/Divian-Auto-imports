import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {hasError: true, message: error.message || 'An unexpected error occurred.'};
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Unable to complete the database operation.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) friendly = parsed.error;
      } catch {
        if (this.state.message) friendly = this.state.message;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] p-6 text-[#141619]">
          <div className="max-w-md w-full rounded-lg border border-[#E4E4E0] bg-white p-6 space-y-4">
            <p className="font-mono text-xs uppercase tracking-wider text-[#C83228]">
              System Recovery Notice
            </p>
            <h1 className="font-display text-xl font-bold text-[#141619]">
              Access or Connection Error
            </h1>
            <p className="text-sm text-[#5A606A] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 rounded-md bg-[#141619] px-4 text-xs font-semibold text-white hover:bg-[#C83228] transition-colors cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
