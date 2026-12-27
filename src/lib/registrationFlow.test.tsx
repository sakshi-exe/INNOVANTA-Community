import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import appSource from '../App.tsx?raw'
import { LoginPage } from '../auth/AuthPages'
import * as authProviderModule from '../auth/AuthProvider'
import { AuthModal } from '../components/AuthModal'
import { EventCalendar } from '../components/EventCalendar'
import { EventsPage } from '../components/EventsPage'
import { UpcomingEventShowcase } from '../components/UpcomingEventShowcase'
import { PageTitle } from '../components/PagePrimitives'
import type { UpcomingEvent } from '../data/events'
import {
  clearPendingEventRegistration,
  PENDING_EVENT_REGISTRATION_KEY,
  readPendingEventRegistration,
  resolveEventRegistrationTarget,
  resolvePostLoginDestination,
  sanitizeInternalReturnPath,
  savePendingEventRegistration,
} from './registrationFlow'

const afterHoursEvent: UpcomingEvent = {
  id: 'cfac2d0b-631f-4621-ac2e-c52096b1ab91',
  name: 'AFTER HOURS',
  category: 'Community',
  posterTag: '17 January 2027',
  calendarDate: '2027-01-17',
  date: '17 January 2027',
  time: 'TBA',
  format: 'In-Person',
  venue: 'TBA',
  description: 'Get Together • Real Conversations.',
  status: 'OPEN',
  registrationPlatform: 'Official Registration Portal',
  entryFeePaise: 16900,
}

afterEach(() => {
  vi.restoreAllMocks()
  clearPendingEventRegistration()
})

