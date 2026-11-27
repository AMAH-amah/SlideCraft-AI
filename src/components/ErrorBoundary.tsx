import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    this.setState({
      error,
      errorInfo
    });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-base text-red-500 p-8 font-mono">
          <h1 className="text-2xl font-bold mb-4">React Error Boundary</h1>
          <div className="bg-red-950/50 p-4 rounded-lg border border-red-900 overflow-auto">
            <h2 className="text-xl text-primary mb-2">{this.state.error && this.state.error.toString()}</h2>
            <pre className="text-sm text-red-400 mt-4 whitespace-pre-wrap">
              {this.state.errorInfo?.componentStack}
            </pre>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
