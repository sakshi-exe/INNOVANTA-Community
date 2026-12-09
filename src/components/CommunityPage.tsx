import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Camera, Plus } from 'lucide-react'
import { communityDepartments } from '../data/communityDepartments'
import {
  loadTeamMembers,
  loadTeams,
  saveTeamMembers,
  type ClubTeam,
  type ClubTeamMember,
} from '../lib/clubStore'
import {
  fetchCommunityTeams,
  fetchPublicCommunityMembers,
  subscribeToCommunityMembers,
} from '../lib/communityMembers'
import { isSupabaseConfigured } from '../lib/supabase'
import { sanitizeHttpUrl } from '../lib/formSecurity'
import './CommunityPage.css'

const PRIMARY_TEAM_ORDER = [
  'Technology & AI',
  'Innovation & Projects',
  'Events & Community',
  'Media & Creative',
] as const

const DEFAULT_LINKEDIN_URL = 'https://www.linkedin.com/'
const DEFAULT_GITHUB_URL = 'https://github.com/'

const BRANCH_ACCENTS: Record<string, { accent: string; accentLight: string }> = {
  'Technology & AI': { accent: '#D5C4F0', accentLight: '#EAE1F8' },
  'Innovation & Projects': { accent: '#EBCFA3', accentLight: '#F6EAD3' },
  'Events & Community': { accent: '#EBC4BA', accentLight: '#F7E3DD' },
  'Media & Creative': { accent: '#C3D8C0', accentLight: '#E3EEE0' },
}