describe('AFTER HOURS login-to-register flow and external registration URLs', () => {
  it('opens AuthModal immediately from onOpenLogin without !supaAuth.loading or introDone gating', () => {
    expect(appSource).not.toContain('loginRequested && !showMaintenanceScreen')
    expect(appSource).not.toContain('!supaAuth.loading && !user')
    expect(appSource).toContain('activeAuthModalMode !== null && !showMaintenanceScreen')
    expect(appSource).toContain('clearPendingEventRegistration()')

    vi.spyOn(authProviderModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: null,
      loading: true,
      configured: true,
      error: null,
      signUp: async () => false,
      signIn: async () => {},
      sendPhoneOtp: async () => {},
      verifyPhoneOtp: async () => {},
      requestPhoneLinkOtp: async () => {},
      verifyPhoneLinkOtp: async () => {},
      signInWithGoogle: async () => {},
      signOut: async () => {},
      clearLocalAuthState: async () => {},
      sendPasswordReset: async () => {},
      updatePassword: async () => {},
    })

    const modalHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AuthModal
          mode="login"
          subtitle="Sign in with Google to continue registering for AFTER HOURS."
          onClose={() => {}}
          onDismiss={() => {}}
          onSwitchMode={() => {}}
          onSuccess={() => {}}
        />
      </MemoryRouter>,
    )
    expect(modalHtml).toContain('Continue with Google')
    expect(modalHtml).toContain('AFTER HOURS')
    expect(modalHtml).toContain('auth-modal-logo')
    expect(modalHtml).toContain('/assets/innovanta-logo-mark.png')
    expect(modalHtml).not.toContain('favicon.svg')
    expect(modalHtml).not.toContain('Continue with Email')
    expect(modalHtml).not.toContain('Mobile OTP')
  })

  it('persists and clears pending event registration intent across OAuth /login redirect', () => {
    const store = new Map<string, string>()
    const originalWindow = (globalThis as { window?: unknown }).window
    ;(globalThis as { window?: unknown }).window = {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v)
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
    }

    try {
      savePendingEventRegistration({
        eventId: afterHoursEvent.id,
        eventName: afterHoursEvent.name,
        returnPath: '/events',
      })
      expect(store.has(PENDING_EVENT_REGISTRATION_KEY)).toBe(true)

      const pending = readPendingEventRegistration()
      expect(pending?.eventId).toBe(afterHoursEvent.id)
      expect(pending?.eventName).toBe('AFTER HOURS')
      expect(pending?.returnPath).toBe('/events')

      expect(sanitizeInternalReturnPath('https://evil.example.com')).toBe('/events')
      expect(sanitizeInternalReturnPath('//evil.example.com')).toBe('/events')
      expect(sanitizeInternalReturnPath('/events')).toBe('/events')

      expect(resolvePostLoginDestination({ adminAllowed: true, fallbackDestination: '/', pendingEvent: pending })).toBe('/events')
      expect(resolvePostLoginDestination({ adminAllowed: false, fallbackDestination: '/', pendingEvent: pending })).toBe('/events')
      expect(resolvePostLoginDestination({ adminAllowed: true, fallbackDestination: '/', pendingEvent: null })).toBe('/admin')
      expect(resolvePostLoginDestination({ adminAllowed: false, fallbackDestination: '/account', pendingEvent: null })).toBe('/account')

      // Mock an authenticated user on /login with pending event intent: renders cleanly without error
      vi.spyOn(authProviderModule, 'useAuth').mockReturnValue({
        user: {
          id: 'u-1',
          email: 'member@innovanta.org',
          email_confirmed_at: '2026-12-01T00:00:00Z',
        } as unknown as ReturnType<typeof authProviderModule.useAuth>['user'],
        session: null,
        profile: {
          id: 'u-1',
          email: 'member@innovanta.org',
          full_name: 'Member User',
          role: 'admin',
          phone: null,
          phone_verified_at: null,
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
        loading: false,
        configured: true,
        error: null,
        signUp: async () => false,
        signIn: async () => {},
        sendPhoneOtp: async () => {},
        verifyPhoneOtp: async () => {},
        requestPhoneLinkOtp: async () => {},
        verifyPhoneLinkOtp: async () => {},
        signInWithGoogle: async () => {},
        signOut: async () => {},
        clearLocalAuthState: async () => {},
        sendPasswordReset: async () => {},
        updatePassword: async () => {},
      })

      expect(() =>
        renderToStaticMarkup(
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/events" element={<div>Returned to Events</div>} />
            </Routes>
          </MemoryRouter>,
        ),
      ).not.toThrow()

      clearPendingEventRegistration()
      expect(readPendingEventRegistration()).toBeNull()
    } finally {
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
  })

  it('validates internal, external, missing, and invalid registration URLs safely', () => {
    expect(resolveEventRegistrationTarget({ name: 'AFTER HOURS', registrationUrl: null })).toEqual({
      kind: 'internal',
    })
    expect(resolveEventRegistrationTarget({ name: 'AFTER HOURS', registrationUrl: '' })).toEqual({
      kind: 'internal',
    })
    expect(
      resolveEventRegistrationTarget({
        name: 'External Summit',
        registrationUrl: 'https://lu.ma/innovanta-after-hours',
      }),
    ).toEqual({
      kind: 'external',
      url: 'https://lu.ma/innovanta-after-hours',
    })
    expect(
      resolveEventRegistrationTarget({
        name: 'Broken Form',
        registrationUrl: 'https://forms.gle/',
      }).kind,
    ).toBe('invalid_external')
    expect(
      resolveEventRegistrationTarget({
        name: 'Bad URL',
        registrationUrl: 'javascript:alert(1)',
      }).kind,
    ).toBe('invalid_external')
    expect(
      resolveEventRegistrationTarget({
        name: 'Whitespace URL',
        registrationUrl: '   ',
      }).kind,
    ).toBe('invalid_external')
  })

  it('renders Log in to register when unauthenticated, Register now when authenticated, and external/invalid CTAs cleanly', () => {
    const loggedOutCard = renderToStaticMarkup(
      <UpcomingEventShowcase
        event={afterHoursEvent}
        index={0}
        isAdmin={false}
        canRegister={false}
        hasExistingPass={false}
        onRequireLogin={() => {}}
        onRegisterModal={() => {}}
        onViewPass={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(loggedOutCard).toContain('Log in to register')
    expect(loggedOutCard).not.toContain('disabled')

    const loggedInInternalCard = renderToStaticMarkup(
      <UpcomingEventShowcase
        event={afterHoursEvent}
        index={0}
        isAdmin={false}
        canRegister
        hasExistingPass={false}
        onRequireLogin={() => {}}
        onRegisterModal={() => {}}
        onViewPass={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(loggedInInternalCard).toContain('Register now')
    expect(loggedInInternalCard).not.toContain('href=')

    const loggedInExternalCard = renderToStaticMarkup(
      <UpcomingEventShowcase
        event={{ ...afterHoursEvent, registrationUrl: 'https://lu.ma/after-hours' }}
        index={0}
        isAdmin={false}
        canRegister
        hasExistingPass={false}
        onRequireLogin={() => {}}
        onRegisterModal={() => {}}
        onViewPass={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(loggedInExternalCard).toContain('href="https://lu.ma/after-hours"')
    expect(loggedInExternalCard).toContain('target="_blank"')
    expect(loggedInExternalCard).toContain('rel="noopener noreferrer"')

    const invalidUrlCard = renderToStaticMarkup(
      <UpcomingEventShowcase
        event={{ ...afterHoursEvent, registrationUrl: 'https://forms.gle/' }}
        index={0}
        isAdmin={false}
        canRegister
        hasExistingPass={false}
        registrationNotice="Registration link for AFTER HOURS is missing or incomplete. Please contact the event organizers."
        onRequireLogin={() => {}}
        onRegisterModal={() => {}}
        onViewPass={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(invalidUrlCard).not.toContain('href="https://forms.gle/"')
    expect(invalidUrlCard).toContain('missing or incomplete')

    const todayDate = new Date()
    const todayKey = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`
    const calendarLoggedOut = renderToStaticMarkup(
      <EventCalendar
        upcoming={[{ ...afterHoursEvent, calendarDate: todayKey }]}
        past={[]}
        canRegister={false}
        onRequireLogin={() => {}}
        onRegister={() => {}}
        onOpenGallery={() => {}}
      />,
    )
    expect(calendarLoggedOut).toContain('Log in to register')
  })

  it('renders EventsPage safely with auth context and without throwing on unauthenticated state', () => {
    vi.spyOn(authProviderModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: null,
      loading: false,
      configured: false,
      error: null,
      signUp: async () => false,
      signIn: async () => {},
      sendPhoneOtp: async () => {},
      verifyPhoneOtp: async () => {},
      requestPhoneLinkOtp: async () => {},
      verifyPhoneLinkOtp: async () => {},
      signInWithGoogle: async () => {},
      signOut: async () => {},
      clearLocalAuthState: async () => {},
      sendPasswordReset: async () => {},
      updatePassword: async () => {},
    })

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/events']}>
        <EventsPage PageTitle={PageTitle} isAuthenticated={false} onRequireLogin={() => {}} />
      </MemoryRouter>,
    )
    expect(html).toContain('Upcoming events')
    expect(html).toContain('The Other Side')
  })
})
