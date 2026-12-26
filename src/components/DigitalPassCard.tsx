import { useState } from 'react'
import { CalendarDays, Check, Copy, Lock, MapPin, Printer, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { isAttendeeTicketActive, type Attendee } from '../data/attendees'
import { formatInrFromPaise } from '../lib/upiPayments'
import { QrCodeSvg } from './QrCodeSvg'

interface DigitalPassCardProps {
  attendee: Attendee
  onDone?: () => void
  onRefreshStatus?: () => void
  refreshing?: boolean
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
  const submittedRef = attendee.upiTransactionRef ?? attendee.paymentId

  const statusBadgeText = isCancelled
    ? 'Cancelled'
    : isRefunded
      ? 'Refunded · Revoked'
      : isFailed
        ? 'Payment Rejected'
        : isPending || !ticketActive
          ? 'Verification Pending'
          : attendee.status === 'CHECKED_IN'
            ? 'Checked in'
            : isPaid
              ? 'Payment Verified'
              : 'Ticket Active'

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
      <div className="digital-pass">
        <div className="pass-header">
          <div>
            <span className="pass-brand">
              {ticketActive ? 'INNOVANTA · Verified Entry Pass' : 'INNOVANTA · Registration Status'}
            </span>
            <h4>{attendee.eventName}</h4>
          </div>
          <span
            className={`pass-status ${
              ticketActive && (attendee.status === 'CHECKED_IN' || isPaid) ? 'checked' : ''
            } ${isFailed || isRefunded || isCancelled ? 'revoked' : ''}`}
          >
            {statusBadgeText}
          </span>
        </div>

        <div className="pass-body">
          <div className="pass-details">
            <div>
              <span className="pass-label">Attendee</span>
              <strong>{attendee.name}</strong>
              <small>{attendee.email}</small>
            </div>
            <div>
              <span className="pass-label">{ticketActive ? 'Ticket ID' : 'Registration Reference'}</span>
              <strong className="pass-ticket-code">{attendee.ticketCode}</strong>
            </div>
            {attendee.paymentStatus && attendee.paymentStatus !== 'not_required' && (
              <div>
                <span className="pass-label">Payment</span>
                <strong>
                  {isPaid
                    ? `Payment Verified (${formatInrFromPaise(attendee.amountPaise)})`
                    : isFailed
                      ? 'Payment Rejected — Contact INNOVANTA Organizers'
                      : isRefunded
                        ? 'Payment Refunded — Ticket Access Revoked'
                        : `Verification Pending (${formatInrFromPaise(attendee.amountPaise)})`}
                </strong>
                {submittedRef && <small>UTR: {submittedRef}</small>}
              </div>
            )}
            <div className="pass-event-meta">
              <span>
                <CalendarDays size={13} strokeWidth={1.5} /> {attendee.eventDate || 'Date TBA'}
              </span>
              <span>
                <MapPin size={13} strokeWidth={1.5} /> {attendee.eventVenue || 'Venue TBA'}
              </span>
              {ticketActive && attendee.paymentStatus === 'paid' && (
                <span>
                  <ShieldCheck size={13} strokeWidth={1.5} /> Active QR check-in ticket issued
                </span>
              )}
            </div>
            {!ticketActive && (
              <p className="pass-locked-note" role="status">
                {isPending
                  ? 'Your registration has been received and payment verification is pending. Your entry ticket will be issued after successful payment verification by the INNOVANTA team.'
                  : isFailed
                    ? 'Payment could not be verified. Contact the INNOVANTA team with your UTR reference for assistance.'
                    : isRefunded
                      ? 'This registration has been refunded and its check-in ticket has been revoked under the event refund policy.'
                      : 'This registration is inactive and cannot be used for check-in.'}
              </p>
            )}
            {copyError && <p className="pass-copy-error" role="alert">{copyError}</p>}
          </div>

          {ticketActive ? (
            <div className="pass-qr-box" aria-label="Active entry QR check-in code">
              <QrCodeSvg value={attendee.ticketCode} size={118} />
            </div>
          ) : (
            <div className="pass-qr-locked" aria-label="Entry QR code locked until verification">
              {isFailed || isRefunded || isCancelled ? (
                <ShieldAlert size={28} strokeWidth={1.6} />
              ) : (
                <Lock size={28} strokeWidth={1.6} />
              )}
              <span>{isFailed || isRefunded || isCancelled ? 'Ticket Inactive' : 'QR Locked'}</span>
              <small>{isFailed || isRefunded || isCancelled ? 'Entry disabled' : 'Awaiting admin approval'}</small>
            </div>
          )}
        </div>
      </div>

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
    </div>
  )
}