function sortTeamMembersLeaderFirst(members: ClubTeamMember[]): ClubTeamMember[] {
  return [...members].sort((a, b) => {
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

function getMemberSocialRaw(member: ClubTeamMember, kind: 'linkedin' | 'github'): string | undefined {
  const direct = kind === 'linkedin' ? member.linkedin : member.github
  if (direct?.trim()) return direct
  const extra = member.extraFields?.find((f) => f.label.toLowerCase().includes(kind))
  return extra?.value
}

function normalizeSocialUrl(raw: string | undefined, kind: 'linkedin' | 'github'): string | null {
  const cleaned = (raw ?? '').trim().replace(/^@/, '')
  if (!cleaned) return null
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(cleaned)) {
    return sanitizeHttpUrl(cleaned) ?? null
  }
  if (cleaned.includes('.')) {
    return sanitizeHttpUrl(`https://${cleaned}`) ?? null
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

function AvatarFallback() {
  return (
    <div className="cm-avatar-fallback" aria-hidden="true">
      <svg viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="40" r="22" fill="rgba(43,31,24,.17)" />
        <path
          d="M20 108 C20 82, 38 70, 60 70 C82 70, 100 82, 100 108 Z"
          fill="rgba(43,31,24,.17)"
        />
      </svg>
    </div>
  )
}

function LinkedInIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  )
}

export function CommunityPage({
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
  const supabaseEnabled = isSupabaseConfigured()
  const [teams, setTeams] = useState<ClubTeam[]>(() =>
    supabaseEnabled ? [] : loadTeams(),
  )
  const [teamMembers, setTeamMembers] = useState<ClubTeamMember[]>(() =>
    supabaseEnabled ? [] : loadTeamMembers(),
  )
  const [membersLoading, setMembersLoading] = useState(supabaseEnabled)
  const [membersError, setMembersError] = useState('')
  const [selectedTeamTitle, setSelectedTeamTitle] = useState<string>(PRIMARY_TEAM_ORDER[0])
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const handleMemberPhotoUpload = async (memberId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !isAdmin) return
    try {
      const dataUrl = await resizeMemberPhotoToDataUrl(file)
      setTeamMembers((prev) => {
        const next = prev.map((m) => (m.id === memberId ? { ...m, photoUrl: dataUrl } : m))
        saveTeamMembers(next)
        return next
      })
    } catch {
      // ignore invalid file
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

    return () => {
      active = false
      unsubscribe()
    }
  }, [supabaseEnabled])

  const activeMembers = teamMembers.filter((m) => m.status !== 'Alumni')

  // Order the 4 primary branches first
  const orderedTeams: ClubTeam[] = (() => {
    const byTitle = new Map<string, ClubTeam>()
    for (const t of teams) {
      byTitle.set(t.title, t)
    }
    const result: ClubTeam[] = []
    for (const title of PRIMARY_TEAM_ORDER) {
      const existing = byTitle.get(title)
      const fallbackDesc =
        communityDepartments.find((d) => d.title === title)?.description ?? ''
      result.push(
        existing
          ? { ...existing, description: existing.description || fallbackDesc }
          : { id: `team-${title}`, title, description: fallbackDesc },
      )
      byTitle.delete(title)
    }
    return result
  })()

  const activeIndex = Math.max(
    0,
    orderedTeams.findIndex((t) => t.title === selectedTeamTitle),
  )
  const selectedTeam = orderedTeams[activeIndex] ?? orderedTeams[0]
  const branchNumber = String(activeIndex + 1).padStart(2, '0')
  const totalBranches = String(orderedTeams.length).padStart(2, '0')
  const accentPair = BRANCH_ACCENTS[selectedTeam?.title ?? 'Technology & AI'] ?? {
    accent: '#D5C4F0',
    accentLight: '#EAE1F8',
  }

  const selectedMembers = selectedTeam
    ? sortTeamMembersLeaderFirst(activeMembers.filter((m) => m.team === selectedTeam.title))
    : []
  const leaders = selectedMembers.filter((m) => m.isLeader)
  const regularMembers = selectedMembers.filter((m) => !m.isLeader)

  const selectTabAtIndex = (idx: number) => {
    const target = orderedTeams[idx]
    if (!target) return
    setSelectedTeamTitle(target.title)
    const btn = tabRefs.current[idx]
    if (btn) {
      btn.focus()
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
  }

  const handleTabKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      selectTabAtIndex((index + 1) % orderedTeams.length)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      selectTabAtIndex((index - 1 + orderedTeams.length) % orderedTeams.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      selectTabAtIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      selectTabAtIndex(orderedTeams.length - 1)
    }
  }

  const pageStyle = {
    '--accent': accentPair.accent,
    '--accent-light': accentPair.accentLight,
  } as CSSProperties

  return (
    <section className="cm-page" style={pageStyle} aria-labelledby="cm-main-heading">
      <div className="cm-inner">
        <p className="cm-eyebrow">Innovanta community</p>
        <h1 id="cm-main-heading" className="cm-heading">
          Meet the teams
        </h1>

        {/* Four Pill Tabs */}
        <div className="cm-tabs" role="tablist" aria-label="Community branches">
          {orderedTeams.map((team, idx) => {
            const isActive = selectedTeam?.title === team.title
            const indexLabel = String(idx + 1).padStart(2, '0')
            return (
              <button
                key={team.id}
                ref={(el) => {
                  tabRefs.current[idx] = el
                }}
                id={`cm-tab-${idx}`}
                type="button"
                role="tab"
                tabIndex={isActive ? 0 : -1}
                aria-selected={isActive}
                aria-controls={`cm-panel-${idx}`}
                className={`cm-tab${isActive ? ' is-active' : ''}`}
                onClick={() => selectTabAtIndex(idx)}
                onKeyDown={(e) => handleTabKeyDown(idx, e)}
              >
                <span className="cm-tab-index">{indexLabel}</span>
                <span>{team.title}</span>
              </button>
            )
          })}
        </div>

        {membersError ? (
          <div className="cm-status-box" role="alert">
            {membersError}
          </div>
        ) : membersLoading ? (
          <div className="cm-status-box" role="status">
            Loading community teams and members…
          </div>
        ) : selectedTeam ? (
          <div
            key={selectedTeam.title}
            id={`cm-panel-${activeIndex}`}
            role="tabpanel"
            aria-labelledby={`cm-tab-${activeIndex}`}
            className="cm-panel"
          >
            {/* Branch Header */}
            <header className="cm-branch-header">
              <div>
                <span className="cm-branch-kicker">
                  BRANCH {branchNumber} / {totalBranches}
                </span>
                <h2 className="cm-branch-title">{selectedTeam.title}</h2>
              </div>
              <div>
                {selectedTeam.description && (
                  <p className="cm-branch-desc">{selectedTeam.description}</p>
                )}
                <p className="cm-branch-count">
                  {leaders.length} {leaders.length === 1 ? 'LEADER' : 'LEADERS'} ·{' '}
                  {regularMembers.length} {regularMembers.length === 1 ? 'MEMBER' : 'MEMBERS'}
                </p>
              </div>
            </header>

            {/* Main 2-column area: Leader Card + Members Grid */}
            <div className="cm-main-grid">
              {/* Left: Leader Card */}
              <div className="cm-leader-col">
                {leaders.map((leader) => {
                  const linkedinUrl =
                    normalizeSocialUrl(getMemberSocialRaw(leader, 'linkedin'), 'linkedin') ??
                    DEFAULT_LINKEDIN_URL
                  const githubUrl =
                    normalizeSocialUrl(getMemberSocialRaw(leader, 'github'), 'github') ??
                    DEFAULT_GITHUB_URL
                  const roleText = leader.leadershipRole || leader.roleTitle || 'Team Leader'

                  return (
                    <article key={leader.id} className="cm-leader-card">
                      <div className="cm-leader-portrait-wrap">
                        <div className="cm-leader-offset" aria-hidden="true" />
                        <div className="cm-leader-frame">
                          {leader.photoUrl ? (
                            <img
                              src={leader.photoUrl}
                              alt={`${leader.name}, ${roleText}`}
                              width={250}
                              height={310}
                              loading="lazy"
                            />
                          ) : (
                            <AvatarFallback />
                          )}
                        </div>
                      </div>

                      <div className="cm-leader-info">
                        <span className="cm-leader-badge">TEAM LEADER</span>
                        <h3 className="cm-leader-name">{leader.name}</h3>
                        <p className="cm-leader-role">Leads {selectedTeam.title}</p>
                        {leader.bio && <p className="cm-leader-bio">{leader.bio}</p>}

                        {(linkedinUrl || githubUrl) && (
                          <div className="cm-leader-links">
                            {linkedinUrl && (
                              <a
                                href={linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cm-leader-link"
                                aria-label={`${leader.name} on LinkedIn`}
                              >
                                <span>LinkedIn</span>
                                <ArrowUpRight size={15} strokeWidth={1.8} aria-hidden="true" />
                              </a>
                            )}
                            {githubUrl && (
                              <a
                                href={githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cm-leader-link"
                                aria-label={`${leader.name} on GitHub`}
                              >
                                <span>GitHub</span>
                                <ArrowUpRight size={15} strokeWidth={1.8} aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        )}

                        {isAdmin && (
                          <label className="cm-admin-upload">
                            <Camera size={12} strokeWidth={1.7} />
                            <span>{leader.photoUrl ? 'Change photo' : 'Add photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleMemberPhotoUpload(leader.id, e)}
                            />
                          </label>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>

              {/* Right: THE TEAM + 3-column grid */}
              <div>
                <div className="cm-team-label-row">
                  <span className="cm-team-label">THE TEAM</span>
                  <span className="cm-team-line" aria-hidden="true" />
                </div>

                <div className="cm-members-grid">
                  {regularMembers.map((member) => {
                    const linkedinUrl =
                      normalizeSocialUrl(getMemberSocialRaw(member, 'linkedin'), 'linkedin') ??
                      DEFAULT_LINKEDIN_URL
                    const githubUrl =
                      normalizeSocialUrl(getMemberSocialRaw(member, 'github'), 'github') ??
                      DEFAULT_GITHUB_URL
                    const roleText = member.roleTitle || 'Member'

                    return (
                      <article key={member.id} className="cm-member-card">
                        <div className="cm-member-frame-wrap">
                          <div className="cm-member-offset" aria-hidden="true" />
                          <div className="cm-member-frame">
                            {member.photoUrl ? (
                              <img
                                src={member.photoUrl}
                                alt={`${member.name}, ${roleText}`}
                                width={220}
                                height={250}
                                loading="lazy"
                              />
                            ) : (
                              <AvatarFallback />
                            )}

                            <div className="cm-member-socials">
                              <a
                                href={linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cm-member-social-link"
                                aria-label={`${member.name} on LinkedIn`}
                              >
                                <LinkedInIcon />
                              </a>
                              <a
                                href={githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cm-member-social-link"
                                aria-label={`${member.name} on GitHub`}
                              >
                                <GitHubIcon />
                              </a>
                            </div>
                          </div>
                        </div>

                        <div className="cm-member-meta">
                          <h3 className="cm-member-name">{member.name}</h3>
                          <p className="cm-member-branch">{selectedTeam.title}</p>

                          {isAdmin && (
                            <label className="cm-admin-upload">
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
                  })}

                  {regularMembers.length < 6 && (
                    <Link
                      to="/signup"
                      className="cm-join-card"
                      aria-label={`Join ${selectedTeam.title}`}
                    >
                      <div className="cm-join-frame">
                        <span className="cm-join-plus" aria-hidden="true">
                          <Plus size={18} strokeWidth={1.6} />
                        </span>
                        <span className="cm-join-title">Join this team</span>
                        <span className="cm-join-sub">APPLICATIONS OPEN</span>
                      </div>
                      <div className="cm-member-meta">
                        <span className="cm-member-name">Your name here</span>
                        <p className="cm-member-branch">OPEN SEAT</p>
                      </div>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
