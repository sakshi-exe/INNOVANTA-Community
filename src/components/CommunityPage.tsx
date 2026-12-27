import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Compass,
  ExternalLink,
  Mail,
  Search,
  Users,
  X,
} from 'lucide-react'
import {
  communityDepartments,
  type RoleRecruitmentStatus,
} from '../data/communityDepartments'
import {
  buildOfficialTeamMembers,
  normalizeMemberProfileUrl,
  OFFICIAL_ORDER_MAP,
} from '../data/officialTeam'
import {
  addNewsletterSubscriber,
  loadClubBroadcast,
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
import './ProjectsHero.css'
import './CreativeHeroes.css'
import './SubpagesAndModals.css'

const STATUS_LABELS: Record<RoleRecruitmentStatus, string> = {
  open: 'Recruiting Now',
  upcoming: 'Coming Soon',
  closed: 'Recruitment Closed',
}

const DEPARTMENT_TAGLINES: Record<string, string> = {
  'Technology & AI': 'We build. We break. We make it better.',
  'Innovation & Projects': "Ideas don't stay ideas here.",
  'Entrepreneurship & Startup': 'Big ideas, bigger moves.',
  'Events & Community': 'Making things happen, IRL.',
  'Media & Creative': 'Making the vision look as good as it feels.',
  'Partnerships & Outreach': 'Good connections. Bigger possibilities.',
  'HR / People & Culture': 'The people make the community.',
  'Operations & Administration': 'Keeping the chaos organised.',
}

function statusClassName(status: RoleRecruitmentStatus): string {
  if (status === 'open') return 'open'
  if (status === 'upcoming') return 'progress'
  return 'closed'
}

function normalizeMatchKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function formatDepartmentDisplayName(title: string): string {
  return title.replace(/\s+Team$/, '')
}

function normalizeDepartmentKey(title: string): string {
  return normalizeMatchKey(formatDepartmentDisplayName(title))
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function sortMembersByHierarchy(members: ClubTeamMember[]): ClubTeamMember[] {
  return [...members].sort((a, b) => {
    const orderA = OFFICIAL_ORDER_MAP.get(a.id)
    const orderB = OFFICIAL_ORDER_MAP.get(b.id)
    if (orderA !== undefined && orderB !== undefined) return orderA - orderB
    if (orderA !== undefined) return -1
    if (orderB !== undefined) return 1
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

function GitHubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  )
}

function LinkedInIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

function EditorialArrow({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      className={`yb-hand-arrow${flip ? ' is-flipped' : ''}`}
      width="44"
      height="22"
      viewBox="0 0 48 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 16C14 8 28 7 42 13M42 13L35 7M42 13L34 18"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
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
  const [upcoming, setUpcoming] = useState(() => loadUpcomingEvents())
  const nextOpenEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]
  const [selectedMember, setSelectedMember] = useState<ClubTeamMember | null>(null)
  const [selectedPod, setSelectedPod] = useState<string>('All')
  const [memberQuery, setMemberQuery] = useState('')
  const [matcherOpen, setMatcherOpen] = useState(false)
  const [matchFocus, setMatchFocus] = useState<'code' | 'design' | 'people' | 'strategy'>('code')
  const [matchStyle, setMatchStyle] = useState<'hands-on' | 'research' | 'organizing'>('hands-on')
  const [matchGoal, setMatchGoal] = useState<'ship' | 'events' | 'growth'>('ship')

  const recommendedPod = useMemo(() => {
    if (matchFocus === 'code') {
      return matchStyle === 'research' ? 'Research & Knowledge' : 'Technology & AI'
    }
    if (matchFocus === 'design') {
      return matchGoal === 'ship' ? 'Innovation & Projects' : 'Media & Creative'
    }
    if (matchFocus === 'people') {
      return matchGoal === 'events' ? 'Events & Community' : 'Marketing & Communications'
    }
    return matchStyle === 'organizing' ? 'Operations & Administration' : 'Entrepreneurship & Startup'
  }, [matchFocus, matchGoal, matchStyle])

  const [newsEmail, setNewsEmail] = useState('')
  const [newsInterest, setNewsInterest] = useState<string>('All Teams')
  const [newsDone, setNewsDone] = useState(false)

  useEffect(() => {
    if (!selectedMember) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMember(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedMember])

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
        if (eventsCatalog?.upcoming) setUpcoming(eventsCatalog.upcoming)
      } catch {
        // Keep local fallback on transient network error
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

  const officialRoster = useMemo(() => buildOfficialTeamMembers(), [])

  const officialDeptTitleByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const dept of communityDepartments) {
      map.set(normalizeDepartmentKey(dept.title), dept.title)
    }
    return map
  }, [])

  const activeMembers = useMemo(() => {
    const remoteActive = teamMembers.filter((m) => m.status !== 'Alumni')
    const photoByExact = new Map<string, string>()
    const photoByName = new Map<string, string>()
    for (const m of remoteActive) {
      if (!m.photoUrl) continue
      photoByExact.set(
        `${normalizeMatchKey(m.name)}::${normalizeDepartmentKey(m.team)}`,
        m.photoUrl,
      )
      if (!photoByName.has(normalizeMatchKey(m.name))) {
        photoByName.set(normalizeMatchKey(m.name), m.photoUrl)
      }
    }

    const merged: ClubTeamMember[] = officialRoster.map((official) => {
      const exactKey = `${normalizeMatchKey(official.name)}::${normalizeDepartmentKey(official.team)}`
      const photoUrl =
        photoByExact.get(exactKey) ?? photoByName.get(normalizeMatchKey(official.name))
      return {
        ...official,
        email: '',
        ...(photoUrl ? { photoUrl } : {}),
      }
    })

    const seen = new Set(
      merged.map((m) => `${normalizeMatchKey(m.name)}::${normalizeDepartmentKey(m.team)}`),
    )
    for (const extra of remoteActive) {
      const canonicalTeam = officialDeptTitleByKey.get(normalizeDepartmentKey(extra.team))
      if (!canonicalTeam) continue
      const key = `${normalizeMatchKey(extra.name)}::${normalizeDepartmentKey(canonicalTeam)}`
      if (seen.has(key)) continue
      seen.add(key)
      merged.push({
        ...extra,
        team: canonicalTeam,
        email: '',
        phone: undefined,
      })
    }

    return merged
  }, [officialDeptTitleByKey, officialRoster, teamMembers])

  const uniqueMemberCount = useMemo(
    () => new Set(activeMembers.map((m) => normalizeMatchKey(m.name))).size,
    [activeMembers],
  )

  const orderedTeams: ClubTeam[] = useMemo(
    () =>
      communityDepartments.map((dept, index) => {
        const remoteMatch = teams.find(
          (t) => normalizeDepartmentKey(t.title) === normalizeDepartmentKey(dept.title),
        )
        return {
          id: remoteMatch?.id || `team-${index + 1}`,
          title: dept.title,
          description: remoteMatch?.description || dept.description,
        }
      }),
    [teams],
  )

  const executiveMembers = useMemo(
    () =>
      sortMembersByHierarchy(
        activeMembers.filter(
          (m) => normalizeMatchKey(m.team) === normalizeMatchKey('Executive Team'),
        ),
      ),
    [activeMembers],
  )

  const primaryLeader = useMemo(
    () =>
      executiveMembers.find(
        (m) =>
          normalizeMatchKey(m.name) === 'sakshi rakhade' ||
          m.id === 'tm-exec-1',
      ) ?? executiveMembers[0],
    [executiveMembers],
  )

  const remainingExecutiveMembers = useMemo(
    () =>
      primaryLeader
        ? executiveMembers.filter((m) => m.id !== primaryLeader.id)
        : executiveMembers,
    [executiveMembers, primaryLeader],
  )

  const departmentSections = useMemo(
    () =>
      orderedTeams
        .filter((team) => normalizeMatchKey(team.title) !== 'executive team')
        .map((team, index) => {
          const members = sortMembersByHierarchy(
            activeMembers.filter(
              (m) => normalizeMatchKey(m.team) === normalizeMatchKey(team.title),
            ),
          )
          const head = members.find((m) => m.isLeader) ?? members[0] ?? null
          const regularMembers = head ? members.filter((m) => m.id !== head.id) : []
          const deptMeta = communityDepartments.find(
            (d) => normalizeMatchKey(d.title) === normalizeMatchKey(team.title),
          )
          return {
            index: index + 1,
            team,
            displayTitle: formatDepartmentDisplayName(team.title),
            Icon: deptMeta?.icon ?? Users,
            head,
            members: regularMembers,
            totalCount: members.length,
          }
        })
        .filter((section) => section.totalCount > 0),
    [activeMembers, orderedTeams],
  )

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

  const renderSocialLinks = (member: ClubTeamMember, iconSize = 14) => {
    const githubUrl = normalizeMemberProfileUrl(member.github, 'github')
    const linkedinUrl = normalizeMemberProfileUrl(member.linkedin, 'linkedin')
    if (!githubUrl && !linkedinUrl) return null

    return (
      <div className="community-social-btns">
        {githubUrl && (
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="community-social-btn"
            aria-label={`${member.name} — Find on GitHub`}
            title="Find on GitHub"
          >
            <GitHubIcon size={iconSize} />
          </a>
        )}
        {linkedinUrl && (
          <a
            href={linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="community-social-btn"
            aria-label={`${member.name} — Connect on LinkedIn`}
            title="Connect on LinkedIn"
          >
            <LinkedInIcon size={iconSize} />
          </a>
        )}
      </div>
    )
  }

  const renderEditorialProfile = (
    member: ClubTeamMember,
    profileNumber: number,
    options: {
      tier: 'founder' | 'executive' | 'lead' | 'member'
      reversed?: boolean
      aspect?: 'portrait' | 'landscape'
      delayIndex?: number
      designationLabel?: string
    },
  ) => {
    const {
      tier,
      reversed = false,
      aspect = 'portrait',
      designationLabel,
    } = options
    const profileLabel = `PROFILE ${String(profileNumber).padStart(2, '0')}`
    const badgeText = designationLabel || member.roleTitle
    const hasSocials = Boolean(
      normalizeMemberProfileUrl(member.github, 'github') ||
        normalizeMemberProfileUrl(member.linkedin, 'linkedin'),
    )

    return (
      <article
        key={member.id}
        className={`yb-profile yb-profile--${tier} ${reversed ? 'is-reversed' : ''}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a, button, label, input')) return
          setSelectedMember(member)
        }}
      >
        <div className="yb-photo-col">
          <div className={`yb-photo-frame yb-photo-frame--${aspect}`}>
            <span className="yb-tape" aria-hidden="true" />
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={member.name}
                width={480}
                height={600}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span className="yb-photo-placeholder" aria-hidden="true">
                <span className="yb-photo-initials">{initialsOf(member.name)}</span>
                <span className="yb-photo-tag">{profileLabel}</span>
              </span>
            )}
          </div>
        </div>

        <div className="yb-copy-col">
          <div className="yb-meta-row">
            <span className="yb-profile-num">{profileLabel}</span>
            <span className="yb-meta-rule" aria-hidden="true" />
            <span className={`yb-role-badge ${tier === 'founder' || tier === 'lead' ? 'is-accent' : ''}`}>
              {badgeText}
            </span>
          </div>

          <h4 className="yb-name">
            <button
              type="button"
              className="community-member-trigger"
              onClick={() => setSelectedMember(member)}
            >
              {member.name}
            </button>
          </h4>

          {tier === 'founder' && (
            <p className="yb-subrole">Founder · Executive Team</p>
          )}
          {tier === 'lead' && (
            <p className="yb-subrole">Department Lead</p>
          )}

          {member.bio && (
            <p className="yb-caption">
              <EditorialArrow flip={reversed} />
              <span>&ldquo;{member.bio}&rdquo;</span>
            </p>
          )}

          <div className="yb-actions-row">
            {hasSocials && renderSocialLinks(member, 14)}
            <button
              type="button"
              className="yb-explore-btn"
              onClick={() => setSelectedMember(member)}
            >
              <span>Explore profile</span>
              <ArrowRight size={12} strokeWidth={1.7} aria-hidden="true" />
            </button>
            {isAdmin && (
              <label className="community-photo-upload-btn">
                <Camera size={11} strokeWidth={1.7} />
                <span>{member.photoUrl ? 'Change' : 'Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleMemberPhotoUpload(member.id, e)}
                />
              </label>
            )}
          </div>
        </div>
      </article>
    )
  }

  return (
    <main className="page-shell community-page">
      {/* 1. Community Page Hero Section */}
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
                An editorial look at the student builders, leads, and eight creative squads shaping INNOVANTA.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="pj-submit-btn"
                  onClick={() => {
                    document
                      .getElementById('executive-leadership')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                >
                  <span>Meet the team</span>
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
                  <span>ECOSYSTEM TEAMS</span>
                  <strong>{departmentSections.length} Departments</strong>
                </div>

                <div className="comm-badge">
                  <span className="comm-badge-clip" />
                  <span className="comm-badge-slot" />
                  <div className="comm-badge-emblem">
                    <picture>
                      <source srcSet="/assets/innovanta-logo.webp" type="image/webp" />
                      <img src="/assets/innovanta-logo.png" width={450} height={385} alt="" loading="lazy" decoding="async" />
                    </picture>
                  </div>
                  <div className="comm-badge-meta">
                    <strong>INNOVANTA Yearbook</strong>
                    <span>Student Builders · 2026</span>
                  </div>
                  <div className="comm-badge-seal">
                    <span>{uniqueMemberCount} MEMBERS</span>
                    <em>ACTIVE</em>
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
              <span>Innovation</span>
              <span aria-hidden="true">•</span>
              <span>Creative</span>
              <span aria-hidden="true">•</span>
              <span>Operations</span>
            </p>
            <span className="pj-hero-footer-line" aria-hidden="true" />
          </div>
        </div>
      </section>

      <div className="page-content yb-container">
        {membersError && (
          <div className="community-empty-box" role="alert" style={{ marginBottom: 24 }}>
            <p>{membersError}</p>
          </div>
        )}

        {membersLoading && activeMembers.length === 0 ? (
          <div className="skeleton-grid" role="status" aria-label="Loading community directory">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="skeleton-card" aria-hidden="true">
                <div className="skeleton-line is-tall" />
                <div className="skeleton-line is-short" />
                <div className="skeleton-line is-title" />
                <div className="skeleton-line" />
              </div>
            ))}
          </div>
        ) : (
          <div className="yb-canvas">
            {/* 2. Executive Team Editorial Spread */}
            <section
              className="yb-section yb-exec-section"
              id="executive-leadership"
              aria-labelledby="executive-team-heading"
            >
              <header className="yb-section-head">
                <div className="yb-section-title-col">
                  <span className="yb-kicker">ISSUE 01 · EXECUTIVE TEAM</span>
                  <h2 id="executive-team-heading">
                    The people behind <em>the vision.</em>
                  </h2>
                </div>
                <div className="yb-section-note">
                  <span className={`status ${statusClassName(globalRecruitStatus)}`}>
                    {STATUS_LABELS[globalRecruitStatus]}
                  </span>
                </div>
              </header>

              {/* Founder — PROFILE 01 */}
              {primaryLeader && (
                <div className="yb-founder-spread">
                  {renderEditorialProfile(primaryLeader, 1, {
                    tier: 'founder',
                    reversed: false,
                    aspect: 'portrait',
                    delayIndex: 0,
                    designationLabel: 'Founder & Executive Lead',
                  })}
                </div>
              )}

              {/* Staggered Executive Team Composition (PROFILE 02+) */}
              {remainingExecutiveMembers.length > 0 && (
                <div className="yb-exec-stagger">
                  {remainingExecutiveMembers.map((member, idx) =>
                    renderEditorialProfile(member, idx + 2, {
                      tier: 'executive',
                      reversed: idx % 2 === 1,
                      aspect: idx % 3 === 1 ? 'landscape' : 'portrait',
                      delayIndex: idx + 1,
                    }),
                  )}
                </div>
              )}
            </section>

            {/* 3. Departments Overview & Eight Editorial Department Spreads */}
            <section className="yb-departments-wrap" aria-labelledby="departments-overview-heading">
              <header className="yb-section-head yb-depts-intro">
                <div className="yb-section-title-col">
                  <span className="yb-kicker">EIGHT SQUADS · COMMUNITY DIRECTORY</span>
                  <h2 id="departments-overview-heading">
                    Meet the <em>departments.</em>
                  </h2>
                </div>
                <div className="community-inline-links">
                  <Link className="community-quiet-link" to="/projects">
                    Projects <ArrowRight size={13} strokeWidth={1.6} />
                  </Link>
                  <Link className="community-quiet-link" to="/events">
                    Events <ArrowRight size={13} strokeWidth={1.6} />
                  </Link>
                </div>
              </header>

              <div className="yb-departments-list">
                {(() => {
                  const q = memberQuery.trim().toLowerCase()
                  const visibleSections = departmentSections
                    .filter((sec) => selectedPod === 'All' || sec.displayTitle === selectedPod)
                    .map((sec) => {
                      if (!q) return sec
                      const matches = (m: ClubTeamMember) =>
                        `${m.name} ${m.roleTitle} ${m.skills ?? ''} ${m.bio ?? ''} ${sec.displayTitle}`
                          .toLowerCase()
                          .includes(q)
                      const nextHead = sec.head && matches(sec.head) ? sec.head : undefined
                      const nextMembers = sec.members.filter(matches)
                      return {
                        ...sec,
                        head: nextHead,
                        members: nextMembers,
                        totalCount: (nextHead ? 1 : 0) + nextMembers.length,
                      }
                    })
                    .filter((sec) => !q || sec.totalCount > 0)

                  if (visibleSections.length === 0) {
                    return (
                      <div className="empty-state">
                        <Users size={30} strokeWidth={1.5} />
                        <h2>No matching members</h2>
                        <p>No members matched “{memberQuery}”.</p>
                        <button
                          type="button"
                          className="outline-button"
                          onClick={() => {
                            setMemberQuery('')
                            setSelectedPod('All')
                          }}
                        >
                          Clear filters
                        </button>
                      </div>
                    )
                  }

                  return visibleSections.map(({ index, team, displayTitle, Icon, head, members, totalCount }) => {
                  const deptReversed = index % 2 === 0
                  let profileSeq = 1
                  return (
                    <section
                      key={team.id}
                      className="yb-dept-spread"
                      aria-labelledby={`dept-heading-${team.id}`}
                    >
                      <header className="yb-dept-banner">
                        <div className="yb-dept-banner-left">
                          <span className="yb-dept-badge" aria-hidden="true">
                            <Icon size={16} strokeWidth={1.6} />
                          </span>
                          <div>
                            <span className="yb-kicker">
                              DEPARTMENT {String(index).padStart(2, '0')} · {totalCount}{' '}
                              {totalCount === 1 ? 'MEMBER' : 'MEMBERS'}
                            </span>
                            <h3 id={`dept-heading-${team.id}`}>{displayTitle}</h3>
                          </div>
                        </div>
                        <p className="yb-dept-tagline">
                          {DEPARTMENT_TAGLINES[displayTitle] || team.description}
                        </p>
                      </header>

                      <div className="yb-dept-profiles">
                        {head &&
                          renderEditorialProfile(head, profileSeq++, {
                            tier: 'lead',
                            reversed: deptReversed,
                            aspect: 'portrait',
                            delayIndex: 0,
                          })}

                        {members.length > 0 && (
                          <div className="yb-members-flow">
                            {members.map((member, idx) =>
                              renderEditorialProfile(member, profileSeq++, {
                                tier: 'member',
                                reversed: (idx + (deptReversed ? 0 : 1)) % 2 === 1,
                                aspect: idx % 2 === 0 ? 'portrait' : 'landscape',
                                delayIndex: idx + 1,
                              }),
                            )}
                          </div>
                        )}
                      </div>
                    </section>
                  )
                })
                })()}
              </div>
            </section>
          </div>
        )}

        {/* Existing Community Dispatch & General Application CTA */}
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
                  {orderedTeams.map((t) => (
                    <option key={t.id} value={t.title}>
                      {formatDepartmentDisplayName(t.title)}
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
              Interested in building with one of our departments? Submit an application and we&apos;ll connect with you.
            </p>
          </div>
          <a
            className="solid-button"
            href={communitySignupUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Join INNOVANTA <ArrowRight size={16} strokeWidth={1.5} />
          </a>
        </div>

        <section className="community-directory-controls" aria-label="Search members and find your pod">
          <div className="community-search-row">
            <label className="community-search-box">
              <Search size={15} />
              <input
                type="search"
                placeholder="Search members by name, role, or skill..."
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                aria-label="Search community members"
              />
            </label>
            <button
              type="button"
              className={matcherOpen ? 'solid-button' : 'outline-button'}
              onClick={() => setMatcherOpen((prev) => !prev)}
            >
              <Compass size={15} /> {matcherOpen ? 'Close Pod Matcher' : 'Find Your Pod'}
            </button>
          </div>

          {matcherOpen && (
            <div className="community-matcher-card" role="region" aria-label="Find your pod matcher">
              <div className="community-matcher-grid">
                <label>
                  1. What excites you most?
                  <select
                    value={matchFocus}
                    onChange={(e) => setMatchFocus(e.target.value as typeof matchFocus)}
                  >
                    <option value="code">Software, AI &amp; Systems</option>
                    <option value="design">Visuals, Media &amp; Product</option>
                    <option value="people">Community, Events &amp; Storytelling</option>
                    <option value="strategy">Startups, Partnerships &amp; Ops</option>
                  </select>
                </label>
                <label>
                  2. Preferred way to contribute?
                  <select
                    value={matchStyle}
                    onChange={(e) => setMatchStyle(e.target.value as typeof matchStyle)}
                  >
                    <option value="hands-on">Hands-on building</option>
                    <option value="research">Deep research &amp; writing</option>
                    <option value="organizing">Coordinating &amp; leading</option>
                  </select>
                </label>
                <label>
                  3. Main goal this semester?
                  <select
                    value={matchGoal}
                    onChange={(e) => setMatchGoal(e.target.value as typeof matchGoal)}
                  >
                    <option value="ship">Ship a real project</option>
                    <option value="events">Run gatherings &amp; workshops</option>
                    <option value="growth">Grow the club &amp; reach</option>
                  </select>
                </label>
              </div>
              <div className="community-matcher-result">
                <div>
                  <span className="eyebrow">BEST MATCH</span>
                  <strong>{recommendedPod}</strong>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => {
                      setSelectedPod(recommendedPod)
                      setMemberQuery('')
                      document.getElementById('departments-overview-heading')?.scrollIntoView({ behavior: 'smooth' })
                    }}
                  >
                    Filter to this pod
                  </button>
                  <a
                    className="solid-button"
                    href={communitySignupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Apply now <ArrowRight size={14} />
                  </a>
                </div>
              </div>
            </div>
          )}

          <div className="community-pod-pills" role="tablist" aria-label="Filter by department pod">
            <button
              type="button"
              role="tab"
              aria-selected={selectedPod === 'All'}
              className={`notice-filter-pill ${selectedPod === 'All' ? 'is-active' : ''}`}
              onClick={() => setSelectedPod('All')}
            >
              All Pods ({departmentSections.length})
            </button>
            {departmentSections.map((sec) => (
              <button
                key={sec.team.id}
                type="button"
                role="tab"
                aria-selected={selectedPod === sec.displayTitle}
                className={`notice-filter-pill ${selectedPod === sec.displayTitle ? 'is-active' : ''}`}
                onClick={() => setSelectedPod(sec.displayTitle)}
              >
                {sec.displayTitle}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Member Detail Profile Modal */}
      <AnimatePresence>
        {selectedMember && (() => {
          const githubUrl = normalizeMemberProfileUrl(selectedMember.github, 'github')
          const linkedinUrl = normalizeMemberProfileUrl(selectedMember.linkedin, 'linkedin')
          const allRoles = activeMembers.filter(
            (m) => normalizeMatchKey(m.name) === normalizeMatchKey(selectedMember.name),
          )
          const isPrimary = primaryLeader?.id === selectedMember.id

          return (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSelectedMember(null)}
            >
              <motion.div
                className="event-modal member-profile-modal"
                role="dialog"
                aria-modal="true"
                aria-label={`${selectedMember.name} profile`}
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedMember(null)}
                  aria-label="Close member profile"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>

                <div className="member-modal-head">
                  <div className={`community-portrait-ring ${selectedMember.isLeader || isPrimary ? 'is-leader' : ''}`}>
                    {selectedMember.photoUrl ? (
                      <img
                        src={selectedMember.photoUrl}
                        alt={selectedMember.name}
                        width={240}
                        height={240}
                        decoding="async"
                      />
                    ) : (
                      <span className="community-portrait-fallback" aria-hidden="true">
                        {initialsOf(selectedMember.name)}
                      </span>
                    )}
                  </div>
                  <div className="member-modal-identity">
                    <span className="eyebrow">{formatDepartmentDisplayName(selectedMember.team)}</span>
                    <h3>{selectedMember.name}</h3>
                    <div className="member-modal-badges">
                      <span className={`community-role-pill ${selectedMember.isLeader || isPrimary ? 'is-leader' : ''}`}>
                        {isPrimary ? 'Founder & Executive Lead' : selectedMember.roleTitle}
                      </span>
                    </div>
                  </div>
                </div>

                {selectedMember.bio && (
                  <p className="member-modal-caption">&ldquo;{selectedMember.bio}&rdquo;</p>
                )}

                <dl className="member-modal-meta">
                  <div>
                    <dt>Department</dt>
                    <dd>{formatDepartmentDisplayName(selectedMember.team)}</dd>
                  </div>
                  <div>
                    <dt>Official Designation</dt>
                    <dd>{selectedMember.roleTitle}</dd>
                  </div>
                  {allRoles.length > 1 && (
                    <div className="member-modal-wide">
                      <dt>Roles Across INNOVANTA</dt>
                      <dd>
                        {allRoles
                          .map((r) => `${r.roleTitle} (${formatDepartmentDisplayName(r.team)})`)
                          .join(' · ')}
                      </dd>
                    </div>
                  )}
                </dl>

                {(githubUrl || linkedinUrl) && (
                  <div className="member-modal-actions">
                    {githubUrl && (
                      <a
                        href={githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="outline-button"
                      >
                        <GitHubIcon size={15} />
                        Find on GitHub
                        <ExternalLink size={13} strokeWidth={1.6} />
                      </a>
                    )}
                    {linkedinUrl && (
                      <a
                        href={linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="solid-button"
                      >
                        <LinkedInIcon size={15} />
                        Connect on LinkedIn
                        <ExternalLink size={13} strokeWidth={1.6} />
                      </a>
                    )}
                  </div>
                )}
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>
    </main>
  )
}
