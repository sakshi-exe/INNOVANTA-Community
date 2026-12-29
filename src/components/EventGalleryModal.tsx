import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Film,
  ImageOff,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { EventMediaItem } from '../data/events'
import './SubpagesAndModals.css'
import { getDriveFallbackImageUrl, getDriveSizedImageUrl } from '../lib/driveGallery'
import {
  isValidImageUrl,
  probeImageLoad,
  uploadEventImage,
  validateImageFile,
} from '../lib/imageUpload'

export interface GalleryTarget {
  eventId: string
  eventName: string
  eventDate: string
  initialIndex?: number
}

interface StagedFile {
  id: string
  file: File
  previewUrl: string
  title: string
}

interface EventGalleryModalProps {
  target: GalleryTarget | null
  media: EventMediaItem[]
  isAdmin?: boolean
  onClose: () => void
  onAddMedia: (eventId: string, items: EventMediaItem[]) => Promise<void> | void
  onRemoveMedia: (eventId: string, mediaId: string) => Promise<void> | void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([])
  const [batchCaption, setBatchCaption] = useState('')
  const [photoTitle, setPhotoTitle] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [urlPreviewStatus, setUrlPreviewStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle')
  const [dragOver, setDragOver] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadStatusText, setUploadStatusText] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [stageLoadedKey, setStageLoadedKey] = useState('')
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({})
  const [fallbackUrls, setFallbackUrls] = useState<Record<string, string>>({})

