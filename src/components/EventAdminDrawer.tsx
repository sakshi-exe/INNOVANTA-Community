import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  CalendarDays,
  Camera,
  Clipboard,
  LockKeyhole,
  Plus,
  RefreshCw,
  UserCheck,
  X,
} from 'lucide-react'
import type { Tables } from '../lib/database.types'
import {
  fetchAdminEvents,
  saveAdminRecord,
  uploadAdminEventPoster,
} from '../lib/adminData'
import type { GalleryTarget } from './EventGalleryModal'
import './SubpagesAndModals.css'

type AdminEvent = Tables<'events'>
type EventTab = 'upcoming' | 'past'

interface EventAdminDrawerProps {
  open: boolean
  isAdmin: boolean
  userId: string | null
  events: AdminEvent[]
  loadError?: string
  onClose: () => void
  onEventsLoaded: (events: AdminEvent[]) => void
  onDataChanged: () => Promise<void>
  onOpenGallery: (target: GalleryTarget) => void
  onOpenCheckIn: () => void
}

interface NewEventForm {
  name: string
  category: string
  description: string
  calendarDate: string
  dateLabel: string
  time: string
  format: AdminEvent['format']
  venue: string
  registrationStatus: AdminEvent['registration_status']
  registrationDeadline: string
  entryFee: string
  registrationUrl: string
  registrationPlatform: string
  posterTag: string
  contentStatus: AdminEvent['content_status']
}

const initialForm: NewEventForm = {
  name: '',
  category: 'Community',
  description: '',
  calendarDate: new Date().toISOString().slice(0, 10),
  dateLabel: '',
  time: '',
  format: 'In-Person',
  venue: '',
  registrationStatus: 'coming_soon',
  registrationDeadline: '',
  entryFee: '0',
  registrationUrl: '',
  registrationPlatform: '',
  posterTag: '',
  contentStatus: 'draft',
}

function eventFormData(event: AdminEvent, changes: Partial<AdminEvent> = {}) {
  const updated = { ...event, ...changes }
  const form = new FormData()
  form.set('name', updated.name)
  form.set('category', updated.category)
  form.set('description', updated.description)
  form.set('calendar_date', updated.calendar_date)
  form.set('date_label', updated.date_label)
  form.set('start_time', updated.start_time)
  form.set('format', updated.format)
  form.set('venue', updated.venue)
  form.set('content_status', updated.content_status)
  form.set('registration_status', updated.registration_status)
  form.set('registration_deadline', updated.registration_deadline ?? '')
  form.set('entry_fee_paise', String(((updated as AdminEvent & { entry_fee_paise?: number }).entry_fee_paise ?? 0) / 100))
  form.set('registration_url', updated.registration_url ?? '')
  form.set('registration_platform', updated.registration_platform ?? '')
  form.set('poster_tag', updated.poster_tag ?? '')
  form.set('poster_image', updated.poster_image ?? '')
  form.set('media', JSON.stringify(updated.media))
  form.set('highlights', updated.highlights.join('\n'))
  form.set('speakers', updated.speakers.join('\n'))
  form.set('collaborators', updated.collaborators.join('\n'))
  form.set('communities', updated.communities.join('\n'))
  form.set('outcomes', updated.outcomes.join('\n'))
  return form
}

function newEventFormData(values: NewEventForm) {
  const form = new FormData()
  form.set('name', values.name)
  form.set('category', values.category)
  form.set('description', values.description)
  form.set('calendar_date', values.calendarDate)
  form.set('date_label', values.dateLabel)
  form.set('start_time', values.time)
  form.set('format', values.format)
  form.set('venue', values.venue)
  form.set('content_status', values.contentStatus)
  form.set('registration_status', values.registrationStatus)
  form.set('registration_deadline', values.registrationDeadline)
  form.set('entry_fee_paise', values.entryFee)
  form.set('registration_url', values.registrationUrl)
  form.set('registration_platform', values.registrationPlatform)
  form.set('poster_tag', values.posterTag)
  form.set('poster_image', '')
  form.set('media', '[]')
  form.set('highlights', '')
  form.set('speakers', '')
  form.set('collaborators', '')
  form.set('communities', '')
  form.set('outcomes', '')
  return form
}

function nextRegistrationStatus(status: AdminEvent['registration_status']): AdminEvent['registration_status'] {
  if (status === 'open') return 'coming_soon'
  if (status === 'coming_soon') return 'closed'
  if (status === 'closed') return 'open'
  return 'completed'
}

