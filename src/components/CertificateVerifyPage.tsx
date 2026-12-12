import { useEffect, useState } from 'react'
import { ArrowLeft, BadgeCheck, Search, ShieldCheck, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'
import './CertificateVerifyPage.css'

type VerifiedCertificate = {
  certificate_uid: string
  attendee_name: string
  event_name: string
  event_date: string
  verified_at: string | null
}

export function CertificateVerifyPage() {
  const [uid, setUid] = useState(() => new URLSearchParams(window.location.search).get('uid') ?? '')
  const [record, setRecord] = useState<VerifiedCertificate | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid' | 'error'>('idle')
  const [message, setMessage] = useState('Enter the certificate UID to verify its authenticity.')

  const verify = async (value: string) => {
    const normalized = value.trim()
    if (!normalized) {
      setStatus('invalid')
      setRecord(null)
      setMessage('Please enter a certificate UID.')
      return
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(normalized)) {
      setStatus('invalid')
      setRecord(null)
      setMessage('This UID format is not valid. Check the code printed on the certificate.')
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
      const { data, error } = await getSupabaseClient().rpc('verify_certificate', { p_uid: normalized })
      if (error) throw error
      const result = Array.isArray(data) ? data[0] : null
      if (!result) {
        setStatus('invalid')
        setMessage('No valid, checked-in certificate was found for this UID.')
        return
      }
      setRecord(result as VerifiedCertificate)
      setStatus('valid')
      setMessage('This certificate is authentic and verified by INNOVANTA.')
    } catch {
      setStatus('error')
      setMessage('We could not complete verification right now. Please try again later.')
    }
  }

  useEffect(() => {
    const queryUid = new URLSearchParams(window.location.search).get('uid')
    if (queryUid) void verify(queryUid)
  }, [])

  return (
    <main id="main-content" className="certificate-verify-page">
      <section className="certificate-verify-card" aria-labelledby="certificate-verify-title">
        <div className="certificate-verify-brand">
          <span className="certificate-verify-mark" aria-hidden="true">∞</span>
          <span>INNOVANTA</span>
        </div>
        <div className="certificate-verify-rule" />
        <span className="certificate-verify-eyebrow">OFFICIAL CREDENTIAL CHECK</span>
        <h1 id="certificate-verify-title">Certificate verification</h1>
        <p className="certificate-verify-intro">
          Confirm that an INNOVANTA certificate was issued to its named recipient.
        </p>

        <form className="certificate-verify-form" onSubmit={(event) => { event.preventDefault(); void verify(uid) }}>
          <label htmlFor="certificate-uid">Certificate UID</label>
          <div className="certificate-verify-input-wrap">
            <input
              id="certificate-uid"
              value={uid}
              onChange={(event) => setUid(event.target.value)}
              placeholder="Paste the UUID printed on your certificate"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" disabled={status === 'loading'}>
              <Search size={16} /> {status === 'loading' ? 'Checking…' : 'Verify'}
            </button>
          </div>
        </form>

        <div className={`certificate-verify-result is-${status}`} role="status" aria-live="polite">
          {status === 'valid' ? <BadgeCheck size={24} /> : status === 'invalid' || status === 'error' ? <XCircle size={23} /> : <ShieldCheck size={23} />}
          <div>
            <strong>{status === 'valid' ? 'Verified certificate' : status === 'invalid' ? 'Not verified' : status === 'error' ? 'Verification unavailable' : 'Secure verification'}</strong>
            <p>{message}</p>
          </div>
        </div>

        {record && (
          <div className="certificate-verify-details">
            <div><span>Issued to</span><strong>{record.attendee_name}</strong></div>
            <div><span>Event</span><strong>{record.event_name}</strong></div>
            <div><span>Event date</span><strong>{record.event_date}</strong></div>
            <div><span>Certificate UID</span><strong className="certificate-verify-uid">{record.certificate_uid}</strong></div>
            {record.verified_at && <div><span>Attendance verified</span><strong>{new Date(record.verified_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></div>}
          </div>
        )}

        <p className="certificate-verify-note">This page confirms attendance records held by INNOVANTA. It does not display personal contact details.</p>
        <Link className="certificate-verify-back" to="/"><ArrowLeft size={15} /> Back to INNOVANTA</Link>
        <div className="certificate-verify-footer">MANIFEST. BUILD. IMPACT.</div>
      </section>
    </main>
  )
}
