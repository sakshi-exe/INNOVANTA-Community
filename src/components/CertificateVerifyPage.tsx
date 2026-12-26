import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, BadgeCheck, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { verifyPublicCertificate } from '../lib/certificates'
import type { PublicCertificateVerification } from '../lib/database.types'
import { isSupabaseConfigured } from '../lib/supabase'
import './CertificateVerifyPage.css'

export type VerifyUiState = 'idle' | 'loading' | 'valid' | 'revoked' | 'invalid' | 'error'

export interface VerifyOutcome {
  status: Exclude<VerifyUiState, 'idle' | 'loading'>
  record: PublicCertificateVerification | null
  message: string
}

export async function resolveCertificateVerificationOutcome(
  rawValue: string,
  options: {
    configured: boolean
    verifyToken: (token: string) => Promise<PublicCertificateVerification | null>
  },
): Promise<VerifyOutcome> {
  const normalized = rawValue.trim()
  if (!normalized) {
    return {
      status: 'invalid',
      record: null,
      message: 'Enter a certificate token or certificate ID to verify.',
    }
  }
  if (!/^[A-Za-z0-9_-]{8,96}$/.test(normalized)) {
    return {
      status: 'invalid',
      record: null,
      message: 'This certificate token or ID format is invalid.',
    }
  }
  if (!options.configured) {
    return {
      status: 'error',
      record: null,
      message: 'Verification is temporarily unavailable. Please try again later.',
    }
  }

  try {
    const result = await options.verifyToken(normalized)
    if (!result || result.verification_status === 'INVALID') {
      return {
        status: 'invalid',
        record: null,
        message: 'INVALID — No active, checked-in participation certificate was found for this token.',
      }
    }
    if (result.verification_status === 'REVOKED') {
      return {
        status: 'revoked',
        record: result,
        message: 'REVOKED — This certificate has been revoked by INNOVANTA and is no longer valid.',
      }
    }
    return {
      status: 'valid',
      record: result,
      message: 'VALID — This certificate is authentic and issued by INNOVANTA after verified attendance.',
    }
  } catch {
    return {
      status: 'error',
      record: null,
      message: 'We could not complete verification right now. Please try again later.',
    }
  }
}

