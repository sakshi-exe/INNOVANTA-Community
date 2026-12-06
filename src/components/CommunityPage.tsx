import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Mail,
  Search,
} from 'lucide-react'
import {
  buildOfficialRoleFormUrl,
  resolveRoleRecruitmentStatus,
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
} from '../lib/communityMembers'
import { isSupabaseConfigured } from '../lib/supabase'

const POD_SKILLS: Record<string, string[]> = {
  'Technology & AI': ['TypeScript / Python', 'LLM & Agent Workflows', 'Full-Stack Prototyping'],
  'Innovation & Projects': ['Product Scoping', 'Rapid Prototyping', 'Cross-Team Collaboration'],
  'Research & Knowledge': ['Paper Breakdowns', 'Technical Writing', 'Experimental Evaluation'],
  'Entrepreneurship & Startup': ['Problem Discovery', 'User Interviews', 'MVP Validation'],
  'Events & Community': ['Event Curation', 'Speaker Outreach', 'Member Onboarding'],
  'Media & Creative': ['Visual Design', 'Photography & Reels', 'Editorial Storytelling'],
  'Partnerships & Outreach': ['Campus & Industry Relations', 'Sponsorships', 'Community Growth'],
  'Marketing & Communications': ['Copywriting', 'Campaign Strategy', 'Social Distribution'],
  'HR / People & Culture': ['Member Onboarding', 'Team Culture', 'Cross-Pod Coordination'],
  'Operations & Administration': ['Venue & Logistics', 'Check-In Ops', 'Budget Tracking'],
}

const STATUS_LABELS: Record<RoleRecruitmentStatus, string> = {
  open: 'Recruiting',
  upcoming: 'Coming Soon',
  closed: 'Not Recruiting',
}

const PAGE_SIZE = 24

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

