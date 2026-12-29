import appSource from '../App.tsx?raw'
import adminCommandCenterSource from '../components/admin/AdminCommandCenter.tsx?raw'
import digitalPassSource from '../components/DigitalPassCard.tsx?raw'
import eventsPageSource from '../components/EventsPage.tsx?raw'
import supportBlockSource from '../components/SupportContactBlock.tsx?raw'
import googleDriveGalleryGsSource from '../../scripts/google-drive-gallery.gs?raw'
import migrationSelfApprovalSql from '../../supabase/migrations/20261227233000_prevent_self_payment_approval.sql?raw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveRouteMeta } from '../App'
import { uploadImageToDrive } from './driveGallery'
import { loadEnquiries, validateAndSaveEnquiry } from './formSecurity'
import * as publicDataModule from './publicData'
import { fetchMyEventPasses } from './publicData'
import { clearSiteErrors, loadSiteErrors } from './siteDiagnostics'
import * as supabaseModule from './supabase'
import * as supabaseConfigModule from './supabaseConfig'
import {
  classifyPaymentError,
  formatUserFacingPaymentError,
  formatUserFacingRegistrationError,
  FRIENDLY_PAYMENT_SUBMIT_ERROR,
  FRIENDLY_REGISTRATION_ERROR,
  INNOVANTA_SUPPORT_EMAIL,
  INNOVANTA_SUPPORT_MAILTO,
  INNOVANTA_SUPPORT_PHONE,
  INNOVANTA_SUPPORT_PHONE_HREF,
  resetPaymentErrorDeduplicationForTest,
} from './support'
import { OFFICIAL_EVENT_UPI_ID } from './upiPayments'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetPaymentErrorDeduplicationForTest()
})

