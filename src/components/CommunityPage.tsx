import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  FolderGit2,
  Mail,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  buildOfficialRoleFormUrl,
  communityDepartments,
  resolveRoleRecruitmentStatus,
  type RoleRecruitmentStatus,
} from '../data/communityDepartments'
import {
  addNewsletterSubscriber,
  loadClubBroadcast,
  loadOpenRoles,
  loadProjects,
  loadRecruitmentConfig,
  loadTeamMembers,
  loadUpcomingEvents,
} from '../lib/clubStore'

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

const JOURNEY_STEPS = [
  { step: '01', title: 'Attend a gathering', to: '/events', cta: 'Events' },
  { step: '02', title: 'Join or pitch a build', to: '/projects', cta: 'Projects' },
  { step: '03', title: 'Apply to a team above', to: '#team-panel', cta: 'Apply' },
]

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

  const recruitment = loadRecruitmentConfig()
  const broadcast = loadClubBroadcast()
  const teamMembers = loadTeamMembers()
  const openRoles = loadOpenRoles()
  const activeMembers = teamMembers.filter((m) => m.status !== 'Alumni')
  const projects = loadProjects()
  const upcoming = loadUpcomingEvents()
  const nextOpenEvent = upcoming.find((e) => e.status === 'OPEN') ?? upcoming[0]

  const [selectedPod, setSelectedPod] = useState<string>(communityDepartments[0].title)
  const [teamQuery, setTeamQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Upcoming' | 'Closed'>('All')
  const [newsEmail, setNewsEmail] = useState('')
  const [newsInterest, setNewsInterest] = useState<string>('All Teams')
  const [newsDone, setNewsDone] = useState(false)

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

  const filteredDepartments = communityDepartments.filter((dept) => {
    const podStatus = getPodStatus(dept.title)
    if (statusFilter === 'Open' && podStatus !== 'open') return false
    if (statusFilter === 'Upcoming' && podStatus !== 'upcoming') return false
    if (statusFilter === 'Closed' && podStatus !== 'closed') return false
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
    communityDepartments[0]
  const selectedPodMembers = activeMembers.filter((m) => m.team === selectedDept.title)
  const selectedPodLeaders = selectedPodMembers.filter((m) => m.isLeader)
  const selectedPodRoles = openRoles.filter((r) => r.department === selectedDept.title)
  const selectedPodStatus = getPodStatus(selectedDept.title)

  const handleNewsletterSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newsEmail.trim()) return
    addNewsletterSubscriber(newsEmail, newsInterest)
    setNewsEmail('')
    setNewsDone(true)
  }

  return (
    <PageTitle
      eyebrow="Join INNOVANTA · Teams & Recruitment"
      script="There is a place for you here"
      title="Bring your curiosity, build with others"
      intro="Select a team below to view its focus, pod leaders, open role details, and application link."
    >
      {/* Compact Live Ecosystem Strip */}
      <section className="community-pulse-strip" aria-label="Community snapshot">
        <div className="community-pulse-item">
          <Compass size={15} strokeWidth={1.5} />
          <strong>{communityDepartments.length}</strong>
          <span>Teams</span>
        </div>
        <div className="community-pulse-item">
          <Users size={15} strokeWidth={1.5} />
          <strong>{activeMembers.length}</strong>
          <span>Active Members</span>
        </div>
        <div className="community-pulse-item">
          <FolderGit2 size={15} strokeWidth={1.5} />
          <strong>{projects.length}</strong>
          <span>Projects</span>
        </div>
        <div className="community-pulse-item">
          <CalendarDays size={15} strokeWidth={1.5} />
          <strong>{upcoming.length}</strong>
          <span>Upcoming Events</span>
        </div>
      </section>

      {/* Search & Status Filter Bar */}
      <section className="community-search-bar" aria-label="Search and filter teams">
        <div className="community-search-input">
          <Search size={16} strokeWidth={1.5} />
          <input
            type="search"
            aria-label="Search teams, roles, or skills"
            placeholder="Search teams, roles, or skills (e.g. AI, Media, Python)..."
            value={teamQuery}
            onChange={(e) => setTeamQuery(e.target.value)}
          />
        </div>
        <div className="filter-row" style={{ margin: 0 }}>
          {(['All', 'Open', 'Upcoming', 'Closed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={statusFilter === s ? 'active' : ''}
              onClick={() => setStatusFilter(s)}
            >
              <span className="filter-label">{s}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Compact 10-Team Selector */}
      {filteredDepartments.length === 0 ? (
        <div className="empty-state" style={{ marginBottom: 20 }}>
          <Search size={28} strokeWidth={1.5} />
          <h2>No teams match “{teamQuery || statusFilter}”</h2>
          <p>Try clearing your search or switching the recruitment filter back to All.</p>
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
        <section className="community-selector-grid" aria-label="Select a team">
          {filteredDepartments.map(({ icon: Icon, title }) => {
            const origIndex = communityDepartments.findIndex((d) => d.title === title)
            const podStatus = getPodStatus(title)
            const isSelected = selectedDept.title === title
            return (
              <button
                type="button"
                key={title}
                className={`community-team-tile ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setSelectedPod(title)}
                aria-pressed={isSelected}
              >
                <div className="community-tile-top">
                  <span className="community-tile-icon">
                    <Icon size={17} strokeWidth={1.6} />
                  </span>
                  <span className="community-tile-index">
                    {origIndex + 1 < 10 ? `0${origIndex + 1}` : origIndex + 1}
                  </span>
                </div>
                <strong>{title}</strong>
                <span className={`status ${podStatus === 'open' ? 'open' : podStatus === 'upcoming' ? 'progress' : 'closed'}`}>
                  {podStatus === 'open' ? 'Open' : podStatus === 'upcoming' ? 'Upcoming' : 'Closed'}
                </span>
              </button>
            )
          })}
        </section>
      )}

      {/* Single Focused Team Panel (Info + Leaders/Members + Open Role & Apply) */}
      <section id="team-panel" className="community-focus-panel" aria-label={selectedDept.title}>
        <div className="community-focus-head">
          <div>
            <span className="eyebrow">SELECTED TEAM · SECTION 6.1 RECRUITMENT</span>
            <h2>{selectedDept.title}</h2>
            <p className="past-description">{selectedDept.description}</p>
            <div className="community-skill-tags">
              {(POD_SKILLS[selectedDept.title] ?? []).map((skill) => (
                <span key={skill} className="format-chip">{skill}</span>
              ))}
            </div>
          </div>
          <span className={`status ${selectedPodStatus === 'open' ? 'open' : selectedPodStatus === 'upcoming' ? 'progress' : 'closed'}`}>
            {selectedPodStatus === 'open'
              ? 'Open Recruitment'
              : selectedPodStatus === 'upcoming'
                ? 'Upcoming Cycle'
                : 'Closed'}
          </span>
        </div>

        <div className="community-focus-grid">
          {/* Left: Team Leaders & Members for ONLY this team */}
          <div className="community-focus-box">
            <span className="eyebrow">TEAM LEADERS &amp; MEMBERS ({selectedPodMembers.length})</span>
            {selectedPodMembers.length === 0 ? (
              <p className="studio-muted">
                No members listed yet — pod roster updates in Admin Studio appear here automatically.
              </p>
            ) : (
              <div className="community-mini-roster">
                {selectedPodMembers.map((member) => (
                  <div key={member.id} className="community-mini-member">
                    <span className="community-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <strong>
                        {member.name}{' '}
                        {member.isLeader && (
                          <span className="status open" style={{ marginLeft: 6 }}>
                            <ShieldCheck size={11} /> Leader
                          </span>
                        )}
                      </strong>
                      <small>{member.roleTitle}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {selectedPodLeaders.length === 0 && selectedPodMembers.length > 0 && (
              <small className="community-lead-hint">Pod leadership currently open.</small>
            )}
          </div>

          {/* Right: Open Role & Application for ONLY this team */}
          <div className="community-focus-box">
            <span className="eyebrow">OPEN POSITION &amp; APPLICATION</span>
            {selectedPodRoles.length === 0 ? (
              <p className="studio-muted">No specific role posted for this team right now.</p>
            ) : (
              selectedPodRoles.map((role) => {
                const effectiveGlobal =
                  recruitment.state === 'closed' || !recruitment.openDepartments.includes(selectedDept.title)
                    ? 'closed'
                    : recruitment.state
                const roleStatus = resolveRoleRecruitmentStatus(role, effectiveGlobal)
                const officialFormHref =
                  role.applyUrl || buildOfficialRoleFormUrl(role.department, role.roleTitle) || communitySignupUrl

                return (
                  <div key={role.id} className="community-role-compact">
                    <div className="community-role-head">
                      <h3>{role.roleTitle}</h3>
                      <span
                        className={`status ${roleStatus === 'open' ? 'open' : roleStatus === 'upcoming' ? 'progress' : 'closed'}`}
                      >
                        {roleStatus === 'open' ? 'Open' : roleStatus === 'upcoming' ? 'Upcoming' : 'Closed'}
                      </span>
                    </div>
                    <p>{role.description}</p>
                    <div className="community-role-meta">
                      <div>
                        <span className="eyebrow">Eligibility &amp; Skills</span>
                        <small>{role.skills}</small>
                      </div>
                      <div>
                        <span className="eyebrow">Application Window</span>
                        <small>{role.deadline}</small>
                      </div>
                    </div>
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
                        <span>Applications open next cycle — join Community Dispatch below for launch alerts.</span>
                        <a className="outline-button" href="#community-dispatch">
                          Get notified <ArrowRight size={14} strokeWidth={1.5} />
                        </a>
                      </div>
                    )}
                    {roleStatus === 'closed' && (
                      <div className="community-role-notice is-closed" role="status">
                        <span>
                          Applications for this cycle are closed. Expired forms are archived and no longer accept submissions.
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

      {/* Compact 3-Step Journey Strip */}
      <section className="community-journey-strip" aria-label="How to get involved">
        {JOURNEY_STEPS.map((item) => (
          <div key={item.step} className="community-journey-pill">
            <span className="community-tile-index">{item.step}</span>
            <strong>{item.title}</strong>
            {item.to.startsWith('#') ? (
              <a className="text-link" href={item.to}>{item.cta} <ArrowRight size={13} /></a>
            ) : (
              <Link className="text-link" to={item.to}>{item.cta} <ArrowRight size={13} /></Link>
            )}
          </div>
        ))}
      </section>

      {/* Newsletter & Community Updates */}
      <section id="community-dispatch" className="community-newsletter-card" aria-label="Community updates and newsletter">
        <div className="community-newsletter-info">
          <span className="eyebrow">NEWSLETTER &amp; COMMUNITY UPDATES</span>
          <h3>Stay in the loop with INNOVANTA</h3>
          <p className="past-description">
            {broadcast.active
              ? `${broadcast.headline} — ${broadcast.message}`
              : nextOpenEvent
                ? `Next up: ${nextOpenEvent.name} (${nextOpenEvent.date}). Get updates on upcoming gatherings, open pods, and new projects.`
                : 'Get updates on upcoming gatherings, open pods, and new community projects.'}
          </p>
        </div>

        {newsDone ? (
          <div className="community-newsletter-done">
            <CheckCircle2 size={20} strokeWidth={1.6} />
            <div>
              <strong>Subscribed to community updates</strong>
              <small>We’ll keep you posted on {newsInterest} news and events.</small>
            </div>
            <button type="button" className="outline-button" onClick={() => setNewsDone(false)}>
              Add another
            </button>
          </div>
        ) : (
          <form className="community-newsletter-form" onSubmit={handleNewsletterSubmit}>
            <div className="community-newsletter-inputs">
              <div className="community-search-input">
                <Mail size={15} strokeWidth={1.5} />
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
                aria-label="Preferred team updates"
                value={newsInterest}
                onChange={(e) => setNewsInterest(e.target.value)}
              >
                <option value="All Teams">All Teams</option>
                {communityDepartments.map((d) => (
                  <option key={d.title} value={d.title}>{d.title}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="solid-button">
              Subscribe <ArrowRight size={15} strokeWidth={1.5} />
            </button>
          </form>
        )}
      </section>

      {/* Compact Recruitment Banner */}
      <div className="recruit-banner">
        <div>
          <span className={`status ${recruitment.state === 'open' ? 'open' : recruitment.state === 'closed' ? 'closed' : 'soon'}`}>
            {recruitment.state === 'open'
              ? 'Recruitment open'
              : recruitment.state === 'closed'
                ? 'Recruitment closed'
                : 'To be announced'}
          </span>
          <h2 className="recruit-title">Team recruitment · {recruitment.cohortLabel}</h2>
          <p className="past-description">
            Curious across multiple teams? Submit one general application and we’ll match you to the right pod.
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
  )
}
