import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  Mail,
  Search,
} from 'lucide-react'
import {
  buildOfficialRoleFormUrl,
  type RoleRecruitmentStatus,
} from '../data/communityDepartments'
import {
  addNewsletterSubscriber,
  loadClubBroadcast,
  loadOpenRoles,
  loadRecruitmentConfig,
  loadTeamMembers,
  loadTeams,
  loadUpcomingEvents,
  type ClubTeam,
  type ClubTeamMember,
} from '../lib/clubStore'
import {
  fetchCommunityTeams,
  fetchPublicCommunityMembers,
  subscribeToCommunityMembers,
  updateCommunityMemberPhoto,
} from '../lib/communityMembers'
import { fetchPublicEvents } from '../lib/publicData'
import {
  fetchAllSiteSettings,
  SITE_SETTINGS_UPDATED_EVENT,
  submitNewsletterToSupabase,
  subscribeToSiteSettings,
} from '../lib/siteSettings'
import { isSupabaseConfigured } from '../lib/supabase'
import { sanitizeHttpUrl } from '../lib/formSecurity'
import './ProjectsHero.css'
import './CreativeHeroes.css'

const STATUS_LABELS: Record<RoleRecruitmentStatus, string> = {
  open: 'Recruiting Now',
  upcoming: 'Coming Soon',
  closed: 'Recruitment Closed',
}

const PAGE_SIZE = 48

function statusClassName(status: RoleRecruitmentStatus): string {
  if (status === 'open') return 'open'
  if (status === 'upcoming') return 'progress'
  return 'closed'
}

function sortTeamMembersLeaderFirst(members: ClubTeamMember[]): ClubTeamMember[] {
  return [...members].sort((a, b) => {
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

function normalizeSocialUrl(raw: string | undefined, kind: 'linkedin' | 'github'): string {
  const cleaned = (raw ?? '').trim().replace(/^@/, '')
  if (!cleaned || cleaned === '.') {
    return ''
  }
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(cleaned)) {
    return sanitizeHttpUrl(cleaned) ?? ''
  }
  if (cleaned.includes('.')) {
    return sanitizeHttpUrl(`https://${cleaned}`) ?? ''
  }
  return kind === 'linkedin'
    ? `https://www.linkedin.com/in/${encodeURIComponent(cleaned)}`
    : `https://github.com/${encodeURIComponent(cleaned)}`
}

async function resizeMemberPhotoToDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Could not read selected image file.'))
    reader.readAsDataURL(file)
  })
  return new Promise<string>((resolve) => {
    const img = new Image()
    img.onload = () => {
      const size = 400
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(rawUrl)
        return
      }
      const minSide = Math.min(img.naturalWidth, img.naturalHeight) || size
      const sx = (img.naturalWidth - minSide) / 2
      const sy = (img.naturalHeight - minSide) / 2
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
      resolve(canvas.toDataURL('image/jpeg', 0.84))
    }
    img.onerror = () => resolve(rawUrl)
    img.src = rawUrl
  })
}

