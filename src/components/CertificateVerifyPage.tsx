import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, BadgeCheck, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { verifyPublicCertificate } from '../lib/certificates'
import type { PublicCertificateVerification } from '../lib/database.types'
import { isSupabaseConfigured } from '../lib/supabase'
import './CertificateVerifyPage.css'

type VerifyUiState = 'idle' | 'loading' | 'valid' | 'revoked' | 'invalid' | 'error'

export function CertificateVerifyPage() {
  const { token: paramToken } = useParams<{ token?: string }>()
  const [searchParams] = useSearchParams()
  const initialInput =
    paramToken ?? searchParams.get('token') ?? searchParams.get('uid') ?? ''
  const [tokenInput, setTokenInput] = useState(initialInput)
  const [record, setRecord] = useState<PublicCertificateVerification | null>(null)
  const [status, setStatus] = useState<VerifyUiState>('idle')
  const [message, setMessage] = useState(
    'Enter the certificate verification token or certificate ID printed on the credential.',
  )

  const verify = useCallback(async (rawValue: string) => {
    const normalized = rawValue.trim()
    if (!normalized) {
      setStatus('invalid')
      setRecord(null)
      setMessage('Enter a certificate token or certificate ID to verify.')
      return
    }
    if (!/^[A-Za-z0-9-]{8,96}$/.test(normalized)) {
      setStatus('invalid')
      setRecord(null)
      setMessage('This certificate token or ID format is invalid.')
      return
    }
    if (!isSupabaseConfigured()) {
      setStatus('error')
      setRecord(null)
      setMessage('Verification is temporarily unavailable. Please try again later.')
      return
    }

    setStatus('loading')
    setRecord(null)
    try {
      const result = await verifyPublicCertificate(normalized)
      if (!result || result.verification_status === 'INVALID') {
        setStatus('invalid')
        setRecord(null)
        setMessage('INVALID — No active, checked-in participation certificate was found for this token.')
        return
      }
      setRecord(result)
      if (result.verification_status === 'REVOKED') {
        setStatus('revoked')
        setMessage('REVOKED — This certificate has been revoked by INNOVANTA and is no longer valid.')
        return
      }
      setStatus('valid')
      setMessage('VALID — This certificate is authentic and issued by INNOVANTA after verified attendance.')
    } catch {
      setStatus('error')
      setMessage('We could not complete verification right now. Please try again later.')
    }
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
              <strong>
                {new Date(record.issued_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </strong>
            </div>
            {record.revoked_at && (
              <div>
                <span>Revoked date</span>
                <strong>
                  {new Date(record.revoked_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </strong>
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
