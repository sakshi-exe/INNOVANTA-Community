import { renderToStaticMarkup } from 'react-dom/server'
import { Route, Routes, MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import migrationCertSql from '../../supabase/migrations/20261226180000_participation_certificates.sql?raw'
import { CertificateCard } from '../components/CertificateCard'
import {
  CertificateVerifyPage,
  resolveCertificateVerificationOutcome,
} from '../components/CertificateVerifyPage'
import {
  adminListEventCertificates,
  buildCertificateVerificationUrl,
  ensureMyCheckedInCertificate,
  fetchMyEventCertificates,
  reissueEventCertificate,
  revokeEventCertificate,
  verifyPublicCertificate,
} from './certificates'
import {
  buildA4LandscapePdfFromJpeg,
  formatCertificatePdfFilename,
} from './certificatePdf'
import type { AttendeeCertificateSummary, PublicCertificateVerification } from './database.types'
import * as supabaseModule from './supabase'

function mockRpc(
  implementation: (
    fn: string,
    params?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>,
) {
  const rpcSpy = vi.fn(implementation)
  vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
    rpc: rpcSpy,
  } as unknown as ReturnType<typeof supabaseModule.getSupabaseClient>)
  return rpcSpy
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('INNOVANTA Digital Participation Certificate System', () => {
  const sampleRegId = '11111111-2222-4333-8444-555555555555'
  const sampleEventId = '9061ab47-c141-468a-b8be-1951d6074f07'
  const sampleCertId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const sampleToken = '9f8e7d6c5b4a392817263544aabbccddeeff001122334455'

  it('issues, persists, retrieves across logins/refreshes, and revokes/reissues certificates securely', async () => {
    // 1. Checked-in registration never issues twice and persists across get_my_event_certificates()
    const summary: AttendeeCertificateSummary = {
      id: sampleCertId,
      registration_id: sampleRegId,
      event_id: sampleEventId,
      certificate_number: 'INV-CERT-2026-AB12CD34EF',
      verification_token: sampleToken,
      participant_name: 'Sakshi Rakhade',
      event_name: 'AFTER HOURS',
      event_date: '10 January 2027',
      issued_at: '2026-12-26T15:00:00Z',
      status: 'issued',
      revoked_at: null,
    }

    mockRpc(async (fn) => {
      if (fn === 'get_my_event_certificates') return { data: [summary], error: null }
      if (fn === 'ensure_my_checked_in_certificate') return { data: [summary], error: null }
      return { data: null, error: null }
    })

    const mine = await fetchMyEventCertificates()
    expect(mine).toHaveLength(1)
    expect(mine[0]?.certificateNumber).toBe('INV-CERT-2026-AB12CD34EF')
    expect(mine[0]?.verificationToken).toBe(sampleToken)

    const ensured = await ensureMyCheckedInCertificate(sampleRegId)
    expect(ensured.id).toBe(sampleCertId)

    // 2. Reject claiming a certificate before check-in or for another attendee
    mockRpc(async () => ({
      data: null,
      error: { message: 'Certificates can only be issued after verified event check-in.' },
    }))
    await expect(ensureMyCheckedInCertificate(sampleRegId)).rejects.toThrow(
      /verified event check-in/i,
    )

    mockRpc(async () => ({
      data: null,
      error: { message: 'You do not have permission to access this registration certificate.' },
    }))
    await expect(ensureMyCheckedInCertificate(sampleRegId)).rejects.toThrow(
      /do not have permission/i,
    )

    // 3. Public QR verification returns VALID without PII, REVOKED when revoked, null when unknown
    const validPublicRow: PublicCertificateVerification = {
      verification_status: 'VALID',
      certificate_number: 'INV-CERT-2026-AB12CD34EF',
      participant_name: 'Sakshi Rakhade',
      event_name: 'AFTER HOURS',
      event_date: '10 January 2027',
      issued_at: '2026-12-26T15:00:00Z',
      participation_status: 'Confirmed Participant',
      revoked_at: null,
    }
    mockRpc(async (fn, params) => {
      expect(fn).toBe('verify_public_certificate')
      if (params?.p_token === sampleToken) return { data: [validPublicRow], error: null }
      if (params?.p_token === 'revoked_token_1234') {
        return {
          data: [
            {
              ...validPublicRow,
              verification_status: 'REVOKED',
              participation_status: 'Certificate Revoked',
              revoked_at: '2026-12-26T16:00:00Z',
            },
          ],
          error: null,
        }
      }
      return { data: [], error: null }
    })

    const validResult = await verifyPublicCertificate(sampleToken)
    expect(validResult?.verification_status).toBe('VALID')
    expect((validResult as unknown as Record<string, unknown>).participant_email).toBeUndefined()
    expect((validResult as unknown as Record<string, unknown>).registration_id).toBeUndefined()

    const revokedResult = await verifyPublicCertificate('revoked_token_1234')
    expect(revokedResult?.verification_status).toBe('REVOKED')

    const missingResult = await verifyPublicCertificate('unknown_token_9999')
    expect(missingResult).toBeNull()

    // 4. Admin list, revoke (requires reason), and reissue rotate token
    await expect(revokeEventCertificate(sampleCertId, 'ab')).rejects.toThrow(/reason/i)

    mockRpc(async (fn, params) => {
      if (fn === 'revoke_event_certificate') {
        expect(params).toEqual({ p_certificate_id: sampleCertId, p_reason: 'Test revoke' })
        return { data: { id: sampleCertId, status: 'revoked' }, error: null }
      }
      if (fn === 'reissue_event_certificate') {
        expect(params).toEqual({ p_certificate_id: sampleCertId, p_reason: 'Rotate token' })
        return {
          data: { id: sampleCertId, status: 'issued', verification_token: 'new_rotated_token' },
          error: null,
        }
      }
      if (fn === 'admin_list_event_certificates') {
        return {
          data: [
            {
              ...summary,
              participant_email: 'sakshi@sbjit.edu.in',
              revoked_reason: null,
              reissued_at: null,
              ticket_code: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
              checked_in_at: '2026-12-26T15:00:00Z',
            },
          ],
          error: null,
        }
      }
      return { data: null, error: null }
    })

    const listed = await adminListEventCertificates()
    expect(listed).toHaveLength(1)
    await revokeEventCertificate(sampleCertId, 'Test revoke')
    const reissued = await reissueEventCertificate(sampleCertId, 'Rotate token')
    expect(reissued.verification_token).toBe('new_rotated_token')
  })

  it('renders AFTER HOURS collectible landscape certificate preview and generates valid A4 landscape PDF binary', () => {
    const verifyUrl = buildCertificateVerificationUrl(sampleToken, 'https://innovanta-community.vercel.app')
    expect(verifyUrl).toBe(
      `https://innovanta-community.vercel.app/verify-certificate/${sampleToken}`,
    )

    const filename = formatCertificatePdfFilename('Sakshi Rakhade', 'AFTER HOURS')
    expect(filename).toBe('INNOVANTA_Certificate_Sakshi_Rakhade_AFTER_HOURS.pdf')

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <CertificateCard
          certificate={{
            id: sampleCertId,
            registrationId: sampleRegId,
            eventId: sampleEventId,
            certificateNumber: 'INV-CERT-2026-AB12CD34EF',
            verificationToken: sampleToken,
            participantName: 'Sakshi Rakhade',
            eventName: 'AFTER HOURS',
            eventDate: '10 January 2027',
            issuedAt: '2026-12-26T15:00:00Z',
            status: 'issued',
          }}
        />
      </MemoryRouter>,
    )

    expect(html).toContain('CERTIFICATE OF PARTICIPATION')
    expect(html).toContain('This certificate is proudly presented to')
    expect(html).toContain('Sakshi Rakhade')
    expect(html).toContain('AFTER HOURS')
    expect(html).toContain('INV-CERT-2026-AB12CD34EF')
    expect(html).toContain('Founder')
    expect(html).toContain('MANIFEST')
    expect(html).toContain('Scan to verify authenticity')
    expect(html).toContain(`/verify-certificate/${sampleToken}`)
    expect(html).toContain('Download PDF')

    // Verify native A4 Landscape PDF 1.4 binary structure
    const dummyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9])
    const pdfBytes = buildA4LandscapePdfFromJpeg(dummyJpeg, 1684, 1190)
    const pdfText = Array.from(pdfBytes)
      .map((b) => String.fromCharCode(b))
      .join('')
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true)
    expect(pdfText).toContain('/MediaBox [0 0 841.89 595.28]')
    expect(pdfText).toContain('/Filter /DCTDecode')
    expect(pdfText).toContain('xref')
    expect(pdfText).toContain('%%EOF')
  })

  it('verifies certificate migration enforces check-in trigger, unique constraints, RLS, and safe public verification', () => {
    expect(migrationCertSql).toContain('unique (registration_id)')
    expect(migrationCertSql).toContain('unique (registration_id, event_id)')
    expect(migrationCertSql).toContain('extensions.gen_random_bytes(24)')
    expect(migrationCertSql).toContain('after update of status on public.event_registrations')
    expect(migrationCertSql).toContain("new.status is not distinct from 'checked_in'")
    expect(migrationCertSql).toContain("old.status is distinct from 'checked_in'")
    expect(migrationCertSql).toContain('new.checked_in_at is not null')
    expect(migrationCertSql).toContain('new.ticket_active is true')
    expect(migrationCertSql).toContain(
      "new.payment_status is not distinct from 'not_required'::public.event_payment_status",
    )
    expect(migrationCertSql).toContain(
      "new.payment_status is not distinct from 'paid'::public.event_payment_status",
    )
    expect(migrationCertSql).toContain('on conflict (registration_id) do nothing')
    expect(migrationCertSql).toContain(
      'revoke all on function public.issue_certificate_for_checked_in_registration(uuid, uuid) from public, anon, authenticated',
    )
    expect(migrationCertSql).toContain(
      'revoke all on function public.revoke_event_certificate(uuid, text) from public, anon',
    )
    expect(migrationCertSql).toContain(
      'revoke all on function public.reissue_event_certificate(uuid, text) from public, anon',
    )
    expect(migrationCertSql).toContain('set search_path = \'\'')
    expect(migrationCertSql).toContain('enable row level security')
    expect(migrationCertSql).toContain('grant select on table public.event_certificates to authenticated')
  })

  it('enforces exact trigger, unpaid, inactive, idempotent repeat check-in, and backfill rules', () => {
    const triggerStart = migrationCertSql.indexOf('create or replace function public.trigger_issue_certificate_on_checkin()')
    const triggerEnd = migrationCertSql.indexOf('create or replace function public.ensure_my_checked_in_certificate')
    const triggerSql = migrationCertSql.slice(triggerStart, triggerEnd)

    // 1. Trigger must only fire on transition into checked_in (NEW = checked_in, OLD != checked_in)
    expect(triggerSql).toContain("new.status is not distinct from 'checked_in'::public.event_attendee_status")
    expect(triggerSql).toContain("old.status is distinct from 'checked_in'::public.event_attendee_status")
    expect(triggerSql).not.toContain("new.status is distinct from 'checked_in'")
    expect(triggerSql).toContain('new.checked_in_at is not null')
    expect(triggerSql).toContain('new.ticket_active is true')
    expect(triggerSql).toContain("new.payment_status is not distinct from 'paid'::public.event_payment_status")
    expect(triggerSql).toContain("new.payment_status is not distinct from 'not_required'::public.event_payment_status")

    // Exact predicate mirror of trigger_issue_certificate_on_checkin + backfill DO block
    type RegRow = {
      id: string
      status: string
      checkedInAt: string | null
      checkedInBy: string | null
      ticketActive: boolean
      paymentStatus: string | null
    }
    const ledger = new Map<string, { id: string; registrationId: string }>()

    const issueIdempotent = (row: RegRow) => {
      if (
        row.status !== 'checked_in' ||
        !row.checkedInAt ||
        row.ticketActive !== true ||
        (row.paymentStatus !== 'paid' && row.paymentStatus !== 'not_required')
      ) {
        return null
      }
      const existing = ledger.get(row.id)
      if (existing) return existing
      const created = { id: `cert-${row.id}`, registrationId: row.id }
      ledger.set(row.id, created)
      return created
    }

    const simulateCheckInUpdate = (oldRow: RegRow, newRow: RegRow) => {
      if (
        newRow.status === 'checked_in' &&
        oldRow.status !== 'checked_in' &&
        newRow.checkedInAt !== null &&
        newRow.ticketActive === true &&
        (newRow.paymentStatus === 'paid' || newRow.paymentStatus === 'not_required')
      ) {
        return issueIdempotent(newRow)
      }
      return null
    }

    // Eligible paid check-in -> issues exactly 1 certificate
    const paidBefore: RegRow = {
      id: 'reg-paid',
      status: 'confirmed',
      checkedInAt: null,
      checkedInBy: null,
      ticketActive: true,
      paymentStatus: 'paid',
    }
    const paidAfter: RegRow = {
      ...paidBefore,
      status: 'checked_in',
      checkedInAt: '2026-12-26T18:00:00Z',
      checkedInBy: 'admin-1',
    }
    expect(simulateCheckInUpdate(paidBefore, paidAfter)).toEqual({
      id: 'cert-reg-paid',
      registrationId: 'reg-paid',
    })
    expect(ledger.size).toBe(1)

    // Repeated check-in / subsequent update while OLD.status is already checked_in -> no duplicate
    expect(simulateCheckInUpdate(paidAfter, { ...paidAfter })).toBeNull()
    expect(issueIdempotent(paidAfter)?.id).toBe('cert-reg-paid')
    expect(ledger.size).toBe(1)

    // Unpaid registration -> never receives certificate
    expect(
      simulateCheckInUpdate(
        { ...paidBefore, id: 'reg-pending', paymentStatus: 'payment_pending' },
        { ...paidAfter, id: 'reg-pending', paymentStatus: 'payment_pending' },
      ),
    ).toBeNull()
    expect(ledger.has('reg-pending')).toBe(false)

    // Inactive ticket -> never receives certificate
    expect(
      simulateCheckInUpdate(
        { ...paidBefore, id: 'reg-inactive', ticketActive: false },
        { ...paidAfter, id: 'reg-inactive', ticketActive: false },
      ),
    ).toBeNull()
    expect(ledger.has('reg-inactive')).toBe(false)

    // Missing checked_in_at -> never receives certificate
    expect(
      simulateCheckInUpdate(
        { ...paidBefore, id: 'reg-no-ts' },
        { ...paidAfter, id: 'reg-no-ts', checkedInAt: null },
      ),
    ).toBeNull()

    // Backfill SQL verification + pre-existing checked-in free registration handling
    const backfillStart = migrationCertSql.indexOf('-- 8. Backfill')
    const backfillSql = migrationCertSql.slice(backfillStart)
    expect(backfillSql).toContain("r.status is not distinct from 'checked_in'::public.event_attendee_status")
    expect(backfillSql).toContain('r.checked_in_at is not null')
    expect(backfillSql).toContain('r.ticket_active is true')
    expect(backfillSql).toContain('not exists (')

    const existingRows: RegRow[] = [
      paidAfter, // already has cert -> skipped/idempotent
      {
        id: 'reg-free-backfill',
        status: 'checked_in',
        checkedInAt: '2026-10-18T12:00:00Z',
        checkedInBy: null,
        ticketActive: true,
        paymentStatus: 'not_required',
      },
      {
        id: 'reg-unpaid-backfill',
        status: 'checked_in',
        checkedInAt: '2026-10-18T12:00:00Z',
        checkedInBy: null,
        ticketActive: true,
        paymentStatus: 'payment_pending',
      },
    ]
    for (const row of existingRows) {
      if (!ledger.has(row.id)) issueIdempotent(row)
    }
    expect(ledger.size).toBe(2)
    expect(ledger.has('reg-free-backfill')).toBe(true)
    expect(ledger.has('reg-unpaid-backfill')).toBe(false)
  })

  it('renders CertificateVerifyPage cleanly across loading, valid, revoked, invalid, and error states', async () => {
    // 1. Direct /verify?uid=test-123 URL navigation pre-populates uid and renders visible loading UI (never blank)
    const loadingHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/verify?uid=test-123']}>
        <Routes>
          <Route path="/verify" element={<CertificateVerifyPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(loadingHtml).toContain('Certificate verification')
    expect(loadingHtml).toContain('value="test-123"')
    expect(loadingHtml).toContain('VERIFYING CREDENTIAL…')
    expect(loadingHtml).toContain('Checking live INNOVANTA credential records…')

    // Direct /verify-certificate/:token URL navigation also renders cleanly
    const paramHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/verify-certificate/${sampleToken}`]}>
        <Routes>
          <Route path="/verify-certificate/:token" element={<CertificateVerifyPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(paramHtml).toContain(`value="${sampleToken}"`)
    expect(paramHtml).toContain('VERIFYING CREDENTIAL…')

    // 3. Verify all 4 resolved verification states (zero-row INVALID, VALID, REVOKED, service ERROR)
    const validRecord: PublicCertificateVerification = {
      verification_status: 'VALID',
      certificate_number: 'INV-CERT-2026-AB12CD34EF',
      participant_name: 'Sakshi Rakhade',
      event_name: 'AFTER HOURS',
      event_date: '10 January 2027',
      issued_at: '2026-12-26T15:00:00Z',
      participation_status: 'Confirmed Participant',
      revoked_at: null,
    }
    const revokedRecord: PublicCertificateVerification = {
      ...validRecord,
      verification_status: 'REVOKED',
      participation_status: 'Certificate Revoked',
      revoked_at: '2026-12-26T16:00:00Z',
    }

    const rpcSpy = mockRpc(async (fn, params) => {
      expect(fn).toBe('verify_public_certificate')
      expect(params).toHaveProperty('p_token')
      if (params?.p_token === sampleToken) return { data: [validRecord], error: null }
      if (params?.p_token === 'revoked_token_1234') return { data: [revokedRecord], error: null }
      if (params?.p_token === 'service-fail-token') {
        return { data: null, error: { message: 'network timeout' } }
      }
      // Fake token like test-123 returns zero rows from PostgREST
      return { data: [], error: null }
    })

    const invalidOutcome = await resolveCertificateVerificationOutcome('test-123', {
      configured: true,
      verifyToken: verifyPublicCertificate,
    })
    expect(rpcSpy).toHaveBeenCalledWith('verify_public_certificate', { p_token: 'test-123' })
    expect(invalidOutcome.status).toBe('invalid')
    expect(invalidOutcome.record).toBeNull()

    const invalidHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/verify?uid=test-123']}>
        <CertificateVerifyPage initialOutcome={invalidOutcome} />
      </MemoryRouter>,
    )
    expect(invalidHtml).toContain('INVALID CERTIFICATE')
    expect(invalidHtml).toContain(
      'INVALID — No active, checked-in participation certificate was found for this token.',
    )

    const validOutcome = await resolveCertificateVerificationOutcome(sampleToken, {
      configured: true,
      verifyToken: verifyPublicCertificate,
    })
    expect(validOutcome.status).toBe('valid')
    const validHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/verify?uid=${sampleToken}`]}>
        <CertificateVerifyPage initialOutcome={validOutcome} />
      </MemoryRouter>,
    )
    expect(validHtml).toContain('VALID CERTIFICATE')
    expect(validHtml).toContain('Sakshi Rakhade')
    expect(validHtml).toContain('AFTER HOURS')
    expect(validHtml).toContain('INV-CERT-2026-AB12CD34EF')
    expect(validHtml).not.toContain('sakshi@')

    const revokedOutcome = await resolveCertificateVerificationOutcome('revoked_token_1234', {
      configured: true,
      verifyToken: verifyPublicCertificate,
    })
    expect(revokedOutcome.status).toBe('revoked')
    const revokedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/verify?uid=revoked_token_1234']}>
        <CertificateVerifyPage initialOutcome={revokedOutcome} />
      </MemoryRouter>,
    )
    expect(revokedHtml).toContain('REVOKED CERTIFICATE')
    expect(revokedHtml).toContain('Revoked date')

    const rpcErrorOutcome = await resolveCertificateVerificationOutcome('service-fail-token', {
      configured: true,
      verifyToken: verifyPublicCertificate,
    })
    expect(rpcErrorOutcome.status).toBe('error')
    const unconfiguredOutcome = await resolveCertificateVerificationOutcome('test-123', {
      configured: false,
      verifyToken: verifyPublicCertificate,
    })
    expect(unconfiguredOutcome.status).toBe('error')

    const errorHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/verify?uid=service-fail-token']}>
        <CertificateVerifyPage initialOutcome={rpcErrorOutcome} />
      </MemoryRouter>,
    )
    expect(errorHtml).toContain('VERIFICATION UNAVAILABLE')
    expect(errorHtml).toContain('We could not complete verification right now. Please try again later.')
  })
})
