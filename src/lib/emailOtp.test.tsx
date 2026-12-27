import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import authPagesSource from '../auth/AuthPages.tsx?raw'
import authModalSource from '../components/AuthModal.tsx?raw'
import eventsPageSource from '../components/EventsPage.tsx?raw'
import loginGateSource from '../components/LoginGate.tsx?raw'
import registerEventFnSource from '../../supabase/functions/register-event/index.ts?raw'
import referralMigrationSql from '../../supabase/migrations/20261227120000_event_registration_referral_and_profile.sql?raw'
import { EVENT_OCCUPATION_OPTIONS, normalizeReferralCode } from './registrationFlow'
import * as authProviderModule from '../auth/AuthProvider'
import { LoginPage, SignupPage } from '../auth/AuthPages'
import { AuthModal } from '../components/AuthModal'
import { LoginGate } from '../components/LoginGate'
import {
  EmailOtpLogin,
  mapEmailOtpAuthError,
  maskEmailAddress,
  normalizeEmailAddress,
  requestEmailOtp,
  verifyEmailOtpCode,
} from '../components/EmailOtpLogin'
import * as supabaseModule from './supabase'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Email 6-digit OTP authentication and Mobile OTP removal', () => {
  it('sends and verifies 6-digit email OTPs with expected Supabase Auth contracts', async () => {
    vi.spyOn(supabaseModule, 'isSupabaseConfigured').mockReturnValue(true)
    const signInWithOtp = vi.fn(async () => ({ data: { user: null, session: null }, error: null }))
    const verifyOtp = vi.fn(async () => ({ data: { user: null, session: null }, error: null }))
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { signInWithOtp, verifyOtp },
    } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)

    const sentEmail = await requestEmailOtp('  Sakshi@Sbjit.Edu.In  ')
    expect(sentEmail).toBe('sakshi@sbjit.edu.in')
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'sakshi@sbjit.edu.in',
      options: { shouldCreateUser: true },
    })

    const verifiedEmail = await verifyEmailOtpCode('SAKSHI@sbjit.edu.in', ' 482913 ')
    expect(verifiedEmail).toBe('sakshi@sbjit.edu.in')
    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'sakshi@sbjit.edu.in',
      token: '482913',
      type: 'email',
    })

    await expect(requestEmailOtp('not-an-email')).rejects.toThrow(/valid email/i)
    await expect(verifyEmailOtpCode('sakshi@sbjit.edu.in', '123')).rejects.toThrow(/6-digit/i)
  })

  it('masks email addresses and maps OTP errors clearly', () => {
    expect(normalizeEmailAddress('  Member@INNOVANTA.ORG ')).toBe('member@innovanta.org')
    expect(maskEmailAddress('member@innovanta.org')).toBe('m***r@innovanta.org')
    expect(mapEmailOtpAuthError(new Error('Token has expired'), 'verify')).toContain('expired')
    expect(mapEmailOtpAuthError(new Error('Invalid token'), 'verify')).toContain('incorrect')
    expect(mapEmailOtpAuthError(new Error('rate limit exceeded'), 'send')).toContain('wait a minute')
    expect(mapEmailOtpAuthError(new Error('otp_disabled'), 'send')).toMatch(
      /continue with google/i,
    )
  })

  it('renders Google-only authentication on AuthPages, AuthModal, and LoginGate without Email OTP or Mobile OTP UI', () => {
    expect(authPagesSource).not.toContain('PhoneOtpLogin')
    expect(authPagesSource).not.toContain('EmailOtpLogin')
    expect(authPagesSource).not.toContain('Continue with Email')
    expect(authPagesSource).not.toContain('Mobile OTP')
    expect(authModalSource).not.toContain('PhoneOtpLogin')
    expect(authModalSource).not.toContain('EmailOtpLogin')
    expect(authModalSource).not.toContain('Continue with Email')
    expect(authModalSource).not.toContain('Mobile OTP')
    expect(loginGateSource).not.toContain('PhoneOtpLogin')
    expect(loginGateSource).not.toContain('EmailOtpLogin')
    expect(loginGateSource).not.toContain('Continue with Email')
    expect(loginGateSource).not.toContain('Mobile OTP')

    vi.spyOn(authProviderModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: null,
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

    const loginHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>,
    )
    expect(loginHtml).toContain('Continue with Google')
    expect(loginHtml).not.toContain('Continue with Email')
    expect(loginHtml).not.toContain('Mobile OTP')

    const signupHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/signup']}>
        <SignupPage />
      </MemoryRouter>,
    )
    expect(signupHtml).toContain('Continue with Google')
    expect(signupHtml).not.toContain('Continue with Email')
    expect(signupHtml).not.toContain('Mobile OTP')

    const modalHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AuthModal
          mode="login"
          onClose={() => {}}
          onSwitchMode={() => {}}
          onSuccess={() => {}}
        />
      </MemoryRouter>,
    )
    expect(modalHtml).toContain('Continue with Google')
    expect(modalHtml).not.toContain('Continue with Email')
    expect(modalHtml).not.toContain('Mobile OTP')

    const gateHtml = renderToStaticMarkup(
      <MemoryRouter>
        <LoginGate open onSuccess={() => {}} onSkip={() => {}} />
      </MemoryRouter>,
    )
    expect(gateHtml).toContain('Continue with Google')
    expect(gateHtml).not.toContain('Continue with Email')
    expect(gateHtml).not.toContain('Mobile OTP')

    const emailStepHtml = renderToStaticMarkup(
      <EmailOtpLogin onVerified={() => {}} onBack={() => {}} />,
    )
    expect(emailStepHtml).toContain('Email address')
    expect(emailStepHtml).toContain('Send 6-digit code')
    expect(emailStepHtml).toContain('Back to Google sign-in')
  })

  it('supports optional uppercase referral code and inclusive non-student registration fields', () => {
    expect(normalizeReferralCode('  after10  ')).toBe('AFTER10')
    expect(normalizeReferralCode('   ')).toBe('')
    expect(EVENT_OCCUPATION_OPTIONS.map((o) => o.value)).toEqual([
      'Student',
      'Working professional',
      'Entrepreneur',
      'Freelancer',
      'Homemaker / household member',
      'Other',
    ])

    expect(eventsPageSource).toContain("regOccupation === 'Student'")
    expect(eventsPageSource).toContain('Referral Code')
    expect(eventsPageSource).toContain('Enter referral code (if any)')
    expect(eventsPageSource).toContain('referral_code: normalizeReferralCode(regReferralCode)')

    expect(registerEventFnSource).toContain("'referral_code'")
    expect(registerEventFnSource).toContain("'occupation'")
    expect(registerEventFnSource).toContain('trimmed.toUpperCase()')

    expect(referralMigrationSql).toContain('add column if not exists occupation text')
    expect(referralMigrationSql).toContain('add column if not exists referral_code text')
    expect(referralMigrationSql).toContain("upper(nullif(btrim(details->>'referral_code'), ''))")
  })
})
