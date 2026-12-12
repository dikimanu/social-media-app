import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="mt-2 text-sm opacity-70">Please refresh the page and try again.</p>
          <button onClick={() => window.location.reload()} className="btn mt-4">
            Reload
          </button>
        </main>
      )
    }
    return this.props.children
  }
}
