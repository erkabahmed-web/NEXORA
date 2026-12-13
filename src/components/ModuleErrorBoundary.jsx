import React from 'react';

export default class ModuleErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('Module render failed:', error, info.componentStack);
    }
  }

  retry = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      return <section className="panel module-error-boundary" role="alert">
        <h1>This module could not be displayed</h1>
        <p>An unexpected error occurred while loading this page. Retry, or choose another module from the sidebar.</p>
        {import.meta.env.DEV && <details><summary>Development error details</summary><pre>{this.state.error.message}</pre></details>}
        <button type="button" className="primary" onClick={this.retry}>Retry</button>
      </section>;
    }
    return this.props.children;
  }
}