export function CommunityPage({
  PageTitle,
}: {
  PageTitle: React.ComponentType<{
    eyebrow: string
    script?: string
    title: string
    intro: string
    children?: React.ReactNode
  }>
}) {
  const communitySignupUrl =
    'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform?usp=header'

  const supabaseEnabled = isSupabaseConfigured()
  const recruitment = loadRecruitmentConfig()
  const broadcast = loadClubBroadcast()
  const [teams, setTeams] = useState<ClubTeam[]>(() =>
    supabaseEnabled ? [] : loadTeams(),
  )
  const [teamMembers, setTeamMembers] = useState<ClubTeamMember[]>(() =>
    supabaseEnabled ? [] : loadTeamMembers(),
  )
  const [membersLoading, setMembersLoading] = useState(supabaseEnabled)
  const [membersError, setMembersError] = useState('')
  const openRoles = loadOpenRoles()
  const upcoming = loadUpcomingEvents()
  const nextOpenEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]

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

  const [selectedPod, setSelectedPod] = useState<string>(() => loadTeams()[0]?.title ?? 'Technology & AI')
  const [teamQuery, setTeamQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All' | RoleRecruitmentStatus>('All')

  const [newsEmail, setNewsEmail] = useState('')
  const [newsInterest, setNewsInterest] = useState<string>('All Teams')
  const [newsDone, setNewsDone] = useState(false)

  const filteredMembers = activeMembers.filter((member) => {
    if (memberDeptFilter !== 'All Teams' && member.team !== memberDeptFilter) {
      return false
    }
    const q = memberQuery.trim().toLowerCase()
    if (!q) return true
    const extraText = (member.extraFields ?? []).map((f) => `${f.label} ${f.value}`).join(' ')
    const leaderText = member.isLeader ? `leader team leader ${member.leadershipRole ?? ''}` : ''
    return `${member.name} ${member.roleTitle} ${member.team} ${leaderText} ${member.skills ?? ''} ${member.cohort ?? ''} ${member.email} ${extraText}`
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

  const getPodStatus = (deptTitle: string): RoleRecruitmentStatus => {
    const podRoles = openRoles.filter((r) => r.department === deptTitle)
    const isPodEnabled = recruitment.openDepartments.includes(deptTitle)
    const effectiveGlobal =
      recruitment.state === 'closed' || !isPodEnabled ? 'closed' : recruitment.state
    if (podRoles.length === 0) {
      return effectiveGlobal === 'open' ? 'open' : effectiveGlobal === 'pending' ? 'upcoming' : 'closed'
    }
    const statuses = podRoles.map((r) => resolveRoleRecruitmentStatus(r, effectiveGlobal))
    if (statuses.includes('open')) return 'open'
    if (statuses.includes('upcoming')) return 'upcoming'
    return 'closed'
  }

  const filteredDepartments = managedTeams.filter((dept) => {
    const podStatus = getPodStatus(dept.title)
    if (statusFilter !== 'All' && podStatus !== statusFilter) return false
    const q = teamQuery.trim().toLowerCase()
    if (!q) return true
    const skills = (POD_SKILLS[dept.title] ?? []).join(' ')
    const roleText = openRoles
      .filter((r) => r.department === dept.title)
      .map((r) => `${r.roleTitle} ${r.skills} ${r.description}`)
      .join(' ')
    return `${dept.title} ${dept.description} ${skills} ${roleText}`.toLowerCase().includes(q)
  })

  const selectedDept =
    filteredDepartments.find((d) => d.title === selectedPod) ??
    filteredDepartments[0] ??
    managedTeams[0] ?? {
      id: 'fallback',
      title: 'Technology & AI',
      description: '',
    }
  const selectedDeptMembers = sortTeamMembersLeaderFirst(
    activeMembers.filter((m) => m.team === selectedDept.title),
  )
  const selectedDeptRoles = openRoles.filter((r) => r.department === selectedDept.title)
  const selectedDeptStatus = getPodStatus(selectedDept.title)

  const globalRecruitStatus: RoleRecruitmentStatus =
    recruitment.state === 'open' ? 'open' : recruitment.state === 'closed' ? 'closed' : 'upcoming'

  const handleNewsletterSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newsEmail.trim()) return
    addNewsletterSubscriber(newsEmail, newsInterest)
    setNewsEmail('')
    setNewsDone(true)
  }

  return (
    <div className="community-page">
      <PageTitle
        eyebrow="INNOVANTA Community"
        title="Teams & people building together"
        intro="Explore INNOVANTA's teams, meet each Team Leader and their members, and apply to join."
      >
        {/* 1. Team-Wise Community Directory */}
        <section className="community-section" aria-label="INNOVANTA Community Teams">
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
                  const leaderCount = members.filter((m) => m.isLeader).length
                  return (
                    <section key={team.id} className="community-team-group" aria-label={team.title}>
                      <div className="community-team-group-head">
                        <div>
                          <h3>{team.title}</h3>
                          {team.description && (
                            <p className="community-team-group-desc">{team.description}</p>
                          )}
                        </div>
                        <span className="community-team-group-count">
                          {leaderCount > 0
                            ? `${leaderCount} ${leaderCount === 1 ? 'Leader' : 'Leaders'} · ${members.length - leaderCount} ${members.length - leaderCount === 1 ? 'Member' : 'Members'}`
                            : `${members.length} ${members.length === 1 ? 'Member' : 'Members'}`}
                        </span>
                      </div>

                      {members.length === 0 ? (
                        <div className="community-empty-box">
                          <p>No members assigned to {team.title} yet.</p>
                        </div>
                      ) : (
                        <div className="community-members-grid">
                          {members.map((member) => (
                            <article
                              key={member.id}
                              className={`community-member-card ${member.isLeader ? 'is-leader' : ''}`}
                            >
                              <div className="community-member-header">
                                <span className="community-avatar" aria-hidden="true">
                                  {member.name.slice(0, 1).toUpperCase()}
                                </span>
                                <div className="community-member-identity">
                                  <div className="community-member-name-row">
                                    <h4>{member.name}</h4>
                                    {member.isLeader && (
                                      <span className="community-leader-tag">
                                        {member.leadershipRole || 'Team Leader'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="community-member-role">{member.roleTitle}</p>
                                </div>
                              </div>

                              {(member.cohort || member.status === 'Onboarding') && (
                                <div className="community-member-meta">
                                  {member.cohort && <span>{member.cohort}</span>}
                                  {member.status === 'Onboarding' && <span>Onboarding</span>}
                                </div>
                              )}

                              {member.bio && <p className="community-member-bio">{member.bio}</p>}

                              {(member.skills ||
                                member.email ||
                                member.phone ||
                                member.linkedin ||
                                (member.extraFields && member.extraFields.length > 0)) && (
                                <dl className="community-member-details">
                                  {member.skills && (
                                    <div>
                                      <dt>Focus</dt>
                                      <dd>{member.skills}</dd>
                                    </div>
                                  )}
                                  {member.email && (
                                    <div>
                                      <dt>Email</dt>
                                      <dd>{member.email}</dd>
                                    </div>
                                  )}
                                  {member.phone && (
                                    <div>
                                      <dt>Contact</dt>
                                      <dd>{member.phone}</dd>
                                    </div>
                                  )}
                                  {member.extraFields?.map((field) => (
                                    <div key={`${member.id}-${field.label}`}>
                                      <dt>{field.label}</dt>
                                      <dd>{field.value}</dd>
                                    </div>
                                  ))}
                                  {member.linkedin && (
                                    <div>
                                      <dt>Profile</dt>
                                      <dd>
                                        <a
                                          className="community-member-link"
                                          href={member.linkedin}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                        >
                                          View profile <ExternalLink size={12} strokeWidth={1.6} />
                                        </a>
                                      </dd>
                                    </div>
                                  )}
                                </dl>
                              )}
                            </article>
                          ))}
                        </div>
                      )}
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

        {/* 2. Teams & Open Positions */}
        <section className="community-section" aria-label="Teams and open roles">
          <div className="community-section-head">
            <div>
              <span className="community-kicker">OPEN ROLES</span>
              <h2>Departments &amp; Recruitment</h2>
              <p className="community-subtitle">
                Select any team to inspect its roster, focus areas, and open application window.
              </p>
            </div>
          </div>

          <div className="community-toolbar" aria-label="Search and filter teams">
            <div className="community-search-input">
              <Search size={15} strokeWidth={1.6} />
              <input
                type="search"
                aria-label="Search teams, roles, or skills"
                placeholder="Search teams, roles, or skills..."
                value={teamQuery}
                onChange={(e) => setTeamQuery(e.target.value)}
              />
            </div>
            <div className="filter-row" style={{ margin: 0 }}>
              {(
                [
                  ['All', 'All'],
                  ['open', STATUS_LABELS.open],
                  ['upcoming', STATUS_LABELS.upcoming],
                  ['closed', STATUS_LABELS.closed],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={statusFilter === value ? 'active' : ''}
                  onClick={() => setStatusFilter(value)}
                >
                  <span className="filter-label">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {filteredDepartments.length === 0 ? (
            <div className="community-empty-box">
              <p>
                No teams match “{teamQuery || (statusFilter !== 'All' ? STATUS_LABELS[statusFilter] : '')}”.
              </p>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  setTeamQuery('')
                  setStatusFilter('All')
                }}
              >
                Reset search
              </button>
            </div>
          ) : (
            <div className="community-selector-grid" role="tablist" aria-label="Select a team">
              {filteredDepartments.map(({ id, title }) => {
                const podStatus = getPodStatus(title)
                const isSelected = selectedDept.title === title
                return (
                  <button
                    type="button"
                    key={id}
                    role="tab"
                    aria-selected={isSelected}
                    className={`community-team-tile ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedPod(title)}
                  >
                    <strong>{title}</strong>
                    <span className={`community-status-dot is-${podStatus}`}>
                      <i aria-hidden="true" />
                      {STATUS_LABELS[podStatus]}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Selected Team Details */}
          <section id="team-panel" className="community-focus-panel" aria-label={selectedDept.title}>
            <div className="community-focus-head">
              <div className="community-focus-overview">
                <span className="community-kicker">SELECTED TEAM</span>
                <h3>{selectedDept.title}</h3>
                {selectedDept.description && (
                  <p className="community-focus-desc">{selectedDept.description}</p>
                )}
                {(POD_SKILLS[selectedDept.title] ?? []).length > 0 && (
                  <div className="community-skill-tags">
                    {(POD_SKILLS[selectedDept.title] ?? []).map((skill) => (
                      <span key={skill} className="community-skill-chip">
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span className={`status ${statusClassName(selectedDeptStatus)}`}>
                {STATUS_LABELS[selectedDeptStatus]}
              </span>
            </div>

            <div className="community-focus-grid">
              {/* Left: Team Leader first, then Members */}
              <div className="community-focus-col">
                <div className="community-col-head">
                  <span className="community-kicker">TEAM ROSTER</span>
                  <span className="community-count-text">{selectedDeptMembers.length}</span>
                </div>
                {selectedDeptMembers.length === 0 ? (
                  <p className="community-muted-copy">
                    No members assigned to this team yet.
                  </p>
                ) : (
                  <ul className="community-roster-list">
                    {selectedDeptMembers.map((member) => (
                      <li
                        key={member.id}
                        className={`community-roster-row ${member.isLeader ? 'is-leader' : ''}`}
                      >
                        <span className="community-avatar is-sm" aria-hidden="true">
                          {member.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="community-roster-info">
                          <div className="community-member-name-row">
                            <strong>{member.name}</strong>
                            {member.isLeader && (
                              <span className="community-leader-tag">
                                {member.leadershipRole || 'Team Leader'}
                              </span>
                            )}
                          </div>
                          <small>
                            {member.roleTitle}
                            {member.email ? ` · ${member.email}` : ''}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Right: Available Positions & Application */}
              <div className="community-focus-col">
                <div className="community-col-head">
                  <span className="community-kicker">OPEN POSITIONS</span>
                  <span className="community-count-text">{selectedDeptRoles.length}</span>
                </div>
                {selectedDeptRoles.length === 0 ? (
                  <p className="community-muted-copy">No open role posted for this team right now.</p>
                ) : (
                  selectedDeptRoles.map((role) => {
                    const effectiveGlobal =
                      recruitment.state === 'closed' ||
                      !recruitment.openDepartments.includes(selectedDept.title)
                        ? 'closed'
                        : recruitment.state
                    const roleStatus = resolveRoleRecruitmentStatus(role, effectiveGlobal)
                    const officialFormHref =
                      role.applyUrl ||
                      buildOfficialRoleFormUrl(role.department, role.roleTitle) ||
                      communitySignupUrl

                    return (
                      <div key={role.id} className="community-role-block">
                        <div className="community-role-head">
                          <h4>{role.roleTitle}</h4>
                          <span className={`status ${statusClassName(roleStatus)}`}>
                            {STATUS_LABELS[roleStatus]}
                          </span>
                        </div>
                        <p className="community-role-desc">{role.description}</p>
                        <dl className="community-role-meta">
                          <div>
                            <dt>Eligibility &amp; Skills</dt>
                            <dd>{role.skills}</dd>
                          </div>
                          <div>
                            <dt>Application Window</dt>
                            <dd>{role.deadline}</dd>
                          </div>
                        </dl>
                        {roleStatus === 'open' && (
                          <a
                            className="solid-button"
                            href={officialFormHref}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Apply via Official Form <ArrowRight size={15} strokeWidth={1.5} />
                          </a>
                        )}
                        {roleStatus === 'upcoming' && (
                          <div className="community-role-notice">
                            <span>Applications open next cycle — subscribe below for launch updates.</span>
                            <a className="outline-button" href="#community-dispatch">
                              Get notified <ArrowRight size={14} strokeWidth={1.5} />
                            </a>
                          </div>
                        )}
                        {roleStatus === 'closed' && (
                          <div className="community-role-notice is-closed" role="status">
                            <span>
                              Applications for this cycle are closed. Expired forms no longer accept submissions.
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </section>
        </section>

        {/* 3. Community Updates & General Application */}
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
      </PageTitle>
    </div>
  )
}
