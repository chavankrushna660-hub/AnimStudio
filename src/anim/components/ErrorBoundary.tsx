import React from 'react';

interface Props {
  componentName?: string;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error) {
    console.error(`[AnimStudio ErrorBoundary - ${this.props.componentName || 'Component'}]`, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center p-4 bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs gap-2">
          <p className="font-bold text-amber-400">
            {this.props.componentName || 'Panel'} recovered from an error
          </p>
          <p className="text-neutral-500 max-w-xs text-center truncate">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-neutral-950 font-bold text-xs cursor-pointer"
          >
            Reload Panel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
