import type {
  AdminEventCertificateRecord,
  AttendeeCertificateSummary,
  EventCertificateStatus,
  PublicCertificateVerification,
} from './database.types'
import { getSupabaseClient } from './supabase'

export interface ParticipantCertificate {
  id: string
  registrationId: string
  eventId: string
  certificateNumber: string
  verificationToken: string
  participantName: string
  eventName: string
  eventDate: string
  issuedAt: string
  status: EventCertificateStatus
  revokedAt?: string
}

export interface AdminParticipantCertificate extends ParticipantCertificate {
  participantEmail: string
  revokedReason?: string
  reissuedAt?: string
  ticketCode: string
  checkedInAt?: string
}

export function buildCertificateVerificationUrl(token: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://innovanta-community.vercel.app')
  return `${base.replace(/\/$/, '')}/verify-certificate/${encodeURIComponent(token.trim())}`
}

export function toParticipantCertificate(
  row: AttendeeCertificateSummary,
): ParticipantCertificate {
  return {
    id: row.id,
    registrationId: row.registration_id,
    eventId: row.event_id,
    certificateNumber: row.certificate_number,
    verificationToken: row.verification_token,
    participantName: row.participant_name,
    eventName: row.event_name,
    eventDate: row.event_date,
    issuedAt: row.issued_at,
    status: row.status,
    ...(row.revoked_at ? { revokedAt: row.revoked_at } : {}),
  }
}

export function toAdminParticipantCertificate(
  row: AdminEventCertificateRecord,
): AdminParticipantCertificate {
  return {
    ...toParticipantCertificate(row),
    participantEmail: row.participant_email,
    ticketCode: row.ticket_code,
    ...(row.revoked_reason ? { revokedReason: row.revoked_reason } : {}),
    ...(row.reissued_at ? { reissuedAt: row.reissued_at } : {}),
    ...(row.checked_in_at ? { checkedInAt: row.checked_in_at } : {}),
  }
}

function throwCertificateError(
  error: { code?: string; message: string } | null,
  unavailableMessage: string,
): never {
  if (!error) {
    throw new Error(unavailableMessage)
  }
  if (error.code && ['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code)) {
    throw new Error(`${unavailableMessage} Apply the certificates migration first.`)
  }
  throw new Error(error.message)
}

export async function fetchMyEventCertificates(): Promise<ParticipantCertificate[]> {
  const { data, error } = await getSupabaseClient().rpc('get_my_event_certificates')
  if (error) {
    throwCertificateError(error, 'Participation certificates are not enabled yet.')
  }
  return Array.isArray(data) ? data.map(toParticipantCertificate) : []
}

export async function ensureMyCheckedInCertificate(
  registrationId: string,
): Promise<ParticipantCertificate> {
  const cleanId = registrationId.trim()
  if (!cleanId) {
    throw new Error('Registration ID is required to retrieve your certificate.')
  }
  const { data, error } = await getSupabaseClient().rpc(
    'ensure_my_checked_in_certificate',
    { p_registration_id: cleanId },
  )
  if (error) {
    throwCertificateError(error, 'Participation certificates are not enabled yet.')
  }
  const record = Array.isArray(data) ? data[0] : data
  if (!record) {
    throw new Error('Certificate could not be generated for this registration.')
  }
  return toParticipantCertificate(record)
}

export async function verifyPublicCertificate(
  token: string,
): Promise<PublicCertificateVerification | null> {
  const cleanToken = token.trim()
  if (!cleanToken) return null
  const { data, error } = await getSupabaseClient().rpc('verify_public_certificate', {
    p_token: cleanToken,
  })
  if (error) {
    throwCertificateError(error, 'Certificate verification service is temporarily unavailable.')
  }
  const row = Array.isArray(data) ? data[0] : data
  return (row as PublicCertificateVerification | undefined) ?? null
}

export async function adminListEventCertificates(): Promise<AdminParticipantCertificate[]> {
  const { data, error } = await getSupabaseClient().rpc('admin_list_event_certificates')
  if (error) {
    throwCertificateError(error, 'Certificate management is not enabled yet.')
  }
  return Array.isArray(data) ? data.map(toAdminParticipantCertificate) : []
}

export async function revokeEventCertificate(certificateId: string, reason: string) {
  const cleanReason = reason.trim()
  if (cleanReason.length < 3) {
    throw new Error('Enter a brief revocation reason (at least 3 characters).')
  }
  const { data, error } = await getSupabaseClient().rpc('revoke_event_certificate', {
    p_certificate_id: certificateId.trim(),
    p_reason: cleanReason,
  })
  if (error) {
    throwCertificateError(error, 'Certificate revocation is unavailable.')
  }
  if (!data) throw new Error('The server did not confirm certificate revocation.')
  return data
}

export async function reissueEventCertificate(certificateId: string, reason?: string) {
  const { data, error } = await getSupabaseClient().rpc('reissue_event_certificate', {
    p_certificate_id: certificateId.trim(),
    p_reason: reason?.trim() || null,
  })
  if (error) {
    throwCertificateError(error, 'Certificate reissuance is unavailable.')
  }
  if (!data) throw new Error('The server did not confirm certificate reissuance.')
  return data
}
