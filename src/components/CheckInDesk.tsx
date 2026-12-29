import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Award,
  CheckCircle2,
  Download,
  QrCode,
  Search,
  Ticket,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import {
  canCheckInAttendee,
  getAttendeeCheckInStatusBadge,
  isAttendeeTicketActive,
  type Attendee,
  type AttendeeEvent,
} from '../data/attendees'
import { formatInrFromPaise } from '../lib/upiPayments'
import { DigitalPassCard } from './DigitalPassCard'
import './SubpagesAndModals.css'

interface CheckInDeskProps {
  open: boolean
  events: AttendeeEvent[]
  attendees: Attendee[]
  loadError?: string
  onClose: () => void
  onCheckInByCode: (code: string) => Promise<Attendee>
  onToggleCheckIn: (id: string, checkedIn: boolean) => Promise<Attendee>
  onReviewPayment: (id: string, approve: boolean) => Promise<Attendee>
  onAddAttendee: (payload: {
    eventId: string
    name: string
    email: string
  }) => Promise<Attendee>
}

export function CheckInDesk({
  open,
  events,
  attendees,
  loadError = '',
  onClose,
  onCheckInByCode,
  onToggleCheckIn,
  onAddAttendee,
  onReviewPayment,
}: CheckInDeskProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [ticketInput, setTicketInput] = useState('')
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [inspectPass, setInspectPass] = useState<Attendee | null>(null)
  const [certAttendee, setCertAttendee] = useState<Attendee | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const scanActiveRef = useRef(false)

  useEffect(() => {
    if (!open || !cameraOpen) {
      scanActiveRef.current = false
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
      return
    }

    let frameId = 0
    let detector: { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } | null = null
    let scanning = false

    const stopCamera = () => {
      scanActiveRef.current = false
      if (frameId) cancelAnimationFrame(frameId)
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
    }

    const startCamera = async () => {
      const DetectorWindow = window as Window & {
        BarcodeDetector?: new (options?: { formats: string[] }) => {
          detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>>
        }
      }
      if (!DetectorWindow.BarcodeDetector) {
        setCameraError('Camera QR scanning is not supported in this browser. Use Chrome or Edge, or enter the ticket ID manually.')
        setCameraOpen(false)
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access requires a secure connection (HTTPS) and browser permission.')
        setCameraOpen(false)
        return
      }

      try {
        detector = new DetectorWindow.BarcodeDetector({ formats: ['qr_code'] })
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        })
        if (!scanActiveRef.current) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        cameraStreamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        const scanFrame = async () => {
          if (!scanActiveRef.current || !videoRef.current || !detector || scanning) {
            if (scanActiveRef.current) frameId = requestAnimationFrame(scanFrame)
            return
          }
          if (videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            scanning = true
            try {
              const codes = await detector.detect(videoRef.current)
              const rawValue = codes[0]?.rawValue?.trim()
              if (rawValue) {
                setTicketInput(rawValue)
                setCameraOpen(false)
                setCameraError('')
                stopCamera()
                setBusyAction('scan')
                setScanFeedback(null)
                try {
                  const attendee = await onCheckInByCode(rawValue)
                  setScanFeedback({ ok: true, text: `${attendee.name} checked in for ${attendee.eventName}.` })
                  setTicketInput('')
                } catch (caught) {
                  setScanFeedback({
                    ok: false,
                    text: caught instanceof Error ? caught.message : 'The scanned ticket could not be checked in.',
                  })
                } finally {
                  setBusyAction('')
                }
                return
              }
            } catch {
              // Keep scanning; transient camera frames can fail detection.
            } finally {
              scanning = false
            }
          }
          if (scanActiveRef.current) frameId = requestAnimationFrame(scanFrame)
        }
        scanActiveRef.current = true
        frameId = requestAnimationFrame(scanFrame)
      } catch (caught) {
        setCameraError(caught instanceof Error ? caught.message : 'Unable to open the camera. Check browser permissions.')
        setCameraOpen(false)
        stopCamera()
      }
    }

    scanActiveRef.current = true
    void startCamera()
    return stopCamera
  }, [open, cameraOpen])

  const downloadCertificate = (att: Attendee) => {
    const safeName = att.name.replace(/[<>&"]/g, '')
    const safeEvent = att.eventName.replace(/[<>&"]/g, '')
    const safeDate = att.eventDate.replace(/[<>&"]/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#1d1816"/>
  <rect x="36" y="36" width="1128" height="728" fill="none" stroke="#d9a34e" stroke-width="2"/>
  <rect x="52" y="52" width="1096" height="696" fill="none" stroke="#544638" stroke-width="1"/>
  <text x="100" y="130" fill="#d9a34e" font-family="monospace" font-size="18" letter-spacing="4">INNOVANTA · ATTENDANCE PROOF</text>
  <text x="100" y="230" fill="#f3eadc" font-family="Georgia, serif" font-size="52">Certificate of Participation</text>
  <text x="100" y="310" fill="#bba895" font-family="sans-serif" font-size="22">This verifies that</text>
  <text x="100" y="390" fill="#ffffff" font-family="sans-serif" font-size="54" font-weight="700">${safeName}</text>
  <text x="100" y="460" fill="#bba895" font-family="sans-serif" font-size="22">attended and checked into</text>
  <text x="100" y="520" fill="#d9a34e" font-family="sans-serif" font-size="34" font-weight="600">${safeEvent}</text>
  <text x="100" y="620" fill="#bba895" font-family="monospace" font-size="18">DATE: ${safeDate}   ·   TICKET: ${att.ticketCode}</text>
  <text x="100" y="675" fill="#bba895" font-family="monospace" font-size="16">MANIFEST · BUILD · IMPACT</text>
</svg>`
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `innovanta-certificate-${att.ticketCode}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }
  const [addName, setAddName] = useState('')
  const [addEmail, setAddEmail] = useState('')
  const [addEventId, setAddEventId] = useState(events[0]?.id ?? '')
  const resolvedAddEventId = events.some((event) => event.id === addEventId)
    ? addEventId
    : events[0]?.id ?? ''

  const scoped = useMemo(() => {
    return selectedEventId === 'all'
      ? attendees
      : attendees.filter((a) => a.eventId === selectedEventId)
  }, [attendees, selectedEventId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return scoped
    return scoped.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.ticketCode.toLowerCase().includes(q),
    )
  }, [scoped, search])

  const activeTotal = scoped.filter((a) => a.status !== 'CANCELLED').length
  const checkedInCount = scoped.filter((a) => a.status === 'CHECKED_IN').length
  const pct = activeTotal > 0 ? Math.round((checkedInCount / activeTotal) * 100) : 0

  const handleScanSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const code = ticketInput.trim()
    if (!code) return

    setBusyAction('scan')
    setScanFeedback(null)
    try {
      const attendee = await onCheckInByCode(code)
      setScanFeedback({ ok: true, text: `${attendee.name} checked in for ${attendee.eventName}.` })
      setTicketInput('')
    } catch (caught) {
      setScanFeedback({
        ok: false,
        text: caught instanceof Error ? caught.message : 'The ticket could not be checked in.',
      })
    } finally {
      setBusyAction('')
    }
  }

  const exportCsv = () => {
    const headers = ['Ticket Code', 'Event', 'Name', 'Email', 'Interest', 'Status', 'Registered At', 'Checked In At']
    const rows = scoped.map((a) => [
      a.ticketCode,
      a.eventName,
      a.name,
      a.email,
      a.interest ?? '',
      a.status,
      a.registeredAt,
      a.checkedInAt ?? '',
    ])
    const escapeCell = (value: string) => {
      const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value
      return `"${safeValue.replace(/"/g, '""')}"`
    }
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `innovanta-attendees-${selectedEventId}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleQuickAdd = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!addName.trim() || !addEmail.trim() || !resolvedAddEventId) return

    setBusyAction('add')
    setScanFeedback(null)
    try {
      const created = await onAddAttendee({
        eventId: resolvedAddEventId,
        name: addName.trim(),
        email: addEmail.trim(),
      })
      setAddName('')
      setAddEmail('')
      setShowAdd(false)
      setInspectPass(created)
    } catch (caught) {
      setScanFeedback({
        ok: false,
        text: caught instanceof Error ? caught.message : 'The attendee could not be added.',
      })
    } finally {
      setBusyAction('')
    }
  }

  const toggleAttendee = async (attendee: Attendee) => {
    if (attendee.status === 'CHECKED_IN') {
      setScanFeedback({
        ok: false,
        text: 'This ticket has already been checked in and cannot be reversed.',
      })
      return
    }
    if (!canCheckInAttendee(attendee)) {
      const reason =
        attendee.status === 'CANCELLED'
          ? 'A cancelled registration cannot be checked in.'
          : attendee.paymentStatus === 'failed'
            ? 'Payment was rejected. Entry ticket is locked.'
            : attendee.paymentStatus === 'refunded'
              ? 'Payment has been refunded. Ticket access has been revoked.'
              : 'Payment is not verified or the entry ticket is still locked.'
      setScanFeedback({ ok: false, text: reason })
      return
    }
    setBusyAction(attendee.id)
    setScanFeedback(null)
    try {
      await onToggleCheckIn(attendee.id, true)
    } catch (caught) {
      setScanFeedback({
        ok: false,
        text: caught instanceof Error ? caught.message : 'The attendee status could not be updated.',
      })
    } finally {
      setBusyAction('')
    }
  }

  if (!open) return null

  return (
    <AnimatePresence>
      <motion.div
        className="modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      >
        <motion.div
          className="event-modal checkin-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Door Check-in Desk"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="checkin-head">
            <div>
              <span className="eyebrow">Admin door check-in desk</span>
              <h3>Attendee pass &amp; check-in</h3>
            </div>
            <div className="checkin-head-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() => setShowAdd((value) => !value)}
                disabled={Boolean(busyAction) || events.length === 0}
              >
                <UserPlus size={14} strokeWidth={1.5} /> {showAdd ? 'Close form' : 'Add attendee'}
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={exportCsv}
                disabled={attendees.length === 0}
              >
                <Download size={14} strokeWidth={1.5} /> Export CSV
              </button>
              <button
                type="button"
                className="modal-close inline"
                onClick={onClose}
                aria-label="Close check-in desk"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {certAttendee ? (
            <div className="checkin-pass-inspect">
              <div className="digital-pass" style={{ marginBottom: 16 }}>
                <div className="pass-top">
                  <span>INNOVANTA · ATTENDANCE PROOF</span>
                  <span className="pass-status checked">VERIFIED ATTENDEE</span>
                </div>
                <div className="pass-details">
                  <span className="pass-label">Awarded to</span>
                  <strong>{certAttendee.name}</strong>
                  <small>{certAttendee.email}</small>
                  <span className="pass-label" style={{ marginTop: 8 }}>Event</span>
                  <strong>{certAttendee.eventName}</strong>
                  <small>{certAttendee.eventDate} · Ticket {certAttendee.ticketCode}</small>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button type="button" className="outline-button" onClick={() => setCertAttendee(null)}>
                  Back to roster
                </button>
                <button type="button" className="solid-button" onClick={() => downloadCertificate(certAttendee)}>
                  <Download size={14} strokeWidth={1.5} /> Download certificate (.svg)
                </button>
              </div>
            </div>
          ) : inspectPass ? (
            <div className="checkin-pass-inspect">
              <DigitalPassCard attendee={inspectPass} onDone={() => setInspectPass(null)} />
            </div>
          ) : (
            <>
              {/* Live Attendance Counter */}
              <div className="checkin-stats-bar">
                <div className="checkin-stat-card">
                  <span>Checked in</span>
                  <strong>
                    {checkedInCount} / {activeTotal}
                  </strong>
                  <div className="checkin-progress-track">
                    <div className="checkin-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="checkin-stat-card">
                  <span>Attendance rate</span>
                  <strong>{pct}%</strong>
                  <small>{activeTotal - checkedInCount} pending arrival</small>
                </div>

                <div className="checkin-stat-card">
                  <span>Event filter</span>
                  <select
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    aria-label="Filter attendees by event"
                  >
                    <option value="all">All events ({attendees.length})</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {loadError && <p className="checkin-error" role="alert">{loadError}</p>}

              {showAdd && (
                <form className="checkin-add-row" onSubmit={handleQuickAdd}>
                  <input
                    required
                    maxLength={120}
                    placeholder="Attendee name"
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                  />
                  <input
                    required
                    maxLength={254}
                    type="email"
                    placeholder="Email address"
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                  />
                  <select
                    aria-label="Select event for new pass"
                    value={resolvedAddEventId}
                    onChange={(e) => setAddEventId(e.target.value)}
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="solid-button" disabled={busyAction === 'add' || !resolvedAddEventId}>
                    {busyAction === 'add' ? 'Saving…' : 'Issue pass'}
                  </button>
                </form>
              )}

              {/* Quick Ticket ID Check-in + Search */}
              <div className="checkin-controls-grid">
                <form className="checkin-scan-form" onSubmit={handleScanSubmit}>
                  <QrCode size={16} strokeWidth={1.5} />
                  <input
                    aria-label="Enter Ticket ID or scan QR"
                    placeholder="Scan QR or enter ticket ID"
                    value={ticketInput}
                    onChange={(e) => setTicketInput(e.target.value)}
                  />
                  <button type="submit" className="solid-button" disabled={busyAction === 'scan'}>
                    <UserCheck size={14} strokeWidth={1.5} /> {busyAction === 'scan' ? 'Checking…' : 'Check in'}
                  </button>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => { setCameraError(''); setCameraOpen((value) => !value) }}
                    disabled={Boolean(busyAction)}
                  >
                    <QrCode size={14} strokeWidth={1.5} /> {cameraOpen ? 'Close camera' : 'Scan with camera'}
                  </button>
                </form>
                {cameraOpen && (
                  <div className="checkin-camera-panel">
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      aria-label="Live QR code scanner camera"
                      style={{ width: '100%', maxWidth: 420, aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 12, background: '#111' }}
                    />
                    <p className="checkin-camera-hint">Point the rear camera at the attendee’s INNOVANTA ticket QR code.</p>
                  </div>
                )}
                {cameraError && <p className="checkin-error" role="alert">{cameraError}</p>}

                <div className="checkin-search-box">
                  <Search size={15} strokeWidth={1.5} />
                  <input
                    aria-label="Search attendees by name, email, or ticket ID"
                    placeholder="Search name, email, or ticket ID"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              {scanFeedback && (
                <div className={`checkin-feedback ${scanFeedback.ok ? 'ok' : 'err'}`} role={scanFeedback.ok ? 'status' : 'alert'}>
                  <CheckCircle2 size={15} strokeWidth={1.5} />
                  <span>{scanFeedback.text}</span>
                </div>
              )}

              {/* Attendee List */}
              <div className="checkin-list">
                {filtered.length === 0 ? (
                  <div className="checkin-empty">
                    {loadError ? 'Attendee records could not be loaded.' : 'No attendees match this filter.'}
                  </div>
                ) : (
                  filtered.map((att) => {
                    const submittedUtr = att.upiTransactionRef ?? att.paymentId
                    const checkInEligible = canCheckInAttendee(att)
                    const statusBadge = getAttendeeCheckInStatusBadge(att)
                    return (
                    <div key={att.id} className="checkin-row">
                      <div className="checkin-row-main">
                        <div className="checkin-row-title">
                          <strong>{att.name}</strong>
                          <span className="ticket-pill">{att.ticketCode}</span>
                          {att.paymentStatus === 'payment_pending' && (
                            <span className="status soon">
                              {submittedUtr
                                ? `Payment pending (${formatInrFromPaise(att.amountPaise)})`
                                : `Awaiting UTR (${formatInrFromPaise(att.amountPaise)})`}
                            </span>
                          )}
                          {att.paymentStatus === 'paid' && (
                            <span className="status open">Paid ({formatInrFromPaise(att.amountPaise)})</span>
                          )}
                          {att.paymentStatus === 'not_required' && (att.amountPaise ?? 0) <= 0 && (
                            <span className="status open">Free</span>
                          )}
                          {att.paymentStatus === 'failed' && (
                            <span className="status closed">Payment rejected</span>
                          )}
                          {att.paymentStatus === 'refunded' && (
                            <span className="status closed">Refunded · Revoked</span>
                          )}
                          {checkInEligible && (
                            <span className="status open">Ticket Active</span>
                          )}
                        </div>
                        <small>
                          {att.email} · {att.eventName}{submittedUtr ? ` · UTR ${submittedUtr}` : ''}
                        </small>
                      </div>

                      <div className="checkin-row-actions">
                        {att.paymentStatus === 'payment_pending' && submittedUtr && (
                          <>
                            <button type="button" className="solid-button" disabled={Boolean(busyAction)} onClick={() => {
                              setBusyAction(att.id)
                              void onReviewPayment(att.id, true).then(() => setScanFeedback({ ok: true, text: `Payment verified for ${att.name}. Pass is now valid.` })).catch((error: unknown) => setScanFeedback({ ok: false, text: error instanceof Error ? error.message : 'Payment review failed.' })).finally(() => setBusyAction(''))
                            }}>Verify payment</button>
                            <button type="button" className="outline-button" disabled={Boolean(busyAction)} onClick={() => {
                              setBusyAction(att.id)
                              void onReviewPayment(att.id, false).then(() => setScanFeedback({ ok: true, text: `Payment rejected for ${att.name}.` })).catch((error: unknown) => setScanFeedback({ ok: false, text: error instanceof Error ? error.message : 'Payment review failed.' })).finally(() => setBusyAction(''))
                            }}>Reject</button>
                          </>
                        )}
                        {att.status === 'CHECKED_IN' && (
                          <button
                            type="button"
                            className="outline-button"
                            onClick={() => setCertAttendee(att)}
                          >
                            <Award size={14} strokeWidth={1.5} /> Certificate
                          </button>
                        )}
                        {isAttendeeTicketActive(att) && <button
                          type="button"
                          className="outline-button"
                          onClick={() => setInspectPass(att)}
                        >
                          <Ticket size={14} strokeWidth={1.5} /> Pass
                        </button>}
                        {checkInEligible ? (
                          <button
                            type="button"
                            className="solid-button"
                            onClick={() => void toggleAttendee(att)}
                            disabled={busyAction === att.id}
                          >
                            {busyAction === att.id ? 'Checking in…' : 'Check in'}
                          </button>
                        ) : (
                          <span className={`status ${statusBadge.tone}`}>{statusBadge.label}</span>
                        )}
                      </div>
                    </div>
                  )})
                )}
              </div>
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
