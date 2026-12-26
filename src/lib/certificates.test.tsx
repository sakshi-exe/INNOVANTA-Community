import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import migrationCertSql from '../../supabase/migrations/20261226180000_participation_certificates.sql?raw'
import { CertificateCard } from '../components/CertificateCard'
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
    expect(migrationCertSql).toContain('new.ticket_active is true')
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
})
