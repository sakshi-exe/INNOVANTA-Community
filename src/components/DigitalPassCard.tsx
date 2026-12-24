import { useState } from 'react'
import { CalendarDays, Check, Copy, MapPin, Printer } from 'lucide-react'
import type { Attendee } from '../data/attendees'
import { formatInrFromPaise } from '../lib/upiPayments'
import { QrCodeSvg } from './QrCodeSvg'

interface DigitalPassCardProps {
  attendee: Attendee
  onDone?: () => void
}

export function DigitalPassCard({ attendee, onDone }: DigitalPassCardProps) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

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
            <span className="pass-brand">INNOVANTA Pass</span>
            <h4>{attendee.eventName}</h4>
          </div>
          <span className={`pass-status ${attendee.status === 'CHECKED_IN' ? 'checked' : ''}`}>
            {attendee.status === 'CHECKED_IN'
              ? 'Checked in'
              : attendee.status === 'CANCELLED'
                ? 'Cancelled'
                : 'Confirmed'}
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
              <span className="pass-label">Ticket ID</span>
              <strong className="pass-ticket-code">{attendee.ticketCode}</strong>
            </div>
            {attendee.paymentStatus && attendee.paymentStatus !== 'not_required' && (
              <div>
                <span className="pass-label">Payment</span>
                <strong>
                  {attendee.paymentStatus === 'paid'
                    ? `Paid (${formatInrFromPaise(attendee.amountPaise)})`
                    : attendee.paymentStatus === 'failed'
                      ? 'Payment Rejected — Contact Organizer'
                      : `Verification Pending (${formatInrFromPaise(attendee.amountPaise)})`}
                </strong>
                {attendee.paymentId && <small>UTR: {attendee.paymentId}</small>}
              </div>
            )}
            <div className="pass-event-meta">
              <span>
                <CalendarDays size={13} strokeWidth={1.5} /> {attendee.eventDate}
              </span>
              <span>
                <MapPin size={13} strokeWidth={1.5} /> {attendee.eventVenue}
              </span>
            </div>
            {copyError && <p className="pass-copy-error" role="alert">{copyError}</p>}
          </div>

          <div className="pass-qr-box">
            <QrCodeSvg value={attendee.ticketCode} size={118} />
          </div>
        </div>
      </div>

      <div className="pass-actions">
        <button type="button" className="outline-button" onClick={copyTicket}>
          {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
          {copied ? 'Copied ID' : 'Copy Ticket ID'}
        </button>
        <button type="button" className="outline-button" onClick={() => window.print()}>
          <Printer size={14} strokeWidth={1.5} /> Print pass
        </button>
        {onDone && (
          <button type="button" className="solid-button" onClick={onDone}>
            Done
          </button>
        )}
      </div>
    </div>
  )
}
