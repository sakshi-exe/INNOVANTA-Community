import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Briefcase, CalendarDays, Compass, FolderGit2, Search, Users, X } from 'lucide-react'
import { communityDepartments } from '../data/communityDepartments'
import { nav } from '../data/nav'
import {
  loadOpenRoles,
  loadOpportunities,
  loadPastEvents,
  loadProjects,
  loadUpcomingEvents,
} from '../lib/clubStore'
import { loadAllPublicFromSupabase } from '../lib/adminSync'
import { fetchAllSiteSettings } from '../lib/siteSettings'
import { isSupabaseConfigured } from '../lib/supabase'
import './SubpagesAndModals.css'

interface SearchHit {
  id: string
  kind: 'Page' | 'Event' | 'Project' | 'Team' | 'Role' | 'Opportunity'
  title: string
  subtitle: string
  to: string
}

export function GlobalSearchModal({
  open,
  onClose,
  isAdmin = false,
}: {
  open: boolean
  onClose: () => void
  isAdmin?: boolean
}) {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<'All' | SearchHit['kind']>('All')
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [remoteData, setRemoteData] = useState<{
    upcoming: ReturnType<typeof loadUpcomingEvents>
    past: ReturnType<typeof loadPastEvents>
    projects: ReturnType<typeof loadProjects>
    opportunities: ReturnType<typeof loadOpportunities>
    roles: ReturnType<typeof loadOpenRoles>
  } | null>(null)

  useEffect(() => {
    if (!open || !isSupabaseConfigured()) return
    let active = true
    void Promise.all([
      loadAllPublicFromSupabase().catch(() => null),
      fetchAllSiteSettings().catch(() => null),
    ]).then(([catalog, settings]) => {
      if (!active || !catalog) return
      setRemoteData({
        upcoming: catalog.upcoming,
        past: catalog.past,
        projects: catalog.projects,
        opportunities: catalog.opportunities,
        roles: settings?.open_roles ?? loadOpenRoles(),
      })
    })
    return () => {
      active = false
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  const allItems = useMemo<SearchHit[]>(() => {
    const pages: SearchHit[] = [
      ...nav
        .filter((n) => n.to !== '/admin' || isAdmin)
        .map((n) => ({
          id: `page-${n.to}`,
          kind: 'Page' as const,
          title: n.label,
          subtitle: `Navigate to ${n.to}`,
          to: n.to,
        })),
      { id: 'page-notices', kind: 'Page', title: 'Notice Board', subtitle: 'Club notices, announcements, and deadlines', to: '/notices' },
      { id: 'page-collab', kind: 'Page', title: 'Collaborate', subtitle: 'Partner or sponsor with INNOVANTA', to: '/collaborate' },
      { id: 'page-contact', kind: 'Page', title: 'Contact', subtitle: 'Send an enquiry to INNOVANTA', to: '/contact' },
    ]

    const upcomingSource = remoteData?.upcoming ?? loadUpcomingEvents()
    const pastSource = remoteData?.past ?? loadPastEvents()
    const projectsSource = remoteData?.projects ?? loadProjects()
    const rolesSource = remoteData?.roles ?? loadOpenRoles()
    const oppsSource = remoteData?.opportunities ?? loadOpportunities()

    const events: SearchHit[] = [
      ...upcomingSource.map((ev) => ({
        id: `ev-${ev.id}`,
        kind: 'Event' as const,
        title: ev.name,
        subtitle: `${ev.date} · ${ev.format} · ${ev.status}`,
        to: '/events',
      })),
      ...pastSource.map((ev) => ({
        id: `past-${ev.id}`,
        kind: 'Event' as const,
        title: ev.name,
        subtitle: `${ev.date} · Past Highlight`,
        to: '/events',
      })),
    ]

    const projects: SearchHit[] = projectsSource.map((p) => ({
      id: `proj-${p.id}`,
      kind: 'Project' as const,
      title: p.title,
      subtitle: `${p.track || 'Build'} · ${p.status}`,
      to: '/projects',
    }))

    const teams: SearchHit[] = communityDepartments.map((d) => ({
      id: `team-${d.title}`,
      kind: 'Team' as const,
      title: d.title,
      subtitle: d.description,
      to: '/community',
    }))

    const roles: SearchHit[] = rolesSource.map((r) => ({
      id: `role-${r.id}`,
      kind: 'Role' as const,
      title: r.roleTitle,
      subtitle: `${r.department} · ${r.deadline}`,
      to: '/community',
    }))

    const opps: SearchHit[] = oppsSource.map((o) => ({
      id: `opp-${o.id}`,
      kind: 'Opportunity' as const,
      title: o.title,
      subtitle: `${o.organization} · ${o.category}`,
      to: '/opportunities',
    }))

    return [...events, ...projects, ...teams, ...roles, ...opps, ...pages]
  }, [isAdmin, remoteData])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allItems
      .filter((item) => (kindFilter === 'All' ? true : item.kind === kindFilter))
      .filter((item) =>
        !q ? true : `${item.title} ${item.subtitle} ${item.kind}`.toLowerCase().includes(q),
      )
      .slice(0, 12)
  }, [allItems, kindFilter, query])

  const renderIcon = (kind: SearchHit['kind']) => {
    if (kind === 'Event') return <CalendarDays size={15} />
    if (kind === 'Project') return <FolderGit2 size={15} />
    if (kind === 'Team' || kind === 'Role') return <Users size={15} />
    if (kind === 'Opportunity') return <Briefcase size={15} />
    return <Compass size={15} />
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
        >
          <motion.div
            className="event-modal global-search-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Search INNOVANTA"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="global-search-top">
              <Search size={17} strokeWidth={1.6} />
              <input
                ref={inputRef}
                type="search"
                aria-label="Search events, projects, teams, roles, and pages"
                placeholder="Search events, projects, 10 teams, roles, opportunities..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label="Close search"
                onClick={onClose}
              >
                <X size={16} />
              </button>
            </div>

            <div className="filter-row global-search-filters">
              {(['All', 'Event', 'Project', 'Team', 'Role', 'Opportunity', 'Page'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={kindFilter === k ? 'active' : ''}
                  onClick={() => setKindFilter(k)}
                >
                  <span className="filter-label">{k}</span>
                </button>
              ))}
            </div>

            <div className="global-search-results">
              {results.length === 0 ? (
                <p className="studio-muted" style={{ padding: '16px 6px' }}>
                  No results match “{query}”.
                </p>
              ) : (
                results.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    className="global-search-row"
                    onClick={() => {
                      navigate(hit.to)
                      onClose()
                    }}
                  >
                    <span className="global-search-icon">{renderIcon(hit.kind)}</span>
                    <span className="global-search-copy">
                      <strong>{hit.title}</strong>
                      <small>{hit.subtitle}</small>
                    </span>
                    <span className="ticket-pill">{hit.kind}</span>
                    <ArrowRight size={14} />
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
