import { useState } from 'react'
import {
  CalendarDays,
  Check,
  Copy,
  Lock,
  MapPin,
  Printer,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { isAttendeeTicketActive, type Attendee } from '../data/attendees'
import { formatInrFromPaise } from '../lib/upiPayments'
import { QrCodeSvg } from './QrCodeSvg'
import { SupportContactBlock } from './SupportContactBlock'
import './DigitalPassCard.css'
import './SubpagesAndModals.css'

interface DigitalPassCardProps {
  attendee: Attendee
  onDone?: () => void
  onRefreshStatus?: () => void
  refreshing?: boolean
}

type PassTheme = 'after-hours' | 'editorial'

function resolvePassTheme(eventName: string): PassTheme {
  return /after\s*hours|unfiltered|night/i.test(eventName) ? 'after-hours' : 'editorial'
}

export function DigitalPassCard({
  attendee,
  onDone,
  onRefreshStatus,
  refreshing = false,
}: DigitalPassCardProps) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  const ticketActive = isAttendeeTicketActive(attendee)
  const isPaid = attendee.paymentStatus === 'paid'
  const isPending = attendee.paymentStatus === 'payment_pending'
  const isFailed = attendee.paymentStatus === 'failed'
  const isRefunded = attendee.paymentStatus === 'refunded'
  const isCancelled = attendee.status === 'CANCELLED'
  const isRevoked = isFailed || isRefunded || isCancelled
  const submittedRef = attendee.upiTransactionRef ?? attendee.paymentId
  const passTheme = resolvePassTheme(attendee.eventName)
  const isAfterHours = passTheme === 'after-hours'

  const statusBadgeText = isCancelled
    ? 'Cancelled'
    : isRefunded
      ? 'Refunded · Revoked'
      : isFailed
        ? 'Payment Rejected'
        : isPending || !ticketActive
          ? 'Payment Pending'
          : attendee.status === 'CHECKED_IN'
            ? 'Checked in'
            : isPaid
              ? 'Payment Verified'
              : 'Ticket Active'

  const statusToneClass = isRevoked
    ? 'is-revoked'
    : ticketActive
      ? 'is-verified'
      : 'is-pending'

  const scheduleText =
    attendee.eventTime && attendee.eventTime !== attendee.eventDate
      ? `${attendee.eventDate || 'TBA'} · ${attendee.eventTime}`
      : attendee.eventDate || 'TBA'

  const copyTicket = async () => {
    setCopyError('')
    try {
      await navigator.clipboard.writeText(attendee.ticketCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (caught) {
      setCopyError(caught instanceof Error ? caught.message : 'Ticket ID could not be copied.')
    }
  }

  return (
    <div className="digital-pass-wrap">
      <article
        className={`digital-pass digital-pass-collectible is-${passTheme}`}
        aria-label={`${attendee.eventName} digital entry pass`}
      >
        <div className="digital-pass-turf-overlay" aria-hidden="true" />
        {isAfterHours && <div className="digital-pass-chalk-line" aria-hidden="true" />}

        <div className="pass-ticket-card">
          {/* Header Strip */}
          <header className="pass-ticket-top">
            <div className="pass-presents-brand">
              <span className="pass-presents-rule" aria-hidden="true" />
              <span>INNOVANTA PRESENTS</span>
              <span className="pass-presents-rule" aria-hidden="true" />
            </div>

            <span className={`pass-collectible-status ${statusToneClass}`}>
              {ticketActive ? (
                <ShieldCheck size={12} strokeWidth={2} aria-hidden="true" />
              ) : isRevoked ? (
                <ShieldAlert size={12} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Lock size={12} strokeWidth={2} aria-hidden="true" />
              )}
              <span>{statusBadgeText}</span>
            </span>
          </header>

          {/* Editorial Title Stage + Mustard Stamp */}
          <div className="pass-hero-stage">
            <div className="pass-hero-copy">
              <div className="pass-title-row">
                {isAfterHours && (
                  <svg
                    className="pass-bolt-doodle"
                    width="24"
                    height="28"
                    viewBox="0 0 24 28"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M14.5 2L4 15.2H11.5L9.5 26L20 12.6H12.5L14.5 2Z"
                      fill="#82C9E6"
                      stroke="#221A15"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                <h4 className="pass-hero-title">{attendee.eventName}</h4>
              </div>

              <div className="pass-tagline-pills">
                {isAfterHours ? (
                  <>
                    <span className="pass-speech-pill">Get Together</span>
                    <span className="pass-speech-pill">Real Conversations</span>
                    <svg
                      className="pass-sparkle-svg"
                      width="20"
                      height="16"
                      viewBox="0 0 20 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 12L6.5 3M10 11V1.5M14.5 13L18.5 5.5"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </>
                ) : (
                  <span className="pass-speech-pill">
                    {ticketActive ? 'Official Entry Pass' : 'Registration Pass'}
                  </span>
                )}
              </div>
            </div>

            <div className="pass-mustard-stamp" aria-hidden="true">
              <strong>
                MANIFEST
                <br />
                BUILD
                <br />
                IMPACT
              </strong>
              <svg
                className="pass-mustard-swoosh"
                width="42"
                height="8"
                viewBox="0 0 42 8"
                fill="none"
              >
                <path
                  d="M2 5.5C13 2 28 1.5 40 3.5"
                  stroke="#1E1711"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Attendee, Payment & Event Metadata */}
          <div className="pass-info-grid">
            <div className="pass-info-cell">
              <span className="pass-collectible-label">Attendee</span>
              <strong className="pass-collectible-value">{attendee.name}</strong>
              <small className="pass-collectible-sub">{attendee.email}</small>
            </div>

            {attendee.paymentStatus && attendee.paymentStatus !== 'not_required' ? (
              <div className="pass-info-cell">
                <span className="pass-collectible-label">Payment</span>
                <strong className="pass-collectible-value">
                  {isPaid
                    ? `Verified (${formatInrFromPaise(attendee.amountPaise)})`
                    : isFailed
                      ? 'Rejected'
                      : isRefunded
                        ? 'Refunded'
                        : `Pending (${formatInrFromPaise(attendee.amountPaise)})`}
                </strong>
                {submittedRef && (
                  <small className="pass-collectible-sub">UTR: {submittedRef}</small>
                )}
              </div>
            ) : (
              <div className="pass-info-cell">
                <span className="pass-collectible-label">Entry Tier</span>
                <strong className="pass-collectible-value">Complimentary Pass</strong>
              </div>
            )}

            <div className="pass-info-cell is-full">
              <span className="pass-collectible-label">
                {ticketActive ? 'Unique Ticket ID' : 'Registration Reference'}
              </span>
              <code className="pass-collectible-ticket-id">{attendee.ticketCode}</code>
            </div>

            <div className="pass-info-cell is-full">
              <div className="pass-event-schedule-row">
                <span>
                  <CalendarDays size={13} strokeWidth={1.7} aria-hidden="true" />
                  {scheduleText}
                </span>
                <span>
                  <MapPin size={13} strokeWidth={1.7} aria-hidden="true" />
                  {attendee.eventVenue || 'TBA'}
                </span>
              </div>
            </div>
          </div>

          {!ticketActive && (
            <p
              className={`pass-collectible-notice ${isRevoked ? 'is-revoked' : ''}`}
              role="status"
            >
              {isPending
                ? 'Your registration has been received and payment verification is pending. Your entry ticket will be issued after successful payment verification by the INNOVANTA team.'
                : isFailed
                  ? 'Payment could not be verified. Contact the INNOVANTA team with your UTR reference for assistance.'
                  : isRefunded
                    ? 'This registration has been refunded and its check-in ticket has been revoked under the event refund policy.'
                    : 'This registration is inactive and cannot be used for check-in.'}
            </p>
          )}

          {copyError && (
            <p className="pass-copy-error" role="alert" style={{ margin: '0 20px 14px' }}>
              {copyError}
            </p>
          )}

          {/* Perforated Notched Tear Seam */}
          <div className="pass-perforation" aria-hidden="true">
            <div className="pass-perforation-line" />
          </div>

          {/* Dedicated Light-Cream QR Entry Stub */}
          <div className="pass-qr-stub">
            <div className="pass-qr-stub-copy">
              <span className="pass-scan-label">
                <ScanLine size={14} strokeWidth={2} aria-hidden="true" />
                {ticketActive ? 'SCAN FOR ENTRY' : 'ENTRY VERIFICATION'}
              </span>
              <p className="pass-scan-caption">
                {ticketActive
                  ? 'Present this QR code at the venue entrance desk. Single-use admit pass.'
                  : 'QR check-in unlocks automatically once the INNOVANTA team verifies payment.'}
              </p>
              {ticketActive && (
                <span className="pass-verified-chip">
                  <ShieldCheck size={12} strokeWidth={2} aria-hidden="true" />
                  {attendee.status === 'CHECKED_IN'
                    ? 'Checked in at venue'
                    : isPaid
                      ? 'Active QR check-in ticket issued'
                      : 'Active entry ticket issued'}
                </span>
              )}
            </div>

            {ticketActive ? (
              <div className="pass-qr-frame" aria-label="Active entry QR check-in code">
                <QrCodeSvg value={attendee.ticketCode} size={130} />
              </div>
            ) : (
              <div
                className={`pass-qr-stub-locked ${isRevoked ? 'is-revoked' : ''}`}
                aria-label="Entry QR code locked until verification"
              >
                {isRevoked ? (
                  <ShieldAlert size={28} strokeWidth={1.7} />
                ) : (
                  <Lock size={28} strokeWidth={1.7} />
                )}
                <span>{isRevoked ? 'Ticket Inactive' : 'QR Locked'}</span>
                <small>{isRevoked ? 'Entry disabled' : 'Awaiting admin approval'}</small>
              </div>
            )}
          </div>
        </div>
      </article>

      <div className="pass-actions">
        <button type="button" className="outline-button" onClick={copyTicket}>
          {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
          {copied ? 'Copied ID' : ticketActive ? 'Copy Ticket ID' : 'Copy Reference ID'}
        </button>
        {ticketActive && (
          <button type="button" className="outline-button" onClick={() => window.print()}>
            <Printer size={14} strokeWidth={1.5} /> Print pass
          </button>
        )}
        {!ticketActive && isPending && onRefreshStatus && (
          <button
            type="button"
            className="outline-button"
            onClick={onRefreshStatus}
            disabled={refreshing}
          >
            <RefreshCw size={14} strokeWidth={1.5} /> {refreshing ? 'Checking…' : 'Refresh status'}
          </button>
        )}
        {onDone && (
          <button type="button" className="solid-button" onClick={onDone}>
            Done
          </button>
        )}
      </div>

      <div className="pass-support-strip">
        <SupportContactBlock
          variant="inline"
          heading="Ticket or QR help?"
          summary="Reach INNOVANTA support for pass, UTR, or check-in assistance:"
        />
      </div>
    </div>
  )
}
