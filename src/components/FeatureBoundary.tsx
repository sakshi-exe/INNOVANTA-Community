import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, PowerOff, RotateCcw } from 'lucide-react'
import { useSiteFeature, type SiteFeatureKey } from '../lib/siteControl'

interface ErrorCatcherProps {
  feature: SiteFeatureKey
  silent?: boolean
  errorFallback?: ReactNode
  children: ReactNode
}

interface ErrorCatcherState {
  hasError: boolean
}

class FeatureErrorCatcher extends Component<ErrorCatcherProps, ErrorCatcherState> {
  state: ErrorCatcherState = { hasError: false }

  static getDerivedStateFromError(): ErrorCatcherState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn(`[FeatureBoundary:${this.props.feature}] Caught runtime error:`, error, info.componentStack)
  }

  private handleReset = () => {
    this.setState({ hasError: false })
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }

    if (this.props.silent) {
      return null
    }

    if (this.props.errorFallback !== undefined) {
      return this.props.errorFallback
    }

    return (
      <section className="feature-boundary-notice" role="alert">
        <AlertTriangle size={22} strokeWidth={1.6} aria-hidden="true" />
        <span className="eyebrow">TEMPORARILY UNAVAILABLE</span>
        <h2>This section is temporarily unavailable</h2>
        <p>
          We hit an unexpected issue while rendering this module. You can retry loading it or return to the home page.
        </p>
        <div className="feature-boundary-actions">
          <button type="button" className="outline-button" onClick={this.handleReset}>
            <RotateCcw size={14} strokeWidth={1.6} /> Retry section
          </button>
          <Link className="text-link" to="/">
            Back to home
          </Link>
        </div>
      </section>
    )
  }
}

export interface FeatureBoundaryProps {
  feature: SiteFeatureKey
  children: ReactNode
  /** When true, renders nothing if disabled or errored (ideal for optional widgets/overlays). */
  silent?: boolean
  /** Custom node to render when the feature flag is disabled. */
  fallback?: ReactNode
  /** Custom node to render when a runtime error is caught. */
  errorFallback?: ReactNode
  title?: string
  message?: string
}

export function FeatureBoundary({
  feature,
  children,
  silent = false,
  fallback,
  errorFallback,
  title = 'Section currently paused',
  message = 'This feature has been temporarily disabled by site administrators.',
}: FeatureBoundaryProps) {
  const { enabled } = useSiteFeature(feature)

  if (!enabled) {
    if (fallback !== undefined) {
      return <>{fallback}</>
    }
    if (silent) {
      return null
    }
    return (
      <section className="feature-boundary-notice" role="status">
        <PowerOff size={22} strokeWidth={1.6} aria-hidden="true" />
        <span className="eyebrow">SITE CONTROL</span>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="feature-boundary-actions">
          <Link className="outline-button" to="/">
            Return home
          </Link>
        </div>
      </section>
    )
  }

  return (
    <FeatureErrorCatcher feature={feature} silent={silent} errorFallback={errorFallback}>
      {children}
    </FeatureErrorCatcher>
  )
}