  const stagedRef = useRef<StagedFile[]>([])
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    stagedRef.current = stagedFiles
  }, [stagedFiles])

  useEffect(() => {
    return () => {
      stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  const clearStagedFiles = () => {
    setStagedFiles((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl))
      return []
    })
  }

  useEffect(() => {
    if (target) {
      setIndex(target.initialIndex ?? 0)
      setAdding(false)
      setErrorMsg('')
      setUploadStatusText('')
      setSubmitting(false)
      setPhotoTitle('')
      setPhotoCaption('')
      setPhotoUrl('')
      setBatchCaption('')
      setUrlPreviewStatus('idle')
      clearStagedFiles()
    }
  }, [target])

  useEffect(() => {
    if (index >= media.length && media.length > 0) {
      setIndex(media.length - 1)
    }
  }, [media.length, index])

  const current = media[index]
  const currentKey = current ? `${current.id}:${current.url ?? ''}` : ''
  const stageImgLoaded = Boolean(currentKey) && stageLoadedKey === currentKey

  useEffect(() => {
    const activeThumb = thumbRefs.current[index]
    if (activeThumb) {
      activeThumb.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
    }
  }, [index])

  useEffect(() => {
    const trimmed = photoUrl.trim()
    if (!trimmed || !isValidImageUrl(trimmed)) {
      setUrlPreviewStatus('idle')
      return
    }
    let cancelled = false
    setUrlPreviewStatus('loading')
    probeImageLoad(trimmed, 7000)
      .then(() => {
        if (!cancelled) setUrlPreviewStatus('loaded')
      })
      .catch(() => {
        if (!cancelled) setUrlPreviewStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [photoUrl])

  useEffect(() => {
    if (!target) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA'
      if (e.key === 'Escape') {
        if (submitting) return
        if (adding) {
          setAdding(false)
          setErrorMsg('')
        } else {
          onClose()
        }
        return
      }
      if (typing || adding || media.length <= 1) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setIndex((i) => (i - 1 + media.length) % media.length)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setIndex((i) => (i + 1) % media.length)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [target, adding, media.length, onClose, submitting])

  if (!target) return null

  const stageFiles = (files: File[]) => {
    if (files.length === 0) return
    setErrorMsg('')
    const errors: string[] = []
    const valid: StagedFile[] = []

    for (const file of files) {
      const validationError = validateImageFile(file)
      if (validationError) {
        errors.push(validationError)
      } else {
        valid.push({
          id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          title: file.name.replace(/\.[^.]+$/, ''),
        })
      }
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' '))
    }
    if (valid.length > 0) {
      setStagedFiles((prev) => [...prev, ...valid])
    }
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    stageFiles(files)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    if (submitting) return
    stageFiles(Array.from(e.dataTransfer.files ?? []))
  }

  const removeStagedFile = (id: string) => {
    setStagedFiles((prev) => {
      const targetItem = prev.find((item) => item.id === id)
      if (targetItem) URL.revokeObjectURL(targetItem.previewUrl)
      return prev.filter((item) => item.id !== id)
    })
  }

  const updateStagedTitle = (id: string, title: string) => {
    setStagedFiles((prev) => prev.map((item) => (item.id === id ? { ...item, title } : item)))
  }

  const handleCommitStagedUpload = async () => {
    if (stagedFiles.length === 0 || submitting) return
    setSubmitting(true)
    setErrorMsg('')
    const nextStartIndex = media.length

    try {
      const uploadedItems: EventMediaItem[] = []
      for (let i = 0; i < stagedFiles.length; i += 1) {
        const entry = stagedFiles[i]
        setUploadStatusText(`Uploading ${i + 1} of ${stagedFiles.length}…`)
        const uploadedUrl = await uploadEventImage(entry.file, {
          eventId: target.eventId,
          folder: 'gallery',
          driveFolder: target.eventName,
        })
        uploadedItems.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'photo',
          title: entry.title.trim() || entry.file.name.replace(/\.[^.]+$/, '') || 'Event photo',
          caption: batchCaption.trim() || `${target.eventName} · ${target.eventDate}`,
          url: uploadedUrl,
        })
      }

      setUploadStatusText('Saving to gallery…')
      await onAddMedia(target.eventId, uploadedItems)
      clearStagedFiles()
      setBatchCaption('')
      setIndex(nextStartIndex)
      setAdding(false)
    } catch (caught) {
      setErrorMsg(
        caught instanceof Error
          ? caught.message
          : 'Could not upload the selected images. Please try again.',
      )
    } finally {
      setSubmitting(false)
      setUploadStatusText('')
    }
  }

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedUrl = photoUrl.trim()
    if (!trimmedUrl || submitting) return

    if (!isValidImageUrl(trimmedUrl)) {
      setErrorMsg('Enter a valid http(s):// or /assets/... image URL.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    setUploadStatusText('Checking image URL…')

    try {
      await probeImageLoad(trimmedUrl)
      const item: EventMediaItem = {
        id: `photo-${Date.now()}`,
        type: 'photo',
        title: photoTitle.trim() || 'Event photo',
        caption: photoCaption.trim() || `${target.eventName} · ${target.eventDate}`,
        url: trimmedUrl,
      }
      await onAddMedia(target.eventId, [item])
      setIndex(media.length)
      setPhotoUrl('')
      setPhotoTitle('')
      setPhotoCaption('')
      setUrlPreviewStatus('idle')
      setAdding(false)
    } catch (caught) {
      setErrorMsg(
        caught instanceof Error
          ? caught.message
          : 'Could not add that image URL. Please verify it and try again.',
      )
    } finally {
      setSubmitting(false)
      setUploadStatusText('')
    }
  }

  const handleDeleteCurrent = async () => {
    if (!current || removingId || submitting) return
    setRemovingId(current.id)
    setErrorMsg('')
    try {
      await onRemoveMedia(target.eventId, current.id)
    } catch (caught) {
      setErrorMsg(
        caught instanceof Error ? caught.message : 'Could not remove this picture. Please try again.',
      )
    } finally {
      setRemovingId(null)
    }
  }

  const markBroken = (key: string) => {
    setBrokenKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }))
  }

  const currentIsBroken = Boolean(currentKey && brokenKeys[currentKey])
  const showCurrentImage = Boolean(current?.url) && !currentIsBroken
  const displayTitle = isAdmin
    ? current?.title ?? target.eventName
    : target.eventId === '__photo-wall__'
      ? current?.title ?? target.eventName
      : target.eventName
  const displayCaption = isAdmin
    ? current?.caption ?? ''
    : target.eventId === '__photo-wall__'
      ? current?.caption ?? target.eventDate
      : target.eventDate

  return (
    <AnimatePresence>
      <motion.div
        className="modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={() => {
          if (!submitting) onClose()
        }}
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
            <div className="gallery-head-title">
              <span className="eyebrow">
                {isAdmin
                  ? `${target.eventDate} · ${media.length} ${media.length === 1 ? 'item' : 'items'}`
                  : target.eventDate}
              </span>
              <h3>{target.eventName}</h3>
            </div>
            <div className="gallery-head-actions">
              {isAdmin && (
                <button
                  type="button"
                  className="outline-button"
                  disabled={submitting}
                  onClick={() => {
                    setErrorMsg('')
                    setAdding((v) => !v)
                  }}
                >
                  <ImagePlus size={15} strokeWidth={1.5} />
                  {adding ? 'Back to gallery' : 'Add pictures'}
                </button>
              )}
              <button
                className="modal-close inline"
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close gallery"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="upload-feedback error" role="alert">
              <AlertCircle size={15} strokeWidth={1.6} />
              <span>{errorMsg}</span>
            </div>
          )}

          {isAdmin && adding ? (
            <div className="gallery-add-panel">
              <div
                className={`gallery-upload-dropzone ${dragOver ? 'is-drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <ImagePlus size={22} strokeWidth={1.5} />
                <strong>Upload pictures from your device</strong>
                <span>Drag and drop or select JPG, PNG, or WebP files (max 5 MB each)</span>
                <label className="solid-button upload-label">
                  Choose images
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={submitting}
                    onChange={handleFileInput}
                    hidden
                  />
                </label>
              </div>

              {stagedFiles.length > 0 && (
                <div className="gallery-staged-box">
                  <div className="gallery-staged-head">
                    <span className="eyebrow">
                      Ready to upload ({stagedFiles.length}{' '}
                      {stagedFiles.length === 1 ? 'image' : 'images'})
                    </span>
                    <button
                      type="button"
                      className="text-button"
                      disabled={submitting}
                      onClick={clearStagedFiles}
                    >
                      Clear all
                    </button>
                  </div>

                  <div className="gallery-staged-grid">
                    {stagedFiles.map((item) => (
                      <div key={item.id} className="gallery-staged-card">
                        <div className="gallery-staged-thumb">
                          <img src={item.previewUrl} alt={item.title} />
                          <button
                            type="button"
                            className="gallery-staged-remove"
                            disabled={submitting}
                            onClick={() => removeStagedFile(item.id)}
                            aria-label={`Remove ${item.file.name}`}
                          >
                            <X size={13} strokeWidth={1.8} />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={item.title}
                          disabled={submitting}
                          placeholder="Photo title"
                          onChange={(e) => updateStagedTitle(item.id, e.target.value)}
                        />
                        <small>{formatFileSize(item.file.size)}</small>
                      </div>
                    ))}
                  </div>

                  <div className="gallery-staged-actions">
                    <input
                      type="text"
                      value={batchCaption}
                      disabled={submitting}
                      placeholder="Shared caption (optional)"
                      onChange={(e) => setBatchCaption(e.target.value)}
                    />
                    <button
                      type="button"
                      className="solid-button"
                      disabled={submitting}
                      onClick={handleCommitStagedUpload}
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={15} className="spin-icon" />
                          {uploadStatusText || 'Uploading…'}
                        </>
                      ) : (
                        <>
                          Upload {stagedFiles.length === 1 ? 'picture' : `${stagedFiles.length} pictures`}
                          <Plus size={15} strokeWidth={1.5} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <form className="gallery-url-form" onSubmit={handleUrlSubmit}>
                <span className="eyebrow">Or add by image URL</span>
                <input
                  required
                  type="text"
                  disabled={submitting}
                  placeholder="https://example.com/event-photo.jpg or /assets/..."
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                />

                {photoUrl.trim() && isValidImageUrl(photoUrl) && (
                  <div className="gallery-url-preview">
                    {urlPreviewStatus === 'loading' && (
                      <div className="gallery-url-preview-status">
                        <Loader2 size={16} className="spin-icon" />
                        <span>Loading preview…</span>
                      </div>
                    )}
                    {urlPreviewStatus === 'error' && (
                      <div className="gallery-url-preview-status is-error">
                        <ImageOff size={16} />
                        <span>Could not load image preview from this URL</span>
                      </div>
                    )}
                    {urlPreviewStatus === 'loaded' && (
                      <img src={photoUrl.trim()} alt="URL preview" />
                    )}
                  </div>
                )}

                <div className="admin-two-col">
                  <input
                    disabled={submitting}
                    placeholder="Title (optional)"
                    value={photoTitle}
                    onChange={(e) => setPhotoTitle(e.target.value)}
                  />
                  <input
                    disabled={submitting}
                    placeholder="Caption (optional)"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                  />
                </div>
                <button type="submit" className="solid-button" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="spin-icon" />
                      {uploadStatusText || 'Adding…'}
                    </>
                  ) : (
                    <>
                      Add picture <Plus size={15} strokeWidth={1.5} />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : media.length > 0 && current ? (
            <>
              <div className="gallery-stage">
                {showCurrentImage ? (
                  <div className="gallery-stage-media-wrap">
                    {!stageImgLoaded && (
                      <div className="gallery-stage-loading" role="status" aria-label="Loading image">
                        <Loader2 size={20} className="spin-icon" />
                      </div>
                    )}
                    <img
                      key={currentKey}
                      src={fallbackUrls[currentKey] ?? (current.url ? getDriveSizedImageUrl(current.url, 1600) : '')}
                      alt={isAdmin ? current.title : `${displayTitle} photograph`}
                      referrerPolicy="no-referrer"
                      className={`gallery-stage-img ${stageImgLoaded ? 'is-loaded' : 'is-loading'}`}
                      onLoad={() => setStageLoadedKey(currentKey)}
                      onError={() => {
                        const fallback = !fallbackUrls[currentKey] ? getDriveFallbackImageUrl(current.url, 1600) : null
                        if (fallback) {
                          setFallbackUrls((prev) => ({ ...prev, [currentKey]: fallback }))
                        } else {
                          markBroken(currentKey)
                        }
                      }}
                    />
                  </div>
                ) : (
                  <div className="gallery-stage-empty">
                    <div className="gallery-empty-emblem">
                      {currentIsBroken ? (
                        <ImageOff size={24} strokeWidth={1.5} />
                      ) : current.type === 'video' ? (
                        <Film size={24} strokeWidth={1.5} />
                      ) : (
                        <Camera size={24} strokeWidth={1.5} />
                      )}
                    </div>
                    <strong>{displayTitle}</strong>
                    <span>
                      {currentIsBroken
                        ? 'This photograph could not be loaded.'
                        : isAdmin
                          ? 'No image file attached to this entry yet — click “Add pictures” to upload.'
                          : 'Media highlights for this moment will be posted soon.'}
                    </span>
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
                <div className="gallery-caption-text">
                  <strong>{displayTitle}</strong>
                  {displayCaption && <p>{displayCaption}</p>}
                </div>
                <div className="gallery-caption-actions">
                  {media.length > 1 && (
                    <div className="gallery-mobile-nav">
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setIndex((i) => (i - 1 + media.length) % media.length)}
                        aria-label="Previous picture"
                      >
                        <ChevronLeft size={15} strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setIndex((i) => (i + 1) % media.length)}
                        aria-label="Next picture"
                      >
                        <ChevronRight size={15} strokeWidth={1.6} />
                      </button>
                    </div>
                  )}
                  {isAdmin && (
                    <span className="gallery-counter">
                      {index + 1} / {media.length}
                    </span>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      className="icon-button"
                      disabled={removingId === current.id}
                      title="Remove picture"
                      aria-label="Remove picture"
                      onClick={handleDeleteCurrent}
                    >
                      {removingId === current.id ? (
                        <Loader2 size={15} className="spin-icon" />
                      ) : (
                        <Trash2 size={15} strokeWidth={1.5} />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {media.length > 1 && (
                <div className="gallery-thumbs" role="tablist" aria-label="Gallery thumbnails">
                  {media.map((m, idx) => {
                    const thumbKey = `${m.id}:${m.url ?? ''}`
                    const nearActive = Math.abs(idx - index) <= 4
                    const thumbOk = nearActive && Boolean(m.url) && !brokenKeys[thumbKey]
                    const thumbSrc = fallbackUrls[thumbKey] ?? (m.url ? getDriveSizedImageUrl(m.url, 240) : '')
                    return (
                      <button
                        key={m.id}
                        ref={(el) => {
                          thumbRefs.current[idx] = el
                        }}
                        type="button"
                        role="tab"
                        aria-selected={idx === index}
                        aria-label={isAdmin ? `View ${m.title}` : `View ${target.eventName} photograph`}
                        className={`gallery-thumb ${idx === index ? 'active' : ''}`}
                        onClick={() => setIndex(idx)}
                      >
                        {thumbOk ? (
                          <img
                            src={thumbSrc}
                            alt={isAdmin ? m.title : `${target.eventName} photograph`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() => {
                              const fallback = !fallbackUrls[thumbKey] ? getDriveFallbackImageUrl(m.url, 240) : null
                              if (fallback) {
                                setFallbackUrls((prev) => ({ ...prev, [thumbKey]: fallback }))
                              } else {
                                markBroken(thumbKey)
                              }
                            }}
                          />
                        ) : m.url && brokenKeys[thumbKey] ? (
                          <ImageOff size={15} strokeWidth={1.5} />
                        ) : m.type === 'video' ? (
                          <Film size={15} strokeWidth={1.5} />
                        ) : (
                          <Camera size={15} strokeWidth={1.5} />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="gallery-stage-empty standalone">
              <div className="gallery-empty-emblem">
                <Camera size={24} strokeWidth={1.5} />
              </div>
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
