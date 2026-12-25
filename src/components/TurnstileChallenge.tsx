import { useEffect, useRef } from 'react'

interface TurnstileWidgetOptions {
  sitekey: string
  action: string
  callback: (token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileWidgetOptions) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptPromise: Promise<void> | undefined

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve()

  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile-api]')
      const script = existing ?? document.createElement('script')

      script.addEventListener('load', () => {
        if (window.turnstile) resolve()
        else {
          script.remove()
          reject(new Error('The security verification service did not initialize.'))
        }
      }, { once: true })
      script.addEventListener('error', () => {
        script.remove()
        reject(new Error('The security verification service could not be loaded.'))
      }, { once: true })

      if (!existing) {
        script.dataset.turnstileApi = 'true'
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
    }).catch((error: unknown) => {
      scriptPromise = undefined
      throw error
    })
  }

  return scriptPromise
}

interface TurnstileChallengeProps {
  siteKey: string
  resetKey: number
  onToken: (token: string) => void
  onError: (message: string) => void
}

export function TurnstileChallenge({
  siteKey,
  resetKey,
  onToken,
  onError,
}: TurnstileChallengeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const callbacksRef = useRef({ onToken, onError })

  useEffect(() => {
    callbacksRef.current = { onToken, onError }
  }, [onToken, onError])

  useEffect(() => {
    let active = true
    let widgetId: string | undefined

    void loadTurnstileScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) {
          if (active) throw new Error('The security verification service did not initialize.')
          return
        }

        containerRef.current.replaceChildren()
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action: 'event_registration',
          callback: (token) => callbacksRef.current.onToken(token),
          'error-callback': () => {
            callbacksRef.current.onToken('')
            callbacksRef.current.onError('Security verification failed. Please try again.')
          },
          'expired-callback': () => callbacksRef.current.onToken(''),
        })
      })
      .catch((error: unknown) => {
        if (active) {
          callbacksRef.current.onError(
            error instanceof Error
              ? error.message
              : 'The security verification service could not be loaded.',
          )
        }
      })

    return () => {
      active = false
      if (widgetId) {
        try {
          window.turnstile?.remove(widgetId)
        } catch {
          // Ignore teardown races if the modal unmounted before Turnstile finished initializing.
        }
      }
    }
  }, [resetKey, siteKey])

  return <div ref={containerRef} className="turnstile-challenge" role="group" aria-label="Security verification" />
}