export function CommunityPage({
  PageTitle: _PageTitle,
  isAdmin = false,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
  isAdmin?: boolean
}) {
  const communitySignupUrl =
    'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform?usp=header'

  const supabaseEnabled = isSupabaseConfigured()
  const [recruitment, setRecruitment] = useState(() => loadRecruitmentConfig())
  const [broadcast, setBroadcast] = useState(() => loadClubBroadcast())
  const [teams, setTeams] = useState<ClubTeam[]>(() =>
    supabaseEnabled ? [] : loadTeams(),
  )
  const [teamMembers, setTeamMembers] = useState<ClubTeamMember[]>(() =>
    supabaseEnabled ? [] : loadTeamMembers(),
  )
  const [membersLoading, setMembersLoading] = useState(supabaseEnabled)
  const [membersError, setMembersError] = useState('')
  const [openRoles, setOpenRoles] = useState(() => loadOpenRoles())
  const [upcoming, setUpcoming] = useState(() => loadUpcomingEvents())
  const nextOpenEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null)
  const [expandedMemberLists, setExpandedMemberLists] = useState<Record<string, boolean>>({})

  const handleMemberPhotoUpload = async (memberId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !isAdmin) return
    try {
      setMembersError('')
      const dataUrl = await resizeMemberPhotoToDataUrl(file)
      const next = await updateCommunityMemberPhoto(memberId, dataUrl, teamMembers)
      setTeamMembers(next)
    } catch (caught) {
      setMembersError(caught instanceof Error ? caught.message : 'Could not update member photo.')
    }
  }

  useEffect(() => {
    let active = true

    const refreshRoster = async () => {
      if (!supabaseEnabled) {
        if (active) {
          setTeams(loadTeams())
          setTeamMembers(loadTeamMembers())
          setMembersError('')
          setMembersLoading(false)
        }
        return
      }

      try {
        const [teamRows, memberRows] = await Promise.all([
          fetchCommunityTeams(),
          fetchPublicCommunityMembers(),
        ])
        if (active) {
          setTeams(teamRows)
          setTeamMembers(memberRows)
          setMembersError('')
        }
      } catch (caught) {
        if (active) {
          setMembersError(
            caught instanceof Error
              ? caught.message
              : 'Could not load community teams and members from Supabase.',
          )
        }
      } finally {
        if (active) setMembersLoading(false)
      }
    }

    void refreshRoster()
    const unsubscribe = subscribeToCommunityMembers(() => {
      void refreshRoster()
    })

    const refreshSettings = async () => {
      if (!supabaseEnabled) {
        if (active) {
          setRecruitment(loadRecruitmentConfig())
          setBroadcast(loadClubBroadcast())
          setOpenRoles(loadOpenRoles())
          setUpcoming(loadUpcomingEvents())
        }
        return
      }
      try {
        const [bundle, eventsCatalog] = await Promise.all([
          fetchAllSiteSettings(),
          fetchPublicEvents().catch(() => null),
        ])
        if (!active) return
        if (bundle?.recruitment_config) setRecruitment(bundle.recruitment_config)
        if (bundle?.club_broadcast) setBroadcast(bundle.club_broadcast)
        if (bundle?.open_roles) setOpenRoles(bundle.open_roles)
        if (eventsCatalog?.upcoming) setUpcoming(eventsCatalog.upcoming)
      } catch {
        // keep local fallback on transient network error
      }
    }

    void refreshSettings()
    const unsubSettings = subscribeToSiteSettings(() => {
      void refreshSettings()
    })
    const onLocalSettings = () => {
      void refreshSettings()
    }
    window.addEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalSettings)

    return () => {
      active = false
      unsubscribe()
      unsubSettings()
      window.removeEventListener(SITE_SETTINGS_UPDATED_EVENT, onLocalSettings)
    }
  }, [supabaseEnabled])

  const activeMembers = teamMembers.filter((m) => m.status !== 'Alumni')

  // Merge managed teams with any additional team names present on active members
  const managedTeams: ClubTeam[] = (() => {
    const knownTitles = new Set(teams.map((t) => t.title))
    const extras: ClubTeam[] = Array.from(
      new Set(activeMembers.map((m) => m.team).filter((t) => t && !knownTitles.has(t))),
    ).map((title) => ({
      id: `extra-${title}`,
      title,
      description: '',
    }))
    return [...teams, ...extras]
  })()

  const [memberQuery, setMemberQuery] = useState('')
  const [memberDeptFilter, setMemberDeptFilter] = useState<string>('All Teams')
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE)

  const [newsEmail, setNewsEmail] = useState('')
  const [newsInterest, setNewsInterest] = useState<string>('All Teams')
  const [newsDone, setNewsDone] = useState(false)

  const filteredMembers = activeMembers.filter((member) => {
    if (memberDeptFilter !== 'All Teams' && member.team !== memberDeptFilter) {
      return false
    }
    const q = memberQuery.trim().toLowerCase()
    if (!q) return true
    const leaderText = member.isLeader ? `leader team leader ${member.leadershipRole ?? ''}` : ''
    return `${member.name} ${member.roleTitle} ${member.team} ${leaderText} ${member.skills ?? ''} ${member.cohort ?? ''}`
      .toLowerCase()
      .includes(q)
  })

  // Build team-wise groups (Team Leader first, followed by team members)
  const teamGroupsAll = managedTeams
    .map((team) => {
      const members = sortTeamMembersLeaderFirst(
        filteredMembers.filter((m) => m.team === team.title),
      )
      return { team, members }
    })
    .filter(({ team, members }) => {
      if (memberDeptFilter !== 'All Teams') {
        return team.title === memberDeptFilter
      }
      return members.length > 0
    })

  // Respect PAGE_SIZE across team groups when lists are large
  const { visibleTeamGroups, shownMemberCount } = (() => {
    let remaining = visibleLimit
    const groups: typeof teamGroupsAll = []
    let shown = 0
    for (const group of teamGroupsAll) {
      if (group.members.length === 0) {
        groups.push(group)
        continue
      }
      if (remaining <= 0) break
      const slice = group.members.slice(0, remaining)
      groups.push({ team: group.team, members: slice })
      shown += slice.length
      remaining -= slice.length
    }
    return { visibleTeamGroups: groups, shownMemberCount: shown }
  })()

  const hasMoreMembers = filteredMembers.length > shownMemberCount

  const globalRecruitStatus: RoleRecruitmentStatus =
    recruitment.state === 'open' ? 'open' : recruitment.state === 'closed' ? 'closed' : 'upcoming'

  const handleNewsletterSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newsEmail.trim()) return
    addNewsletterSubscriber(newsEmail, newsInterest)
    void submitNewsletterToSupabase(newsEmail, newsInterest).catch(() => {})
    setNewsEmail('')
    setNewsDone(true)
  }

  return (
    <main className="page-shell community-page">
      <section className="pj-hero-wrap" aria-label="Community hero">
        <div className="pj-hero-card">
          <div className="pj-hero-grid">
            <div className="pj-hero-copy">
              <div className="pj-pill-row">
                <span className="pj-pill">PEOPLE &amp; TEAMS</span>
                <span className="pj-pill-line" aria-hidden="true" />
              </div>

              <h1 className="pj-hero-title">
                Teams &amp; people
                <br />
                building together<span className="pj-hero-dot">.</span>
              </h1>

              <p className="pj-hero-desc">
                Explore INNOVANTA&apos;s teams, meet each Team Leader and their members, and apply to join.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="pj-submit-btn"
                  onClick={() => {
                    document
                      .getElementById('community-directory')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  <span>Explore teams</span>
                  <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
                <Link className="community-quiet-link" to="/opportunities">
                  Open opportunities <ArrowRight size={13} strokeWidth={1.6} />
                </Link>
              </div>
            </div>

            <div className="pj-hero-visual" aria-hidden="true">
              <div className="comm-stage">
                <div className="comm-back-card">
                  <span>CORE BRANCHES</span>
                  <strong>{teamGroupsAll.length} Active Teams</strong>
                </div>

                <div className="comm-badge">
                  <span className="comm-badge-clip" />
                  <span className="comm-badge-slot" />
                  <div className="comm-badge-emblem">
                    <img src="/assets/innovanta-logo.png" alt="" />
                  </div>
                  <div className="comm-badge-meta">
                    <strong>INNOVANTA Member</strong>
                    <span>Core Builder · 2026</span>
                  </div>
                  <div className="comm-badge-seal">
                    <span>{activeMembers.length} BUILDERS</span>
                    <em>VERIFIED</em>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pj-hero-footer">
            <span className="pj-hero-footer-line" aria-hidden="true" />
            <p className="pj-hero-footer-text">
              <span>Tech &amp; AI</span>
              <span aria-hidden="true">•</span>
              <span>Design</span>
              <span aria-hidden="true">•</span>
              <span>Media</span>
              <span aria-hidden="true">•</span>
              <span>Events</span>
            </p>
            <span className="pj-hero-footer-line" aria-hidden="true" />
          </div>
        </div>
      </section>

      <div className="page-content">
        {/* 1. Team-Wise Community Directory */}
        <section className="community-section" id="community-directory" aria-label="INNOVANTA Community Teams">
          <div className="community-section-head">
            <div>
              <span className="community-kicker">TEAMS &amp; MEMBERS</span>
              <h2>Community Directory</h2>
              <p className="community-subtitle">
                {activeMembers.length} {activeMembers.length === 1 ? 'member' : 'members'} across{' '}
                {teamGroupsAll.length} active {teamGroupsAll.length === 1 ? 'team' : 'teams'}
              </p>
            </div>
            <div className="community-inline-links">
              <span className={`status ${statusClassName(globalRecruitStatus)}`}>
                {STATUS_LABELS[globalRecruitStatus]}
              </span>
              <Link className="community-quiet-link" to="/events">
                Events <ArrowRight size={13} strokeWidth={1.6} />
              </Link>
              <Link className="community-quiet-link" to="/projects">
                Projects <ArrowRight size={13} strokeWidth={1.6} />
              </Link>
            </div>
          </div>

          <div className="community-toolbar">
            <div className="community-search-input">
              <Search size={15} strokeWidth={1.6} />
              <input
                type="search"
                aria-label="Search teams or members"
                placeholder="Search by member name, role, leader, or team..."
                value={memberQuery}
                onChange={(e) => {
                  setMemberQuery(e.target.value)
                  setVisibleLimit(PAGE_SIZE)
                }}
              />
            </div>
            <select
              className="community-select"
              aria-label="Filter by team"
              value={memberDeptFilter}
              onChange={(e) => {
                setMemberDeptFilter(e.target.value)
                setVisibleLimit(PAGE_SIZE)
              }}
            >
              <option value="All Teams">All Teams</option>
              {managedTeams.map((team) => (
                <option key={team.id} value={team.title}>
                  {team.title}
                </option>
              ))}
            </select>
          </div>

          {membersError ? (
            <div className="community-empty-box" role="alert">
              <p>{membersError}</p>
            </div>
          ) : membersLoading ? (
            <div className="community-empty-box" role="status">
              <p>Loading community teams and members…</p>
            </div>
          ) : visibleTeamGroups.length === 0 || (filteredMembers.length === 0 && memberDeptFilter === 'All Teams') ? (
            <div className="community-empty-box">
              <p>
                {activeMembers.length === 0
                  ? 'No community members are currently listed. Members added or uploaded in the Admin Panel appear here automatically.'
                  : 'No teams or members match your current search or filter.'}
              </p>
              {(memberQuery || memberDeptFilter !== 'All Teams') && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => {
                    setMemberQuery('')
                    setMemberDeptFilter('All Teams')
                    setVisibleLimit(PAGE_SIZE)
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="community-team-groups">
                {visibleTeamGroups.map(({ team, members }) => {
                  const leaders = members.filter((m) => m.isLeader)
                  const regularMembers = members.filter((m) => !m.isLeader)
                  const isExpanded = expandedTeamId === team.id

                  const renderPortraitCard = (member: ClubTeamMember) => (
                    <article
                      key={member.id}
                      className={`community-portrait-card ${member.isLeader ? 'is-leader' : ''}`}
                    >
                      <div className="community-portrait-ring">
                        {member.photoUrl ? (
                          <img
                            src={member.photoUrl}
                            alt={member.name}
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <span className="community-portrait-fallback" aria-hidden="true">
                            {member.name
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((part) => part[0]?.toUpperCase() ?? '')
                              .join('')}
                          </span>
                        )}
                      </div>

                      <div className="community-portrait-body">
                        <div className="community-portrait-top">
                          <h4>{member.name}</h4>
                          {(() => {
                            const linkedinUrl = normalizeSocialUrl(member.linkedin, 'linkedin')
                            const githubUrl = normalizeSocialUrl(member.github, 'github')
                            if (!linkedinUrl && !githubUrl) return null
                            return (
                              <div className="community-social-btns">
                                {linkedinUrl && (
                                  <a
                                    href={linkedinUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="community-social-btn"
                                    aria-label={`${member.name} LinkedIn`}
                                    title="LinkedIn"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                                      <rect x="2" y="9" width="4" height="12" />
                                      <circle cx="4" cy="4" r="2" />
                                    </svg>
                                  </a>
                                )}
                                {githubUrl && (
                                  <a
                                    href={githubUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="community-social-btn"
                                    aria-label={`${member.name} GitHub`}
                                    title="GitHub"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                                      <path d="M9 18c-4.51 2-5-2-7-2" />
                                    </svg>
                                  </a>
                                )}
                              </div>
                            )
                          })()}
                        </div>

                        <span className={`community-role-pill ${member.isLeader ? 'is-leader' : ''}`}>
                          {member.isLeader
                            ? member.leadershipRole || member.roleTitle || 'Team Leader'
                            : member.roleTitle || 'Member'}
                        </span>

                        <p className="community-portrait-sub">
                          {member.skills || member.bio || team.title}
                        </p>

                        {isAdmin && (
                          <label className="community-photo-upload-btn">
                            <Camera size={12} strokeWidth={1.7} />
                            <span>{member.photoUrl ? 'Change photo' : 'Add photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleMemberPhotoUpload(member.id, e)}
                            />
                          </label>
                        )}
                      </div>
                    </article>
                  )

                  return (
                    <section
                      key={team.id}
                      className={`community-team-dropdown ${isExpanded ? 'is-open' : ''}`}
                      aria-label={team.title}
                    >
                      <button
                        type="button"
                        className="community-team-dropdown-trigger"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedTeamId((prev) => (prev === team.id ? null : team.id))}
                      >
                        <div className="community-team-dropdown-meta">
                          <h3>{team.title}</h3>
                          {team.description && (
                            <p className="community-team-group-desc">{team.description}</p>
                          )}
                        </div>
                        <div className="community-team-dropdown-right">
                          <span className="community-team-group-count">
                            {leaders.length > 0
                              ? `${leaders.length} ${leaders.length === 1 ? 'Leader' : 'Leaders'} · ${regularMembers.length} ${regularMembers.length === 1 ? 'Member' : 'Members'}`
                              : `${members.length} ${members.length === 1 ? 'Member' : 'Members'}`}
                          </span>
                          <span className="community-dropdown-pill">
                            {isExpanded ? 'Hide' : 'View Team'}
                            <ChevronDown
                              size={15}
                              className={`community-chevron ${isExpanded ? 'is-rotated' : ''}`}
                            />
                          </span>
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                            style={{ overflow: 'hidden' }}
                          >
                            <div className="community-team-dropdown-body">
                              {members.length === 0 ? (
                                <div className="community-empty-box">
                                  <p>No members assigned to {team.title} yet.</p>
                                </div>
                              ) : (
                                <>
                                  {leaders.length > 0 && (
                                    <div className="community-tier-block">
                                      <span className="community-tier-label">Team Leadership</span>
                                      <div className="community-leaders-grid">
                                        {leaders.map(renderPortraitCard)}
                                      </div>
                                    </div>
                                  )}
                                  {regularMembers.length > 0 && (() => {
                                    const showAllMembers =
                                      Boolean(memberQuery.trim()) ||
                                      regularMembers.length <= 6 ||
                                      Boolean(expandedMemberLists[team.id])
                                    const displayedRegularMembers = showAllMembers
                                      ? regularMembers
                                      : regularMembers.slice(0, 6)
                                    return (
                                      <div className="community-tier-block">
                                        <span className="community-tier-label">Team Members</span>
                                        <div className="community-members-grid">
                                          {displayedRegularMembers.map(renderPortraitCard)}
                                        </div>
                                        {!memberQuery.trim() && regularMembers.length > 6 && (
                                          <div className="community-members-more-row">
                                            <button
                                              type="button"
                                              className="community-dropdown-pill"
                                              onClick={() =>
                                                setExpandedMemberLists((prev) => ({
                                                  ...prev,
                                                  [team.id]: !prev[team.id],
                                                }))
                                              }
                                            >
                                              {showAllMembers
                                                ? 'Show fewer members'
                                                : `Show all ${regularMembers.length} members`}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })()}
                                </>
                              )}

                              {(() => {
                                const teamRoles = openRoles.filter((r) => r.department === team.title)
                                const rolesToShow = teamRoles.length > 0 ? teamRoles : [null]
                                return rolesToShow.map((teamRole) => {
                                  const teamFormUrl =
                                    sanitizeHttpUrl(teamRole?.applyUrl) ||
                                    buildOfficialRoleFormUrl(
                                      team.title,
                                      teamRole?.roleTitle || `${team.title} Member`,
                                    ) ||
                                    communitySignupUrl
                                  return (
                                    <div
                                      key={teamRole?.id ?? `join-${team.id}`}
                                      className="community-team-apply-bar"
                                    >
                                      <div className="community-team-apply-info">
                                        <span className="community-kicker">
                                          {teamRole ? teamRole.roleTitle : `Join ${team.title}`}
                                        </span>
                                        <p>
                                          {teamRole
                                            ? `${teamRole.skills} · ${teamRole.deadline}`
                                            : `Open to builders, researchers, and collaborators interested in ${team.title}.`}
                                        </p>
                                      </div>
                                      {globalRecruitStatus === 'open' ? (
                                        <a
                                          className="solid-button"
                                          href={teamFormUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                        >
                                          Apply for this team <ArrowRight size={15} strokeWidth={1.6} />
                                        </a>
                                      ) : globalRecruitStatus === 'upcoming' ? (
                                        <a className="outline-button" href="#community-dispatch">
                                          Opening soon · Notify me <ArrowRight size={14} strokeWidth={1.6} />
                                        </a>
                                      ) : (
                                        <span className="status closed">Applications closed</span>
                                      )}
                                    </div>
                                  )
                                })
                              })()}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </section>
                  )
                })}
              </div>

              {hasMoreMembers && (
                <div className="community-load-more">
                  <span className="community-subtitle">
                    Showing {shownMemberCount} of {filteredMembers.length} members
                  </span>
                  <div className="community-load-actions">
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                    >
                      Show more
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setVisibleLimit(filteredMembers.length)}
                    >
                      Show all ({filteredMembers.length})
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* 2. Community Updates & General Application */}
        <section
          id="community-dispatch"
          className="community-newsletter-card"
          aria-label="Community updates and newsletter"
        >
          <div className="community-newsletter-info">
            <span className="community-kicker">COMMUNITY DISPATCH</span>
            <h3>Stay updated with INNOVANTA</h3>
            <p className="community-muted-copy">
              {broadcast.active
                ? `${broadcast.headline} — ${broadcast.message}`
                : nextOpenEvent
                  ? `Next gathering: ${nextOpenEvent.name} (${nextOpenEvent.date}). Receive updates on events, teams, and projects.`
                  : 'Receive updates on upcoming gatherings, open teams, and community projects.'}
            </p>
          </div>

          {newsDone ? (
            <div className="community-newsletter-done">
              <CheckCircle2 size={18} strokeWidth={1.7} />
              <div>
                <strong>Subscribed to community updates</strong>
                <small>Updates enabled for {newsInterest}.</small>
              </div>
              <button type="button" className="outline-button" onClick={() => setNewsDone(false)}>
                Add another
              </button>
            </div>
          ) : (
            <form className="community-newsletter-form" onSubmit={handleNewsletterSubmit}>
              <div className="community-newsletter-inputs">
                <div className="community-search-input">
                  <Mail size={15} strokeWidth={1.6} />
                  <input
                    required
                    type="email"
                    aria-label="Email for community newsletter"
                    placeholder="you@domain.com"
                    value={newsEmail}
                    onChange={(e) => setNewsEmail(e.target.value)}
                  />
                </div>
                <select
                  className="community-select"
                  aria-label="Preferred team updates"
                  value={newsInterest}
                  onChange={(e) => setNewsInterest(e.target.value)}
                >
                  <option value="All Teams">All Teams</option>
                  {managedTeams.map((t) => (
                    <option key={t.id} value={t.title}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="solid-button">
                Subscribe <ArrowRight size={15} strokeWidth={1.5} />
              </button>
            </form>
          )}
        </section>

        <div className="recruit-banner">
          <div>
            <span className={`status ${statusClassName(globalRecruitStatus)}`}>
              {STATUS_LABELS[globalRecruitStatus]}
            </span>
            <h2 className="recruit-title">General application · {recruitment.cohortLabel}</h2>
            <p className="community-muted-copy">
              Interested across multiple teams? Submit a general application and we’ll help match you.
            </p>
          </div>
          <a
            className="solid-button"
            href={communitySignupUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Join the team <ArrowRight size={16} strokeWidth={1.5} />
          </a>
        </div>
      </div>
    </main>
  )
}
