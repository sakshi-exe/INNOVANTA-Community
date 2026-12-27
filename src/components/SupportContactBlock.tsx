import { HelpCircle, Mail, Phone } from 'lucide-react'
import {
  INNOVANTA_SUPPORT_EMAIL,
  INNOVANTA_SUPPORT_MAILTO,
  INNOVANTA_SUPPORT_PHONE,
  INNOVANTA_SUPPORT_PHONE_HREF,
} from '../lib/support'

interface SupportContactBlockProps {
  variant?: 'inline' | 'section'
  heading?: string
  summary?: string
}

const SUPPORT_TOPICS = [
  {
    title: 'Registration & payment issues',
    detail: 'Need help completing an event form, confirming fee payment, or checking registration status.',
  },
  {
    title: 'UTR submission problems',
    detail: 'Trouble entering your 8–35 character UPI UTR or duplicate reference error.',
  },
  {
    title: 'Ticket & QR code issues',
    detail: 'Pass not appearing after approval, email recovery, or QR verification at the venue.',
  },
  {
    title: 'General event queries',
    detail: 'Schedule, venue access, team participation, or participation certificates.',
  },
] as const

export function SupportContactBlock({
  variant = 'inline',
  heading,
  summary,
}: SupportContactBlockProps) {
  if (variant === 'section') {
    return (
      <section className="support-section-card" aria-labelledby="innovanta-help-support-heading">
        <div className="support-section-head">
          <div>
            <span className="eyebrow">HELP &amp; SUPPORT</span>
            <h2 id="innovanta-help-support-heading">
              {heading ?? 'Need help with registration, payments, or tickets?'}
            </h2>
            <p>
              {summary ??
                'Reach out to the INNOVANTA support team directly via phone or email for prompt assistance.'}
            </p>
          </div>
          <div className="support-direct-actions">
            <a className="outline-button" href={INNOVANTA_SUPPORT_PHONE_HREF}>
              <Phone size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>{INNOVANTA_SUPPORT_PHONE}</span>
            </a>
            <a className="solid-button" href={INNOVANTA_SUPPORT_MAILTO}>
              <Mail size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>{INNOVANTA_SUPPORT_EMAIL}</span>
            </a>
          </div>
        </div>

        <div className="support-topics-grid">
          {SUPPORT_TOPICS.map((topic) => (
            <div key={topic.title} className="support-topic-item">
              <strong>{topic.title}</strong>
              <p>{topic.detail}</p>
            </div>
          ))}
        </div>
      </section>
    )
  }

  return (
    <div className="support-inline-box" role="note" aria-label="INNOVANTA support contact">
      <div className="support-inline-copy">
        <HelpCircle size={15} strokeWidth={1.7} aria-hidden="true" />
        <span>
          <strong>{heading ?? 'Need help?'}</strong>{' '}
          {summary ?? 'Contact INNOVANTA support for registration, UTR, or ticket issues:'}
        </span>
      </div>
      <div className="support-inline-links">
        <a href={INNOVANTA_SUPPORT_PHONE_HREF}>
          <Phone size={13} strokeWidth={1.7} aria-hidden="true" /> {INNOVANTA_SUPPORT_PHONE}
        </a>
        <a href={INNOVANTA_SUPPORT_MAILTO}>
          <Mail size={13} strokeWidth={1.7} aria-hidden="true" /> {INNOVANTA_SUPPORT_EMAIL}
        </a>
      </div>
    </div>
  )
}