export function EventAdminDrawer({
  open,
  isAdmin,
  userId,
  events,
  loadError = '',
  onClose,
  onEventsLoaded,
  onDataChanged,
  onOpenGallery,
  onOpenCheckIn,
}: EventAdminDrawerProps) {
  const [tab, setTab] = useState<EventTab>('upcoming')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<NewEventForm>(initialForm)
  const [posterFile, setPosterFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [working, setWorking] = useState(false)
  const reload = async () => {
    try {
      const currentEvents = await fetchAdminEvents()
      onEventsLoaded(currentEvents)
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Events could not be loaded.')
    }
  }

  const upcoming = events.filter((event) => event.registration_status !== 'completed')
  const past = events.filter((event) => event.registration_status === 'completed')
  const shownEvents = tab === 'upcoming' ? upcoming : past

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!isAdmin || !userId) {
      setError('Sign in with an administrator account to manage events.')
      return
    }
    setWorking(true)
    setError('')
    setNotice('')
    try {
      const eventId = await saveAdminRecord('events', null, newEventFormData(form), userId)
      if (!eventId) throw new Error('The saved event did not return an ID.')
      if (posterFile) {
        try {
          await uploadAdminEventPoster(eventId, posterFile)
        } catch (caught) {
          setNotice(`Event saved, but its poster could not be uploaded: ${caught instanceof Error ? caught.message : 'Upload failed.'}`)
        }
      }
      setShowForm(false)
      setForm(initialForm)
      setPosterFile(null)
      await Promise.all([reload(), onDataChanged()])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event could not be saved.')
    } finally {
      setWorking(false)
    }
  }

  const updateEvent = async (event: AdminEvent, changes: Partial<AdminEvent>) => {
    if (!isAdmin || !userId) {
      setError('Sign in with an administrator account to manage events.')
      return
    }
    setWorking(true)
    setError('')
    setNotice('')
    try {
      await saveAdminRecord('events', event.id, eventFormData(event, changes), userId)
      await Promise.all([reload(), onDataChanged()])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event could not be updated.')
    } finally {
      setWorking(false)
    }
  }

  const uploadPoster = async (event: AdminEvent, file: File) => {
    if (!isAdmin) return
    setWorking(true)
    setError('')
    setNotice('')
    try {
      await uploadAdminEventPoster(event.id, file)
      await Promise.all([reload(), onDataChanged()])
      setNotice(`Poster updated for ${event.name}.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The event poster could not be uploaded.')
    } finally {
      setWorking(false)
    }
  }

  const archiveEvent = async (event: AdminEvent) => {
    const confirmed = window.confirm(
      `Archive "${event.name}"? It will be hidden from public listings while its registration and gallery records are preserved.`,
    )
    if (!confirmed) return
    await updateEvent(event, { content_status: 'archived' })
  }

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(events, null, 2))
      setNotice('Current Supabase event records copied as JSON.')
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Event JSON could not be copied.')
    }
  }

  if (!open) return null

  return (
    <AnimatePresence>
      <motion.div
        className="modal-backdrop admin-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.aside
          className="admin-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Event management"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 240 }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="admin-drawer-head">
            <div>
              <span className="eyebrow">Admin control panel</span>
              <h3>Event Manager</h3>
            </div>
            <div className="admin-drawer-head-actions">
              <button
                type="button"
                className="outline-button"
                onClick={onClose}
                aria-label="Close event manager"
              >
                <LockKeyhole size={14} strokeWidth={1.5} /> Lock
              </button>
              <button className="modal-close inline" type="button" onClick={onClose} aria-label="Close manager">
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <p className="admin-hint">
            Changes are saved to the existing Supabase events database and protected by the administrator role and RLS.
          </p>
          {(error || loadError || notice) && (
            <p className={error || loadError ? 'admin-request-error' : 'admin-request-notice'} role={error || loadError ? 'alert' : 'status'}>
              {error || loadError || notice}
            </p>
          )}

          <div className="admin-actions-bar">
            <button type="button" className="solid-button" onClick={() => setShowForm((value) => !value)} disabled={working}>
              <Plus size={14} strokeWidth={1.5} /> {showForm ? 'Close form' : 'New event'}
            </button>
            <button type="button" className="outline-button" onClick={onOpenCheckIn} disabled={working}>
              <UserCheck size={14} strokeWidth={1.5} /> Check-in desk
            </button>
            <button type="button" className="outline-button" onClick={() => void reload()} disabled={working}>
              <RefreshCw size={14} strokeWidth={1.5} /> Reset
            </button>
            <button type="button" className="outline-button" onClick={() => void copyJson()} disabled={events.length === 0}>
              <Clipboard size={14} strokeWidth={1.5} /> Copy JSON
            </button>
          </div>

          <div className="admin-event-tabs" role="tablist" aria-label="Event status">
            <button type="button" className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>
              Upcoming ({upcoming.length})
            </button>
            <button type="button" className={tab === 'past' ? 'active' : ''} onClick={() => setTab('past')}>
              Past ({past.length})
            </button>
          </div>

          <div className="admin-existing-list">
            {shownEvents.length === 0 ? (
              <p className="admin-hint">No {tab} events are available in Supabase.</p>
            ) : shownEvents.map((event) => (
              <article className="admin-item admin-event-item" key={event.id}>
                <div className="admin-item-summary">
                  {event.poster_image && <img src={event.poster_image} alt="" />}
                  <div>
                    <strong>{event.name}</strong>
                    <small>
                      {event.date_label} · {event.venue} ·{' '}
                      {(event.entry_fee_paise ?? 0) > 0
                        ? `₹${((event.entry_fee_paise ?? 0) / 100).toFixed((event.entry_fee_paise ?? 0) % 100 === 0 ? 0 : 2)} UPI`
                        : 'Free'}
                    </small>
                  </div>
                </div>
                <div className="admin-item-controls">
                  <button
                    type="button"
                    className={`status ${event.registration_status === 'open' ? 'open' : event.registration_status === 'closed' ? 'closed' : 'soon'}`}
                    onClick={() => void updateEvent(event, { registration_status: nextRegistrationStatus(event.registration_status) })}
                    disabled={working}
                    title="Cycle registration status"
                  >
                    {event.registration_status.replace('_', ' ')}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => onOpenGallery({
                      eventId: event.id,
                      eventName: event.name,
                      eventDate: event.date_label,
                    })}
                    aria-label={`Open ${event.name} gallery`}
                  >
                    <Camera size={15} strokeWidth={1.5} />
                  </button>
                  <label className="icon-button admin-upload-button" aria-label={`Upload poster for ${event.name}`}>
                    <CalendarDays size={15} strokeWidth={1.5} />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      disabled={working}
                      onChange={(change) => {
                        const file = change.target.files?.[0]
                        if (file) void uploadPoster(event, file)
                        change.target.value = ''
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => void archiveEvent(event)}
                    disabled={working}
                    aria-label={`Archive ${event.name}`}
                    title="Archive and preserve records"
                  >
                    <Archive size={15} strokeWidth={1.5} />
                  </button>
                </div>
              </article>
            ))}
          </div>

          {showForm && (
            <form className="admin-add-form" onSubmit={(event) => void handleCreate(event)}>
              <h4><Plus size={14} /> Create an event</h4>
              <input
                required
                maxLength={160}
                placeholder="Event name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
              <div className="admin-two-col">
                <input
                  required
                  placeholder="Category"
                  value={form.category}
                  onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                />
                <input
                  required
                  type="date"
                  value={form.calendarDate}
                  onChange={(event) => setForm((current) => ({ ...current, calendarDate: event.target.value }))}
                />
              </div>
              <input
                required
                placeholder="Date shown to visitors"
                value={form.dateLabel}
                onChange={(event) => setForm((current) => ({ ...current, dateLabel: event.target.value }))}
              />
              <div className="admin-two-col">
                <input
                  placeholder="Time"
                  value={form.time}
                  onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))}
                />
                <select
                  value={form.format}
                  onChange={(event) => setForm((current) => ({ ...current, format: event.target.value as AdminEvent['format'] }))}
                >
                  <option value="In-Person">In-person</option>
                  <option value="Online">Online</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>
              <input
                placeholder="Venue"
                value={form.venue}
                onChange={(event) => setForm((current) => ({ ...current, venue: event.target.value }))}
              />
              <textarea
                required
                rows={3}
                placeholder="Event description"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />
              <div className="admin-two-col">
                <select
                  value={form.registrationStatus}
                  onChange={(event) => setForm((current) => ({ ...current, registrationStatus: event.target.value as AdminEvent['registration_status'] }))}
                >
                  <option value="coming_soon">Coming soon</option>
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                  <option value="completed">Completed</option>
                </select>
                <select
                  value={form.contentStatus}
                  onChange={(event) => setForm((current) => ({ ...current, contentStatus: event.target.value as AdminEvent['content_status'] }))}
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="admin-two-col">
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Entry fee in ₹ (0 = free)"
                  value={form.entryFee}
                  onChange={(event) => setForm((current) => ({ ...current, entryFee: event.target.value }))}
                />
                <input
                  placeholder="Registration deadline"
                  value={form.registrationDeadline}
                  onChange={(event) => setForm((current) => ({ ...current, registrationDeadline: event.target.value }))}
                />
                <input
                  placeholder="Poster label"
                  value={form.posterTag}
                  onChange={(event) => setForm((current) => ({ ...current, posterTag: event.target.value }))}
                />
              </div>
              <input
                type="url"
                placeholder="Official registration URL (optional)"
                value={form.registrationUrl}
                onChange={(event) => setForm((current) => ({ ...current, registrationUrl: event.target.value }))}
              />
              <div className="admin-two-col">
                <input
                  placeholder="Registration platform"
                  value={form.registrationPlatform}
                  onChange={(event) => setForm((current) => ({ ...current, registrationPlatform: event.target.value }))}
                />
                <label className="admin-file-input">
                  <span>{posterFile?.name ?? 'Choose event poster'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => setPosterFile(event.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <button type="submit" className="solid-button" disabled={working}>
                {working ? 'Saving…' : 'Save event to Supabase'}
              </button>
            </form>
          )}
        </motion.aside>
      </motion.div>
    </AnimatePresence>
  )
}