function formatCredentialDate(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function CertificateVerifyPage({
  initialOutcome,
}: {
  initialOutcome?: VerifyOutcome
} = {}) {
  const { token: paramToken } = useParams<{ token?: string }>()
  const [searchParams] = useSearchParams()
  const initialInput =
    paramToken ?? searchParams.get('token') ?? searchParams.get('uid') ?? ''
  const [tokenInput, setTokenInput] = useState(initialInput)
  const [record, setRecord] = useState<PublicCertificateVerification | null>(
    initialOutcome?.record ?? null,
  )
  const [status, setStatus] = useState<VerifyUiState>(
    initialOutcome?.status ?? (initialInput.trim() ? 'loading' : 'idle'),
  )
  const [message, setMessage] = useState(
    initialOutcome?.message ??
      (initialInput.trim()
        ? 'Checking live INNOVANTA credential records…'
        : 'Enter the certificate verification token or certificate ID printed on the credential.'),
  )
  const requestIdRef = useRef(0)

  const verify = useCallback(async (rawValue: string) => {
    const requestId = ++requestIdRef.current
    const normalized = rawValue.trim()
    if (!normalized || !/^[A-Za-z0-9_-]{8,96}$/.test(normalized) || !isSupabaseConfigured()) {
      const immediate = await resolveCertificateVerificationOutcome(rawValue, {
        configured: isSupabaseConfigured(),
        verifyToken: verifyPublicCertificate,
      })
      if (requestId !== requestIdRef.current) return
      setStatus(immediate.status)
      setRecord(immediate.record)
      setMessage(immediate.message)
      return
    }

    setStatus('loading')
    setRecord(null)
    setMessage('Checking live INNOVANTA credential records…')
    const outcome = await resolveCertificateVerificationOutcome(rawValue, {
      configured: true,
      verifyToken: verifyPublicCertificate,
    })
    if (requestId !== requestIdRef.current) return
    setStatus(outcome.status)
    setRecord(outcome.record)
    setMessage(outcome.message)
  }, [])

  useEffect(() => {
    const resolved =
      paramToken ?? searchParams.get('token') ?? searchParams.get('uid') ?? ''
    if (resolved) {
      setTokenInput(resolved)
      void verify(resolved)
    }
  }, [paramToken, searchParams, verify])

  const statusHeading =
    status === 'valid'
      ? 'VALID CERTIFICATE'
      : status === 'revoked'
        ? 'REVOKED CERTIFICATE'
        : status === 'invalid'
          ? 'INVALID CERTIFICATE'
          : status === 'error'
            ? 'VERIFICATION UNAVAILABLE'
            : status === 'loading'
              ? 'VERIFYING CREDENTIAL…'
              : 'OFFICIAL CREDENTIAL CHECK'

  return (
    <main id="main-content" className="certificate-verify-page">
      <section className="certificate-verify-card" aria-labelledby="certificate-verify-title">
        <div className="certificate-verify-brand">
          <span className="certificate-verify-mark" aria-hidden="true">∞</span>
          <span>INNOVANTA</span>
        </div>
        <div className="certificate-verify-rule" />
        <span className="certificate-verify-eyebrow">PUBLIC CREDENTIAL VERIFICATION</span>
        <h1 id="certificate-verify-title">Certificate verification</h1>
        <p className="certificate-verify-intro">
          Confirm the authenticity and live status of an official INNOVANTA participation certificate.
        </p>

        <form
          className="certificate-verify-form"
          onSubmit={(event) => {
            event.preventDefault()
            void verify(tokenInput)
          }}
        >
          <label htmlFor="certificate-uid">Verification token or Certificate ID</label>
          <div className="certificate-verify-input-wrap">
            <input
              id="certificate-uid"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              placeholder="Paste token or INV-CERT-..."
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" disabled={status === 'loading'}>
              <Search size={16} /> {status === 'loading' ? 'Checking…' : 'Verify'}
            </button>
          </div>
        </form>

        <div className={`certificate-verify-result is-${status}`} role="status" aria-live="polite">
          {status === 'valid' ? (
            <BadgeCheck size={24} />
          ) : status === 'revoked' ? (
            <ShieldAlert size={24} />
          ) : status === 'invalid' || status === 'error' ? (
            <XCircle size={23} />
          ) : (
            <ShieldCheck size={23} />
          )}
          <div>
            <strong>{statusHeading}</strong>
            <p>{message}</p>
          </div>
        </div>

        {record && (
          <div className="certificate-verify-details">
            <div>
              <span>Verification status</span>
              <strong>{record.verification_status}</strong>
            </div>
            <div>
              <span>Participation status</span>
              <strong>{record.participation_status}</strong>
            </div>
            <div>
              <span>Participant name</span>
              <strong>{record.participant_name}</strong>
            </div>
            <div>
              <span>Event</span>
              <strong>{record.event_name}</strong>
            </div>
            <div>
              <span>Certificate ID</span>
              <strong className="certificate-verify-uid">{record.certificate_number}</strong>
            </div>
            <div>
              <span>Event date</span>
              <strong>{record.event_date}</strong>
            </div>
            <div>
              <span>Issue date</span>
              <strong>{formatCredentialDate(record.issued_at)}</strong>
            </div>
            {record.revoked_at && (
              <div>
                <span>Revoked date</span>
                <strong>{formatCredentialDate(record.revoked_at)}</strong>
              </div>
            )}
          </div>
        )}

        <p className="certificate-verify-note">
          Verification queries live INNOVANTA credential records. Private attendee contact details and payment references are never exposed.
        </p>
        <Link className="certificate-verify-back" to="/">
          <ArrowLeft size={15} /> Back to INNOVANTA
        </Link>
        <div className="certificate-verify-footer">MANIFEST · BUILD · IMPACT</div>
      </section>
    </main>
  )
}
