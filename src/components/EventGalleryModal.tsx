import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Camera, ChevronLeft, ChevronRight, Film, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import type { EventMediaItem } from '../data/events'

export interface GalleryTarget {
  eventId: string
  eventName: string
  eventDate: string
  initialIndex?: number
}

interface EventGalleryModalProps {
  target: GalleryTarget | null
  media: EventMediaItem[]
  isAdmin?: boolean
  onClose: () => void
  onAddMedia: (eventId: string, items: EventMediaItem[]) => void
  onRemoveMedia: (eventId: string, mediaId: string) => void
}

export function EventGalleryModal({
  target,
  media,
  isAdmin = false,
  onClose,
  onAddMedia,
  onRemoveMedia,
}: EventGalleryModalProps) {
  const [index, setIndex] = useState(0)
  const [adding, setAdding] = useState(false)
  const [photoTitle, setPhotoTitle] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')

  useEffect(() => {
    if (target) {
      setIndex(target.initialIndex ?? 0)
      setAdding(false)
    }
  }, [target])

  useEffect(() => {
    if (index >= media.length && media.length > 0) {
      setIndex(media.length - 1)
    }
  }, [media.length, index])

  if (!target) return null

  const current = media[index]

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    Promise.all(
      files.map(
        (file) =>
          new Promise<EventMediaItem>((resolve) => {
            const reader = new FileReader()
            reader.onload = () => {
              resolve({
                id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                type: 'photo',
                title: photoTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
                caption: photoCaption.trim() || `${target.eventName} · ${target.eventDate}`,
                url: typeof reader.result === 'string' ? reader.result : undefined,
              })
            }
            reader.readAsDataURL(file)
          }),
      ),
    ).then((newItems) => {
      onAddMedia(target.eventId, newItems)
      setIndex(media.length)
      setPhotoTitle('')
      setPhotoCaption('')
      setAdding(false)
    })
  }

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!photoUrl.trim()) return
    const item: EventMediaItem = {
      id: `photo-${Date.now()}`,
      type: 'photo',
      title: photoTitle.trim() || 'Event photo',
      caption: photoCaption.trim() || `${target.eventName} · ${target.eventDate}`,
      url: photoUrl.trim(),
    }
    onAddMedia(target.eventId, [item])
    setIndex(media.length)
    setPhotoUrl('')
    setPhotoTitle('')
    setPhotoCaption('')
    setAdding(false)
  }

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
          className="event-modal gallery-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`${target.eventName} photos`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="gallery-modal-head">
            <div>
              <span className="eyebrow">
                {target.eventDate} · {media.length} {media.length === 1 ? 'item' : 'items'}
              </span>
              <h3>{target.eventName}</h3>
            </div>
            <div className="gallery-head-actions">
              {isAdmin && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setAdding((v) => !v)}
                >
                  <ImagePlus size={15} strokeWidth={1.5} />
                  {adding ? 'Back to gallery' : 'Add pictures'}
                </button>
              )}
              <button
                className="modal-close inline"
                type="button"
                onClick={onClose}
                aria-label="Close gallery"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {isAdmin && adding ? (
            <div className="gallery-add-panel">
              <div className="gallery-upload-dropzone">
                <ImagePlus size={24} strokeWidth={1.5} />
                <strong>Upload pictures from your device</strong>
                <span>Select one or multiple JPG, PNG, or WebP images</span>
                <label className="solid-button upload-label">
                  Choose images
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileUpload}
                    hidden
                  />
                </label>
              </div>

              <form className="gallery-url-form" onSubmit={handleUrlSubmit}>
                <span className="eyebrow">Or add by image URL</span>
                <input
                  required
                  type="text"
                  placeholder="https://example.com/event-photo.jpg or /assets/..."
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                />
                <div className="admin-two-col">
                  <input
                    placeholder="Title (optional)"
                    value={photoTitle}
                    onChange={(e) => setPhotoTitle(e.target.value)}
                  />
                  <input
                    placeholder="Caption (optional)"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                  />
                </div>
                <button type="submit" className="solid-button">
                  Add picture <Plus size={15} strokeWidth={1.5} />
                </button>
              </form>
            </div>
          ) : media.length > 0 && current ? (
            <>
              <div className="gallery-stage">
                {current.url ? (
                  <img src={current.url} alt={current.title} className="gallery-stage-img" />
                ) : (
                  <div className="gallery-stage-empty">
                    {current.type === 'video' ? (
                      <Film size={28} strokeWidth={1.5} />
                    ) : (
                      <Camera size={28} strokeWidth={1.5} />
                    )}
                    <strong>{current.title}</strong>
                    <span>No image uploaded yet — click “Add pictures” to attach photos.</span>
                  </div>
                )}

                {media.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="gallery-nav prev"
                      onClick={() => setIndex((i) => (i - 1 + media.length) % media.length)}
                      aria-label="Previous picture"
                    >
                      <ChevronLeft size={18} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="gallery-nav next"
                      onClick={() => setIndex((i) => (i + 1) % media.length)}
                      aria-label="Next picture"
                    >
                      <ChevronRight size={18} strokeWidth={1.5} />
                    </button>
                  </>
                )}
              </div>

              <div className="gallery-caption-row">
                <div>
                  <strong>{current.title}</strong>
                  <p>{current.caption}</p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className="icon-button"
                    title="Remove picture"
                    aria-label="Remove picture"
                    onClick={() => onRemoveMedia(target.eventId, current.id)}
                  >
                    <Trash2 size={15} strokeWidth={1.5} />
                  </button>
                )}
              </div>

              <div className="gallery-thumbs">
                {media.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`gallery-thumb ${idx === index ? 'active' : ''}`}
                    onClick={() => setIndex(idx)}
                  >
                    {m.url ? (
                      <img src={m.url} alt={m.title} />
                    ) : m.type === 'video' ? (
                      <Film size={16} strokeWidth={1.5} />
                    ) : (
                      <Camera size={16} strokeWidth={1.5} />
                    )}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="gallery-stage-empty standalone">
              <Camera size={28} strokeWidth={1.5} />
              <strong>No pictures added yet</strong>
              <span>
                {isAdmin
                  ? `Click “Add pictures” above to upload photos for ${target.eventName}.`
                  : `Pictures for ${target.eventName} will be posted by the organizers soon.`}
              </span>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
