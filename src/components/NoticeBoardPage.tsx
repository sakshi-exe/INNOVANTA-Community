import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ExternalLink, Megaphone, Pin, Settings2 } from 'lucide-react'
import { sanitizeHttpUrl } from '../lib/formSecurity'
import {
  fetchNotices,
  isNoticeActive,
  loadLocalNotices,
  sortNotices,
  type NoticeCategory,
  type NoticeItem,
} from '../lib/noticeBoard'
import { SITE_SETTINGS_UPDATED_EVENT, subscribeToSiteSettings } from '../lib/siteSettings'
import { isSupabaseConfigured } from '../lib/supabase'
import './NoticeBoard.css'

const CATEGORIES: Array<'All' | NoticeCategory> = [
  'All',
  'Announcement',
  'Event',
  'Recruitment',
  'Deadline',
]

export function NoticeBoardPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const supabaseEnabled = isSupabaseConfigured()
  const [notices, setNotices] = useState<NoticeItem[]>(() => sortNotices(loadLocalNotices()))
  const [loading, setLoading] = useState(supabaseEnabled)
  const [category, setCategory] = useState<'All' | NoticeCategory>('All')

  useEffect(() => {
    let active = true
    const refresh = () => {
      void fetchNotices()
        .then((items) => {
          if (active) setNotices(items)
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false)
        })
    }
    refresh()
    const unsubscribe = subscribeToSiteSettings(refresh)
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, refresh)
    }
  }, [])

  const activeNotices = useMemo(
    () => sortNotices(notices.filter((n) => isNoticeActive(n))),
    [notices],
  )

  const filteredNotices = useMemo(() => {
    if (category === 'All') return activeNotices
    return activeNotices.filter((n) => n.category === category)
  }, [activeNotices, category])

  return (
    <main id="main-content" tabIndex={-1} className="page-shell notice-board-page">
      <div className="notice-board-head">
        <div>
          <span className="eyebrow">OFFICIAL CLUB FEED</span>
          <h1>Notice Board</h1>
          <p>Pinned announcements, event alerts, recruitment updates, and key deadlines.</p>
        </div>
        {isAdmin && (
          <Link to="/admin" className="outline-button">
            <Settings2 size={14} /> Manage notices
          </Link>
        )}
      </div>

      <div className="notice-filter-row" role="tablist" aria-label="Filter notices by category">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={`notice-filter-pill ${category === cat ? 'is-active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading && activeNotices.length === 0 ? (
        <div className="skeleton-grid" role="status" aria-label="Loading notice board">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="skeleton-card" aria-hidden="true">
              <div className="skeleton-line is-short" />
              <div className="skeleton-line is-title" />
              <div className="skeleton-line" />
            </div>
          ))}
        </div>
      ) : filteredNotices.length === 0 ? (
        <div className="empty-state">
          <Megaphone size={30} strokeWidth={1.5} />
          <h2>No active notices</h2>
          <p>
            {category === 'All'
              ? 'There are no active notices right now. Check back soon.'
              : `No active notices under ${category}.`}
          </p>
        </div>
      ) : (
        <div className="notice-list">
          {filteredNotices.map((notice) => {
            const safeExternal = notice.ctaPath && !notice.ctaPath.startsWith('/')
              ? sanitizeHttpUrl(notice.ctaPath)
              : undefined
            const internalPath = notice.ctaPath && notice.ctaPath.startsWith('/')
              ? notice.ctaPath
              : undefined

            return (
              <article
                key={notice.id}
                className={`notice-card ${notice.pinned ? 'is-pinned' : ''}`}
              >
                <div className="notice-card-meta">
                  <div className="notice-card-badges">
                    {notice.pinned && (
                      <span className="notice-pin-badge">
                        <Pin size={11} /> Pinned
                      </span>
                    )}
                    <span className="notice-cat-badge">{notice.category}</span>
                  </div>
                  <span className="notice-date-meta">
                    {new Date(notice.createdAt).toLocaleDateString()}
                    {notice.authorName ? ` · ${notice.authorName}` : ''}
                  </span>
                </div>

                <h2>{notice.title}</h2>
                <p>{notice.body}</p>

                {(notice.expiresAt || (notice.ctaLabel && (internalPath || safeExternal))) && (
                  <div className="notice-card-foot">
                    {notice.expiresAt ? (
                      <span className="notice-expiry">
                        Valid until {new Date(notice.expiresAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span />
                    )}
                    {notice.ctaLabel && internalPath && (
                      <Link className="outline-button" to={internalPath}>
                        {notice.ctaLabel} <ArrowRight size={14} />
                      </Link>
                    )}
                    {notice.ctaLabel && safeExternal && (
                      <a
                        className="outline-button"
                        href={safeExternal}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {notice.ctaLabel} <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
