import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, CalendarDays, ImagePlus, Save, X } from 'lucide-react'
import type { ContentStatus, EventRegistrationStatus, Tables } from '../../lib/database.types'
import {
  formatDisplayDateFromIso,
  isTbaValue,
  isValidIsoCalendarDate,
  validateAndBuildEventUpdatePayload,
  type EventEditDraft,
} from '../../lib/eventEditing'
import { uploadEventImage } from '../../lib/imageUpload'

interface AdminEventEditModalProps {
  initialDraft: EventEditDraft
  previousRow?: Tables<'events'> | null
  supabaseReady: boolean
  isAuthorizedAdmin: boolean
  onClose: () => void
  onSave: (draft: EventEditDraft, previousRow?: Tables<'events'> | null) => Promise<void>
}

export function AdminEventEditModal({
  initialDraft,
  previousRow,
  supabaseReady,
  isAuthorizedAdmin,
  onClose,
  onSave,
}: AdminEventEditModalProps) {
  const [draft, setDraft] = useState<EventEditDraft>(initialDraft)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(initialDraft),
    [draft, initialDraft],
  )

  useEffect(() => {
    if (!isDirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  const requestClose = () => {
    if (saving) return
    if (isDirty && !window.confirm('You have unsaved changes to this event. Discard them?')) {
      return
    }
    onClose()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!saving && (!isDirty || window.confirm('You have unsaved changes to this event. Discard them?'))) {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDirty, onClose, saving])

  const handleToggleDateTba = (checked: boolean) => {
    setError('')
    setDraft((prev) => {
      if (checked) {
        return {
          ...prev,
          dateIsTba: true,
          dateLabel: 'To Be Announced',
        }
      }
      const nextCal = isValidIsoCalendarDate(prev.calendarDate) ? prev.calendarDate : ''
      const nextLabel =
        prev.dateLabel && !isTbaValue(prev.dateLabel)
          ? prev.dateLabel
          : nextCal
            ? formatDisplayDateFromIso(nextCal)
            : ''
      return {
        ...prev,
        dateIsTba: false,
        calendarDate: nextCal,
        dateLabel: nextLabel,
      }
    })
  }

  const handleCalendarDateChange = (nextDate: string) => {
    setError('')
    setDraft((prev) => {
      const prevAutoLabel = prev.calendarDate ? formatDisplayDateFromIso(prev.calendarDate) : ''
      const shouldAutoFillLabel =
        !prev.dateLabel.trim() ||
        isTbaValue(prev.dateLabel) ||
        prev.dateLabel.trim() === prevAutoLabel
      return {
        ...prev,
        dateIsTba: false,
        calendarDate: nextDate,
        dateLabel:
          shouldAutoFillLabel && isValidIsoCalendarDate(nextDate)
            ? formatDisplayDateFromIso(nextDate)
            : prev.dateLabel,
      }
    })
  }

  const handleToggleTimeTba = (checked: boolean) => {
    setError('')
    setDraft((prev) => ({
      ...prev,
      timeIsTba: checked,
      startTime: checked ? '' : isTbaValue(prev.startTime) ? '' : prev.startTime,
      endTime: checked ? '' : prev.endTime,
    }))
  }

  const handleToggleVenueTba = (checked: boolean) => {
    setError('')
    setDraft((prev) => ({
      ...prev,
      venueIsTba: checked,
      venue: checked ? '' : isTbaValue(prev.venue) ? '' : prev.venue,
      location: checked ? '' : prev.location,
    }))
  }

  const handlePosterUpload = async (file: File) => {
    setUploading(true)
    setError('')
    try {
      const url = await uploadEventImage(file)
      setDraft((prev) => ({ ...prev, posterImage: url }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Cover image upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || uploading) return
    setError('')

    if (!isAuthorizedAdmin) {
      setError('Only authorized administrators can edit events.')
      return
    }

    try {
      validateAndBuildEventUpdatePayload(draft, {
        previousPosterTag: previousRow?.poster_tag,
        previousDateLabel: previousRow?.date_label,
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Please fix the highlighted event details.')
      return
    }

    setSaving(true)
    try {
      await onSave(draft, previousRow)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to save event changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="admin-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div
        className="admin-dialog"
        style={{ width: 'min(100%, 780px)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-event-dialog-title"
      >
        <button
          type="button"
          className="admin-dialog-close"
          aria-label="Close edit event dialog"
          onClick={requestClose}
        >
          <X size={16} />
        </button>

        <div className="admin-dialog-heading">
          <span className="eyebrow">
            <CalendarDays size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />
            EDIT EVENT · ID PRESERVED
          </span>
          <h2 id="edit-event-dialog-title">Edit {initialDraft.name}</h2>
        </div>

        <p className="studio-muted" style={{ margin: '0 0 18px', fontSize: 13 }}>
          Updates modify this existing event record directly. Existing registrations, ticket codes, payment records, and issued QR passes remain untouched.
        </p>

        {error && (
          <div className="admin-error-banner" role="alert">
            <AlertTriangle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            {error}
          </div>
        )}

        <form className="admin-editor-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="admin-editor-fields">
            <label className="admin-editor-field">
              Event title *
              <input
                required
                maxLength={180}
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. AFTER HOURS"
              />
            </label>

            <label className="admin-editor-field">
              Category *
              <input
                required
                maxLength={80}
                value={draft.category}
                onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                placeholder="e.g. Community"
              />
            </label>

            <label className="admin-editor-field admin-editor-wide">
              Short description (optional teaser)
              <input
                maxLength={320}
                value={draft.shortDescription}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, shortDescription: e.target.value }))
                }
                placeholder="Concise 1-line summary shown on cards"
              />
            </label>

            <label className="admin-editor-field admin-editor-wide">
              Full description *
              <textarea
                required
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="What attendees will experience..."
              />
            </label>

            <div className="admin-editor-field admin-editor-wide">
              <label className="admin-checkbox-field" style={{ minHeight: 28 }}>
                <input
                  type="checkbox"
                  checked={draft.dateIsTba}
                  onChange={(e) => handleToggleDateTba(e.target.checked)}
                />
                <span>Event date is To Be Announced (TBA)</span>
              </label>
            </div>

            <label className="admin-editor-field">
              Calendar date {draft.dateIsTba ? '(optional placeholder)' : '*'}
              <input
                type="date"
                required={!draft.dateIsTba}
                disabled={draft.dateIsTba}
                value={draft.calendarDate}
                onChange={(e) => handleCalendarDateChange(e.target.value)}
              />
            </label>

            <label className="admin-editor-field">
              Public display date {draft.dateIsTba ? '(shows TBA)' : '*'}
              <input
                required={!draft.dateIsTba}
                disabled={draft.dateIsTba}
                maxLength={80}
                value={draft.dateIsTba ? 'To Be Announced' : draft.dateLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, dateLabel: e.target.value }))}
                placeholder="e.g. 17 January 2027"
              />
            </label>

            <div className="admin-editor-field admin-editor-wide">
              <label className="admin-checkbox-field" style={{ minHeight: 28 }}>
                <input
                  type="checkbox"
                  checked={draft.timeIsTba}
                  onChange={(e) => handleToggleTimeTba(e.target.checked)}
                />
                <span>Start &amp; end time are To Be Announced (TBA)</span>
              </label>
            </div>

            <label className="admin-editor-field">
              Start time {draft.timeIsTba ? '(TBA)' : '*'}
              <input
                required={!draft.timeIsTba}
                disabled={draft.timeIsTba}
                maxLength={80}
                value={draft.timeIsTba ? 'TBA' : draft.startTime}
                onChange={(e) => setDraft((prev) => ({ ...prev, startTime: e.target.value }))}
                placeholder="e.g. 6:00 PM IST"
              />
            </label>

            <label className="admin-editor-field">
              End time (optional)
              <input
                disabled={draft.timeIsTba}
                maxLength={80}
                value={draft.timeIsTba ? '' : draft.endTime}
                onChange={(e) => setDraft((prev) => ({ ...prev, endTime: e.target.value }))}
                placeholder="e.g. 9:30 PM IST"
              />
            </label>

            <div className="admin-editor-field admin-editor-wide">
              <label className="admin-checkbox-field" style={{ minHeight: 28 }}>
                <input
                  type="checkbox"
                  checked={draft.venueIsTba}
                  onChange={(e) => handleToggleVenueTba(e.target.checked)}
                />
                <span>Venue &amp; location are To Be Announced (TBA)</span>
              </label>
            </div>

            <label className="admin-editor-field">
              Venue {draft.venueIsTba ? '(TBA)' : '*'}
              <input
                required={!draft.venueIsTba}
                disabled={draft.venueIsTba}
                maxLength={180}
                value={draft.venueIsTba ? 'TBA' : draft.venue}
                onChange={(e) => setDraft((prev) => ({ ...prev, venue: e.target.value }))}
                placeholder="e.g. Turf Lounge"
              />
            </label>

            <label className="admin-editor-field">
              Location / city (optional)
              <input
                disabled={draft.venueIsTba}
                maxLength={200}
                value={draft.venueIsTba ? '' : draft.location}
                onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="e.g. Trimurti Nagar, Nagpur"
              />
            </label>

            <label className="admin-editor-field">
              Format
              <select
                value={draft.format}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    format: e.target.value as EventEditDraft['format'],
                  }))
                }
              >
                <option value="In-Person">In-Person</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Online">Online</option>
              </select>
            </label>

            <label className="admin-editor-field">
              Event visibility
              <select
                value={draft.contentStatus}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    contentStatus: e.target.value as ContentStatus,
                  }))
                }
              >
                <option value="published">Published (Public)</option>
                <option value="draft">Draft (Hidden)</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <label className="admin-editor-field">
              Registration status
              <select
                value={draft.registrationStatus}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    registrationStatus: e.target.value as EventRegistrationStatus,
                  }))
                }
              >
                <option value="open">Open</option>
                <option value="coming_soon">Coming Soon</option>
                <option value="closed">Closed</option>
                <option value="completed">Completed (Past Event)</option>
              </select>
            </label>

            <label className="admin-editor-field">
              Poster label / tag
              <input
                maxLength={80}
                value={draft.posterTag}
                onChange={(e) => setDraft((prev) => ({ ...prev, posterTag: e.target.value }))}
                placeholder="e.g. 17 January 2027"
              />
            </label>

            <label className="admin-editor-field">
              Registration opens (optional)
              <input
                maxLength={80}
                value={draft.registrationOpensAt}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, registrationOpensAt: e.target.value }))
                }
                placeholder="e.g. 1 January 2027"
              />
            </label>

            <label className="admin-editor-field">
              Registration closes / deadline (optional)
              <input
                maxLength={120}
                value={draft.registrationDeadline}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, registrationDeadline: e.target.value }))
                }
                placeholder="e.g. 15 January 2027, 11:59 PM"
              />
            </label>

            <label className="admin-editor-field">
              Ticket price (₹)
              <input
                type="number"
                min="0"
                max="100000"
                step="1"
                value={draft.entryFeeInr}
                onChange={(e) => setDraft((prev) => ({ ...prev, entryFeeInr: e.target.value }))}
              />
            </label>

            <label className="admin-editor-field">
              Capacity (blank = unlimited)
              <input
                type="number"
                min="1"
                max="100000"
                step="1"
                value={draft.capacity}
                onChange={(e) => setDraft((prev) => ({ ...prev, capacity: e.target.value }))}
                placeholder="Unlimited"
              />
            </label>

            <div className="admin-editor-field admin-editor-wide">
              <span>Cover image / poster URL</span>
              <div className="admin-image-input-row">
                <input
                  type="url"
                  value={draft.posterImage}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, posterImage: e.target.value }))
                  }
                  placeholder="https://... (or upload image)"
                />
                {supabaseReady && (
                  <label className="outline-button admin-image-upload-btn">
                    <ImagePlus size={14} /> {uploading ? 'Uploading…' : 'Upload cover'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void handlePosterUpload(file)
                      }}
                    />
                  </label>
                )}
                {draft.posterImage && (
                  <button
                    type="button"
                    className="outline-button admin-image-clear-btn"
                    onClick={() => setDraft((prev) => ({ ...prev, posterImage: '' }))}
                  >
                    Clear
                  </button>
                )}
              </div>
              {draft.posterImage && (
                <div className="admin-editor-img-preview" style={{ marginTop: 8 }}>
                  <img src={draft.posterImage} alt={`${draft.name || 'Event'} cover preview`} />
                </div>
              )}
            </div>
          </div>

          <div className="admin-dialog-actions">
            <button type="button" className="outline-button" onClick={requestClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              className="solid-button"
              disabled={saving || uploading || !isDirty}
            >
              <Save size={14} /> {saving ? 'Saving changes…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
