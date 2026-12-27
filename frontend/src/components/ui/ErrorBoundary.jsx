import { Component } from 'react';
import { AlertCircle } from 'lucide-react';
import Button from './Button';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-ivory flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-outline-variant rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-status-error-bg flex items-center justify-center mx-auto mb-4">
              <AlertCircle size={22} className="text-status-error" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-display font-semibold text-charcoal">Something went wrong</h1>
            <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
              An unexpected error occurred while rendering this page. Reloading usually resolves the issue.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="secondary" onClick={() => (window.location.href = '/dashboard')}>
                Go to dashboard
              </Button>
              <Button variant="primary" onClick={this.handleReload}>
                Reload page
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
