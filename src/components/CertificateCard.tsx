import { useState } from 'react'
import { Check, Copy, Download, ExternalLink, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buildCertificateVerificationUrl, type ParticipantCertificate } from '../lib/certificates'
import { QrCodeSvg } from './QrCodeSvg'
import './CertificateCard.css'

interface CertificateCardProps {
  certificate: ParticipantCertificate
  onDone?: () => void
}

export function CertificateCard({ certificate, onDone }: CertificateCardProps) {
  const [downloading, setDownloading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [actionError, setActionError] = useState('')

  const verificationUrl = buildCertificateVerificationUrl(certificate.verificationToken)
  const isAfterHours = /after\s*hours|unfiltered|night/i.test(certificate.eventName)
  const isRevoked = certificate.status === 'revoked'
  const issuedDateLabel = new Date(certificate.issuedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const handleDownloadPdf = async () => {
    if (downloading) return
    setDownloading(true)
    setActionError('')
    try {
      const { downloadCertificatePdf } = await import('../lib/certificatePdf')
      await downloadCertificatePdf(certificate)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'PDF download failed.')
    } finally {
      setDownloading(false)
    }
  }

  const handleCopyLink = async () => {
    setActionError('')
    try {
      await navigator.clipboard.writeText(verificationUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Verification link could not be copied.')
    }
  }

  return (
    <div className="certificate-shell-wrap">
      <article
        className={`certificate-a4-frame ${isAfterHours ? 'is-after-hours' : 'is-editorial'}`}
        aria-label={`${certificate.eventName} participation certificate for ${certificate.participantName}`}
      >
        <div className="certificate-turf-grain" aria-hidden="true" />
        {isAfterHours && <div className="certificate-chalk-stripe" aria-hidden="true" />}

        <div className="certificate-cream-sheet">
          <header className="certificate-top-bar">
            <div className="certificate-brand-lockup">
              <span>INNOVANTA</span>
              <small>MANIFEST · BUILD · IMPACT</small>
            </div>
            <span className={`certificate-status-chip ${isRevoked ? 'is-revoked' : ''}`}>
              {isRevoked ? (
                <ShieldAlert size={12} strokeWidth={2} aria-hidden="true" />
              ) : (
                <ShieldCheck size={12} strokeWidth={2} aria-hidden="true" />
              )}
              <span>{isRevoked ? 'REVOKED' : 'VERIFIED CREDENTIAL'}</span>
            </span>
          </header>

          <div className="certificate-landscape-grid">
            <div className="certificate-copy-col">
              <div>
                <span className="certificate-kicker">CERTIFICATE OF PARTICIPATION</span>
                <h3 className="certificate-event-headline">{certificate.eventName}</h3>
                {isAfterHours && (
                  <p className="certificate-event-subline">
                    Get Together • Real Conversations
                  </p>
                )}
              </div>

              <div className="certificate-recipient-block">
                <span className="certificate-presented-label">
                  This certificate is proudly presented to
                </span>
                <h4 className="certificate-recipient-name">{certificate.participantName}</h4>
                <p className="certificate-acknowledgement">
                  for active participation and checked-in attendance at {certificate.eventName}{' '}
                  ({certificate.eventDate}), contributing to the INNOVANTA builder ecosystem.
                </p>
              </div>

              <div className="certificate-meta-row">
                <div>
                  <span>Certificate ID</span>
                  <strong>{certificate.certificateNumber}</strong>
                </div>
                <div>
                  <span>Event Date</span>
                  <strong>{certificate.eventDate}</strong>
                </div>
                <div>
                  <span>Issued On</span>
                  <strong>{issuedDateLabel}</strong>
                </div>
              </div>

              <div className="certificate-signoff-row">
                <div className="certificate-signature-box">
                  <strong>Sakshi Rakhade</strong>
                  <small>Founder · INNOVANTA</small>
                </div>

                <div className="certificate-seal-stamp" aria-hidden="true">
                  <strong>
                    MANIFEST
                    <br />
                    BUILD
                    <br />
                    IMPACT
                  </strong>
                </div>
              </div>
            </div>

            <aside className="certificate-verify-panel" aria-label="Certificate QR verification">
              <div className="certificate-qr-box">
                <QrCodeSvg value={verificationUrl} size={132} />
              </div>
              <span className="certificate-scan-prompt">Scan to verify authenticity</span>
              <span className="certificate-verify-url-preview">
                /verify-certificate/{certificate.verificationToken.slice(0, 14)}…
              </span>
            </aside>
          </div>
        </div>
      </article>

      {actionError && (
        <p className="registration-error" role="alert">
          {actionError}
        </p>
      )}

      <div className="certificate-modal-actions">
        <button
          type="button"
          className="solid-button"
          onClick={() => void handleDownloadPdf()}
          disabled={downloading}
        >
          <Download size={14} strokeWidth={1.6} />
          {downloading ? 'Generating PDF…' : 'Download PDF'}
        </button>
        <button type="button" className="outline-button" onClick={() => void handleCopyLink()}>
          {copied ? <Check size={14} strokeWidth={1.6} /> : <Copy size={14} strokeWidth={1.6} />}
          {copied ? 'Copied Link' : 'Copy Verification Link'}
        </button>
        <Link
          className="outline-button"
          to={`/verify-certificate/${encodeURIComponent(certificate.verificationToken)}`}
        >
          <ExternalLink size={14} strokeWidth={1.6} /> Verify Page
        </Link>
        {onDone && (
          <button type="button" className="outline-button" onClick={onDone}>
            Close
          </button>
        )}
      </div>
    </div>
  )
}