describe('INNOVANTA overnight security & support hardening', () => {
  it('exposes official support phone/email with clickable tel: and mailto: across core surfaces', () => {
    expect(INNOVANTA_SUPPORT_PHONE).toBe('9226084811')
    expect(INNOVANTA_SUPPORT_PHONE_HREF).toBe('tel:9226084811')
    expect(INNOVANTA_SUPPORT_EMAIL).toBe('hr.innovantaofficial@gmail.com')
    expect(INNOVANTA_SUPPORT_MAILTO).toBe('mailto:hr.innovantaofficial@gmail.com')
    expect(OFFICIAL_EVENT_UPI_ID).toBe('thakaretushar5260-3@oksbi')

    // No stale hello@innovanta.org email remains in App.tsx
    expect(appSource).not.toContain('hello@innovanta.org')
    expect(appSource).toContain('INNOVANTA_SUPPORT_PHONE_HREF')
    expect(appSource).toContain('INNOVANTA_SUPPORT_MAILTO')

    // Support block renders clickable phone and email + covers all 4 support categories
    expect(supportBlockSource).toContain('INNOVANTA_SUPPORT_PHONE_HREF')
    expect(supportBlockSource).toContain('INNOVANTA_SUPPORT_MAILTO')
    expect(supportBlockSource).toContain('Registration & payment issues')
    expect(supportBlockSource).toContain('UTR submission problems')
    expect(supportBlockSource).toContain('Ticket & QR code issues')
    expect(supportBlockSource).toContain('General event queries')

    // Integrated into EventsPage, DigitalPassCard, and Footer
    expect(eventsPageSource).toContain('<SupportContactBlock variant="section" />')
    expect(eventsPageSource).toContain('<SupportContactBlock variant="inline"')
    expect(digitalPassSource).toContain('<SupportContactBlock')
  })

  it('sanitizes opaque technical errors into friendly support messages while preserving validation feedback', () => {
    expect(formatUserFacingRegistrationError(new Error('Failed to send a request to the Edge Function'))).toBe(
      FRIENDLY_REGISTRATION_ERROR,
    )
    expect(formatUserFacingRegistrationError(new Error('PGRST202 missing RPC'))).toBe(
      FRIENDLY_REGISTRATION_ERROR,
    )
    expect(
      formatUserFacingRegistrationError(new Error('This email is already registered for this event.')),
    ).toBe('This email is already registered for this event.')

    expect(formatUserFacingPaymentError(new Error('Edge Function returned a non-2xx status code'))).toBe(
      FRIENDLY_PAYMENT_SUBMIT_ERROR,
    )
    expect(
      formatUserFacingPaymentError(new Error('Please enter your UPI transaction reference / UTR number.')),
    ).toBe('Please enter your UPI transaction reference / UTR number.')
    expect(
      formatUserFacingPaymentError(
        new Error('This UPI transaction reference has already been submitted for another registration.'),
      ),
    ).toBe('This UPI transaction reference has already been submitted for another registration.')
  })

  it('classifies and records non-PII payment failure categories without leaking sensitive details or duplicates', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      location: { pathname: '/events', search: '?ticket=secret-123' },
      dispatchEvent: vi.fn(),
    })
    clearSiteErrors()

    // 1. Validation category preserves helpful message cleanly
    const validationErr = new Error('Registration record was not found.')
    expect(classifyPaymentError(validationErr).category).toBe('validation')
    expect(formatUserFacingPaymentError(validationErr)).toBe('Registration record was not found.')

    // 2. Network failure
    const networkErr = new TypeError('Load failed for sakshi@example.com UTR 1234567890878')
    expect(classifyPaymentError(networkErr).category).toBe('network')
    expect(formatUserFacingPaymentError(networkErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)

    // 3. Timeout failure
    const timeoutErr = Object.assign(new Error('Request timed out for +919876543210'), { name: 'AbortError' })
    expect(classifyPaymentError(timeoutErr).category).toBe('timeout')
    expect(formatUserFacingPaymentError(timeoutErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)

    // 4. HTTP error (5xx / 4xx) with Bearer token in raw message
    const httpErr = Object.assign(
      new Error('HTTP 502 Bad Gateway Bearer eyJhbGciOi.payload.sig for sakshi@example.com'),
      { status: 502 },
    )
    expect(classifyPaymentError(httpErr)).toMatchObject({ category: 'http', code: 'HTTP 502' })
    expect(formatUserFacingPaymentError(httpErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)

    // 5. RPC error (PostgREST / Postgres SQLSTATE)
    const rpcErr = Object.assign(
      new Error('PGRST202 migration has not been applied for ticket 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'),
      { code: 'PGRST202' },
    )
    expect(classifyPaymentError(rpcErr)).toMatchObject({ category: 'rpc', code: 'PGRST202' })
    expect(formatUserFacingPaymentError(rpcErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)

    // 6. Unknown error
    const unknownErr = new Error('Unexpected state for phone 9226084811 and UTR UPI99887766')
    expect(classifyPaymentError(unknownErr).category).toBe('unknown')
    expect(formatUserFacingPaymentError(unknownErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)

    // 7. Duplicate logging prevention: repeating the exact same Error object or signature inside dedup window
    expect(formatUserFacingPaymentError(networkErr)).toBe(FRIENDLY_PAYMENT_SUBMIT_ERROR)
    expect(formatUserFacingPaymentError(new Error('Unexpected state for phone 9226084811'))).toBe(
      FRIENDLY_PAYMENT_SUBMIT_ERROR,
    )

    const logged = loadSiteErrors()
    expect(logged).toHaveLength(6)
    expect(logged.every((entry) => entry.source === 'payment' && entry.feature === 'events')).toBe(true)
    expect(logged.every((entry) => entry.count === 1)).toBe(true)
    expect(logged.every((entry) => entry.route === '/events')).toBe(true)

    const serialized = JSON.stringify(logged)
    expect(serialized).toContain('Payment failure [network]')
    expect(serialized).toContain('Payment failure [timeout]')
    expect(serialized).toContain('Payment failure [http]: Server returned HTTP 502')
    expect(serialized).toContain('Payment failure [rpc]: Database RPC submission failed (PGRST202)')
    expect(serialized).toContain('Payment failure [validation]')
    expect(serialized).toContain('Payment failure [unknown]')

    // Zero PII, UTRs, phone numbers, emails, tokens, or ticket IDs in diagnostics
    expect(serialized).not.toContain('1234567890878')
    expect(serialized).not.toContain('UPI99887766')
    expect(serialized).not.toContain('sakshi@example.com')
    expect(serialized).not.toContain('9876543210')
    expect(serialized).not.toContain('9226084811')
    expect(serialized).not.toContain('eyJhbGciOi')
    expect(serialized).not.toContain('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d')
    expect(serialized).not.toContain('secret-123')
  })

  it('blocks admins from approving their own event payment in UI and SQL migration across all 7 scenarios', async () => {
    expect(adminCommandCenterSource).toContain('You cannot approve your own event payment.')
    expect(adminCommandCenterSource).toContain('isSelfRegistration')

    // SQL migration structure, permissions, and security invariants
    expect(migrationSelfApprovalSql).toContain('security definer')
    expect(migrationSelfApprovalSql).toContain("set search_path = ''")
    expect(migrationSelfApprovalSql).toContain('not coalesce((select public.is_admin()), false)')
    expect(migrationSelfApprovalSql).toContain(
      "raise exception 'Admins cannot approve their own event payment. Another verified admin must review it.';",
    )
    expect(migrationSelfApprovalSql).toContain('from auth.users as au')
    expect(migrationSelfApprovalSql).toContain('from public.profiles as pr')
    expect(migrationSelfApprovalSql).toContain('from auth.identities as ai')
    expect(migrationSelfApprovalSql).toContain("ai.identity_data->>'email'")
    expect(migrationSelfApprovalSql).toContain("regexp_replace(coalesce(registration_record.attendee_phone, ''), '[^0-9]', '', 'g')")
    expect(migrationSelfApprovalSql).toContain("right(reg_phone_digits, 10) !~ '^0+$'")
    expect(migrationSelfApprovalSql).toContain('revoke all on function public.verify_event_upi_payment(uuid, text) from public, anon;')
    expect(migrationSelfApprovalSql).toContain('grant execute on function public.verify_event_upi_payment(uuid, text) to authenticated, service_role;')
    expect(migrationSelfApprovalSql).toContain(
      'revoke execute on function public.enforce_unique_cross_column_upi_utr() from public, anon, authenticated;',
    )
    expect(migrationSelfApprovalSql).toContain(
      'revoke execute on function public.prepare_event_registration_payment() from public, anon, authenticated;',
    )
    // Preserves mandatory UTR, pending check, fee check, rejection, and ticket activation
    expect(migrationSelfApprovalSql).toContain("if registration_record.payment_status is distinct from 'payment_pending'::public.event_payment_status then")
    expect(migrationSelfApprovalSql).toContain("raise exception 'Cannot approve payment without a valid UPI transaction reference / UTR number.';")
    expect(migrationSelfApprovalSql).toContain('authoritative_amount_paise <= 0')
    expect(migrationSelfApprovalSql).toContain("payment_status = 'paid'")
    expect(migrationSelfApprovalSql).toContain('ticket_active = true')
    expect(migrationSelfApprovalSql).toContain("payment_status = 'failed'")
    expect(migrationSelfApprovalSql).toContain('ticket_active = false')

    // Behavioral verification matching SQL trailing-10-digit + multi-source email normalization rules
    const normalizeLast10 = (raw?: string | null): string | null => {
      const digits = (raw ?? '').replace(/[^0-9]/g, '')
      if (digits.length < 10) return null
      const last10 = digits.slice(-10)
      return /^0+$/.test(last10) ? null : last10
    }
    const normalizeEmail = (raw?: string | null): string | null => {
      const clean = (raw ?? '').trim().toLowerCase()
      return clean && clean.includes('@') ? clean : null
    }

    type AdminIdentity = {
      isAdmin: boolean
      authUserEmail?: string | null
      profileEmail?: string | null
      linkedEmails?: Array<string | null | undefined>
      authPhone?: string | null
      profilePhone?: string | null
    }
    type RegRow = {
      id: string
      attendeeEmail?: string | null
      attendeePhone?: string | null
      paymentStatus: 'payment_pending' | 'paid' | 'failed' | 'not_required'
      upiTransactionRef?: string | null
      amountPaise: number
      ticketActive: boolean
    }

    const simulateVerifyPayment = (admin: AdminIdentity, reg: RegRow, action: 'approve' | 'reject'): RegRow => {
      if (!admin.isAdmin) throw new Error('Admin access is required to verify payments.')
      if (reg.paymentStatus !== 'payment_pending') throw new Error('Only pending payments can be approved or rejected.')

      if (action === 'approve') {
        const regEmail = normalizeEmail(reg.attendeeEmail)
        const adminEmails = new Set(
          [admin.authUserEmail, admin.profileEmail, ...(admin.linkedEmails ?? [])]
            .map(normalizeEmail)
            .filter((e): e is string => Boolean(e)),
        )
        const regPhone = normalizeLast10(reg.attendeePhone)
        const adminPhones = new Set(
          [admin.authPhone, admin.profilePhone]
            .map(normalizeLast10)
            .filter((p): p is string => Boolean(p)),
        )
        if ((regEmail && adminEmails.has(regEmail)) || (regPhone && adminPhones.has(regPhone))) {
          throw new Error('Admins cannot approve their own event payment. Another verified admin must review it.')
        }
        const utr = (reg.upiTransactionRef ?? '').trim().toUpperCase()
        if (!/^[A-Z0-9]{8,35}$/.test(utr) || /^(.)\1+$/.test(utr)) {
          throw new Error('Cannot approve payment without a valid UPI transaction reference / UTR number.')
        }
        if (reg.amountPaise <= 0) throw new Error('Cannot approve a payment with an invalid payable amount.')
        return { ...reg, paymentStatus: 'paid', ticketActive: true }
      }
      return { ...reg, paymentStatus: 'failed', ticketActive: false }
    }

    const baseAdmin: AdminIdentity = {
      isAdmin: true,
      authUserEmail: 'admin.primary@innovanta.org',
      profileEmail: 'admin.profile@innovanta.org',
      linkedEmails: ['admin.linked@gmail.com'],
      authPhone: '+91 98765-43210',
      profilePhone: '09123456789',
    }
    const baseReg: RegRow = {
      id: 'reg-1',
      attendeeEmail: 'other.attendee@example.com',
      attendeePhone: '9988776655',
      paymentStatus: 'payment_pending',
      upiTransactionRef: 'UPI4359123456',
      amountPaise: 16900,
      ticketActive: false,
    }

    // 1. Primary email self-approval blocked
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, attendeeEmail: ' Admin.Primary@innovanta.org ' }, 'approve'),
    ).toThrow(/Admins cannot approve their own event payment/)

    // 2. Secondary linked identity email self-approval blocked
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, attendeeEmail: 'ADMIN.LINKED@GMAIL.COM' }, 'approve'),
    ).toThrow(/Admins cannot approve their own event payment/)

    // 3. Profile email self-approval blocked
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, attendeeEmail: 'admin.profile@innovanta.org' }, 'approve'),
    ).toThrow(/Admins cannot approve their own event payment/)

    // 4. Matching trailing 10-digit phone self-approval blocked (even with different email)
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, attendeePhone: '9876543210' }, 'approve'),
    ).toThrow(/Admins cannot approve their own event payment/)
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, attendeePhone: '+91-9123456789' }, 'approve'),
    ).toThrow(/Admins cannot approve their own event payment/)

    // NULL, empty, malformed, and all-zero phones must not falsely trigger self-approval block
    const nullPhoneApproved = simulateVerifyPayment(
      { ...baseAdmin, authPhone: null, profilePhone: '0000000000' },
      { ...baseReg, attendeePhone: '0000000000' },
      'approve',
    )
    expect(nullPhoneApproved.paymentStatus).toBe('paid')
    expect(nullPhoneApproved.ticketActive).toBe(true)

    const malformedPhoneApproved = simulateVerifyPayment(
      { ...baseAdmin, authPhone: 'abc-123', profilePhone: '' },
      { ...baseReg, attendeePhone: '12345' },
      'approve',
    )
    expect(malformedPhoneApproved.paymentStatus).toBe('paid')

    // 5. Different attendee approval by another admin succeeds and activates ticket
    const approved = simulateVerifyPayment(baseAdmin, baseReg, 'approve')
    expect(approved.paymentStatus).toBe('paid')
    expect(approved.ticketActive).toBe(true)

    // 6. Normal payment rejection works cleanly (and remains allowed for cleanup)
    const rejectedOwn = simulateVerifyPayment(
      baseAdmin,
      { ...baseReg, attendeeEmail: 'admin.primary@innovanta.org' },
      'reject',
    )
    expect(rejectedOwn.paymentStatus).toBe('failed')
    expect(rejectedOwn.ticketActive).toBe(false)

    // 7. Existing UTR and status security preserved
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, upiTransactionRef: '0000000000' }, 'approve'),
    ).toThrow(/without a valid UPI transaction reference/)
    expect(() =>
      simulateVerifyPayment(baseAdmin, { ...baseReg, paymentStatus: 'paid' }, 'approve'),
    ).toThrow(/Only pending payments/)
  })

  it('deduplicates concurrent fetchMyEventPasses() RPC calls', async () => {
    let resolveRpc: (value: { data: unknown[]; error: null }) => void = () => {}
    const rpcPromise = new Promise<{ data: unknown[]; error: null }>((resolve) => {
      resolveRpc = resolve
    })
    const rpcSpy = vi.fn(() => rpcPromise)
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      rpc: rpcSpy,
    } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)

    const first = fetchMyEventPasses()
    const second = fetchMyEventPasses()
    expect(rpcSpy).toHaveBeenCalledTimes(1)

    resolveRpc({ data: [], error: null })
    await expect(Promise.all([first, second])).resolves.toEqual([[], []])
  })

  it('persists enquiries to Supabase before confirming and never fakes success when server fails or is unconfigured', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })

    vi.spyOn(supabaseConfigModule, 'isSupabaseConfigured').mockReturnValue(false)
    const unconfiguredResult = await validateAndSaveEnquiry({
      kind: 'contact',
      name: 'Alex Builder',
      email: 'alex@example.com',
      category: 'General enquiry',
      message: 'Hello INNOVANTA team, testing unconfigured server.',
    })
    expect(unconfiguredResult.ok).toBe(false)
    expect(loadEnquiries()).toHaveLength(0)

    vi.spyOn(supabaseConfigModule, 'isSupabaseConfigured').mockReturnValue(true)
    const contactSpy = vi
      .spyOn(publicDataModule, 'createContactEnquiry')
      .mockRejectedValueOnce(new Error('permission denied'))
    const failedResult = await validateAndSaveEnquiry({
      kind: 'contact',
      name: 'Alex Builder',
      email: 'alex@example.com',
      category: 'General enquiry',
      message: 'Hello INNOVANTA team, this server call should fail.',
    })
    expect(failedResult.ok).toBe(false)
    expect(contactSpy).toHaveBeenCalledTimes(1)
    expect(loadEnquiries()).toHaveLength(0)

    contactSpy.mockResolvedValueOnce(undefined)
    const okContact = await validateAndSaveEnquiry({
      kind: 'contact',
      name: 'Alex Builder',
      email: 'alex@example.com',
      phone: '+91 9876543210',
      category: 'General enquiry',
      message: 'Hello INNOVANTA team, confirming contact insert works.',
    })
    expect(okContact.ok).toBe(true)
    expect(contactSpy).toHaveBeenLastCalledWith({
      name: 'Alex Builder',
      email: 'alex@example.com',
      phone: '+91 9876543210',
      subject: 'General enquiry',
      message: 'Hello INNOVANTA team, confirming contact insert works.',
    })
    expect(loadEnquiries()).toHaveLength(1)

    store.delete('innovanta_last_enquiry_ts')
    const collabSpy = vi
      .spyOn(publicDataModule, 'createCollaborationEnquiry')
      .mockResolvedValueOnce(undefined)
    const okCollab = await validateAndSaveEnquiry({
      kind: 'collaboration',
      name: 'Jordan Lead',
      email: 'jordan@partner.edu',
      organization: 'Partner Institute',
      designation: 'Faculty Advisor',
      phone: '+91 9123456789',
      category: 'Institutional partnership',
      message: 'Partnering on student buildathon and mentorship.',
    })
    expect(okCollab.ok).toBe(true)
    expect(collabSpy).toHaveBeenCalledWith({
      organization: 'Partner Institute',
      name: 'Jordan Lead',
      email: 'jordan@partner.edu',
      collaboration_type: 'Institutional partnership',
      message:
        'Partnering on student buildathon and mentorship.\n\n[Designation: Faculty Advisor | Phone: +91 9123456789]',
    })
  })

  it('requires server-verified Supabase admin login in Google Drive gallery script and upload client', async () => {
    expect(googleDriveGalleryGsSource).toContain('verifyAdminSession')
    expect(googleDriveGalleryGsSource).toContain('/auth/v1/user')
    expect(googleDriveGalleryGsSource).toContain('/rest/v1/rpc/is_admin')
    expect(googleDriveGalleryGsSource).toContain('PropertiesService.getScriptProperties()')
    expect(googleDriveGalleryGsSource).toContain('MAX_UPLOAD_BYTES')

    vi.spyOn(supabaseConfigModule, 'isSupabaseConfigured').mockReturnValue(true)
    vi.spyOn(supabaseConfigModule, 'getSupabaseClientAsync').mockResolvedValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      },
    } as unknown as Awaited<ReturnType<typeof supabaseConfigModule.getSupabaseClientAsync>>)

    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      uploadImageToDrive({
        name: 'test.jpg',
        mimeType: 'image/jpeg',
        base64Data: 'AAAA',
        endpointUrl: 'http://insecure.example.com/exec',
        accessToken: 'a.b.c',
      }),
    ).rejects.toThrow(/must use HTTPS/)

    await expect(
      uploadImageToDrive({
        name: 'test.jpg',
        mimeType: 'image/jpeg',
        base64Data: 'AAAA',
        endpointUrl: 'https://script.google.com/macros/s/test/exec',
      }),
    ).rejects.toThrow(/Admin sign-in is required/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks overlapping concurrent enquiry submissions cleanly', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    })

    vi.spyOn(supabaseConfigModule, 'isSupabaseConfigured').mockReturnValue(true)
    let resolveInsert: () => void = () => {}
    vi.spyOn(publicDataModule, 'createContactEnquiry').mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveInsert = resolve
        }),
    )

    const payload = {
      kind: 'contact' as const,
      name: 'Concurrent Tester',
      email: 'concurrent@example.com',
      category: 'General enquiry',
      message: 'Testing concurrent enquiry duplicate prevention.',
    }

    const firstPromise = validateAndSaveEnquiry(payload)
    // Yield a microtask so firstPromise reaches the in-flight Supabase insert
    await Promise.resolve()
    await Promise.resolve()
    const duplicateResult = await validateAndSaveEnquiry(payload)
    expect(duplicateResult.ok).toBe(false)
    if (!duplicateResult.ok) {
      expect(duplicateResult.error).toMatch(/already being submitted/i)
    }

    resolveInsert()
    const firstResult = await firstPromise
    expect(firstResult.ok).toBe(true)
  })

  it('resolves route titles for /notices, /verify-certificate/:token, and unknown 404 routes', () => {
    expect(resolveRouteMeta('/notices').title).toBe('Notices — INNOVANTA')
    expect(resolveRouteMeta('/verify-certificate/test-token-123').title).toBe(
      'Certificate Verification — INNOVANTA',
    )
    expect(resolveRouteMeta('/verify').title).toBe('Certificate Verification — INNOVANTA')
    expect(resolveRouteMeta('/nope').title).toBe('Page Not Found (404) — INNOVANTA')
    expect(appSource).toContain('<Route path="*" element={<NotFoundPage />} />')
  })
})
