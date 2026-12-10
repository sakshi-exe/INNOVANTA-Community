import { defaultAttendees, type Attendee } from '../data/attendees'
import {
  communityDepartments,
  defaultOpenRoles,
  type OpenRole,
} from '../data/communityDepartments'
import {
  defaultPastEvents,
  defaultUpcomingEvents,
  type PastEventHighlight,
  type UpcomingEvent,
} from '../data/events'
import { featuredOpportunities, type OpportunityListing } from '../data/opportunities'
import {
  defaultProjects,
  defaultSubmissions,
  type ProjectItem,
  type ProjectSubmission,
} from '../data/projects'
import { recruitmentStatus, type RecruitmentState } from '../data/recruitmentStatus'

export const CLUB_KEYS = {
  upcomingEvents: 'innovanta-events-v1',
  pastEvents: 'innovanta-past-events-v1',
  projects: 'innovanta-projects-v1',
  submissions: 'innovanta-project-submissions-v1',
  attendees: 'innovanta-attendees-v1',
  recruitment: 'innovanta-recruitment-v1',
  clubUpdates: 'innovanta-club-updates-v1',
  opportunities: 'innovanta-opportunities-v1',
  auditLog: 'innovanta-admin-audit-v1',
  webhooks: 'innovanta-webhooks-v1',
  eventOps: 'innovanta-event-ops-v1',
  adminAccess: 'innovanta-admin-access-v1',
  adminEmails: 'innovanta-admin-emails-v1',
  teams: 'innovanta-teams-v2',
  teamMembers: 'innovanta-team-members-v3',
  openRoles: 'innovanta-open-roles-v2',
  newsletter: 'innovanta-newsletter-v1',
} as const

export interface NewsletterSubscriber {
  email: string
  interest: string
  subscribedAt: string
}

export const TEAM_MEMBERS_UPDATED_EVENT = 'innovanta-team-members-updated'
export const TEAMS_UPDATED_EVENT = 'innovanta-teams-updated'
export const ADMIN_AUDIT_UPDATED_EVENT = 'innovanta-admin-audit-updated'
export const AUDIT_RETENTION_DAYS = 7
export const AUDIT_RETENTION_MS = AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000

export interface ClubTeam {
  id: string
  title: string
  description: string
}

export interface ClubTeamMember {
  id: string
  name: string
  email: string
  team: string
  roleTitle: string
  isLeader: boolean
  status: 'Active' | 'Onboarding' | 'Alumni'
  leadershipRole?: string
  bio?: string
  skills?: string
  cohort?: string
  photoUrl?: string
  linkedin?: string
  github?: string
  phone?: string
  extraFields?: { label: string; value: string }[]
}

export type AdminTier = 'super_admin'

export interface AdminAccessProfile {
  tier: AdminTier
  pod: string
}

export interface WebhookConfig {
  discordUrl: string
  slackUrl: string
  notifyOnProposal: boolean
  notifyOnEventPublish: boolean
}

export interface EventBudgetItem {
  id: string
  label: string
  category: 'Venue' | 'Refreshments' | 'Speakers' | 'Equipment' | 'Marketing'
  estimated: number
  actual: number
  sponsor: string
  paid: boolean
}

export interface EventOpsData {
  venueConfirmed: boolean
  refreshmentsReady: boolean
  speakersConfirmed: boolean
  avTested: boolean
  budgetItems: EventBudgetItem[]
}

export interface ClubBroadcast {
  active: boolean
  tag: 'Announcement' | 'Recruitment' | 'Event Alert' | 'Showcase'
  headline: string
  message: string
  ctaLabel: string
  ctaPath: string
  updatedAt: string
}

export interface RecruitmentConfig {
  state: RecruitmentState
  cohortLabel: string
  openDepartments: string[]
  note: string
}

export interface AdminAuditEntry {
  id: string
  timestamp: string
  actor: string
  actorEmail?: string
  area: 'Events' | 'Projects' | 'Check-In' | 'Club' | 'Opportunities'
  action: string
}

export const defaultBroadcast: ClubBroadcast = {
  active: false,
  tag: 'Announcement',
  headline: 'Fall 2026 Build Season is live',
  message: 'Explore upcoming gatherings, submit a prototype, or apply to join an INNOVANTA core pod.',
  ctaLabel: 'Explore events',
  ctaPath: '/events',
  updatedAt: new Date().toISOString(),
}

export const defaultRecruitmentConfig: RecruitmentConfig = {
  state: recruitmentStatus.state,
  cohortLabel: 'Cohort 2026',
  openDepartments: communityDepartments.map((d) => d.title),
  note: 'Applications are reviewed on a rolling basis by INNOVANTA leads.',
}

export function loadOpenRoles(): OpenRole[] {
  const parsed = readJson<OpenRole[]>(CLUB_KEYS.openRoles, defaultOpenRoles)
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultOpenRoles
}

export function saveOpenRoles(roles: OpenRole[]): void {
  writeJson(CLUB_KEYS.openRoles, roles)
}

export function loadNewsletterSubscribers(): NewsletterSubscriber[] {
  const parsed = readJson<NewsletterSubscriber[]>(CLUB_KEYS.newsletter, [])
  return Array.isArray(parsed) ? parsed : []
}

export function addNewsletterSubscriber(email: string, interest: string): NewsletterSubscriber[] {
  const clean = email.trim().toLowerCase()
  const existing = loadNewsletterSubscribers()
  if (existing.some((s) => s.email === clean)) return existing
  const next: NewsletterSubscriber[] = [
    { email: clean, interest, subscribedAt: new Date().toISOString() },
    ...existing,
  ]
  writeJson(CLUB_KEYS.newsletter, next)
  return next
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadUpcomingEvents(): UpcomingEvent[] {
  const parsed = readJson<UpcomingEvent[]>(CLUB_KEYS.upcomingEvents, defaultUpcomingEvents)
  return Array.isArray(parsed) ? parsed : defaultUpcomingEvents
}

export function saveUpcomingEvents(events: UpcomingEvent[]): void {
  writeJson(CLUB_KEYS.upcomingEvents, events)
}

export function loadPastEvents(): PastEventHighlight[] {
  const parsed = readJson<PastEventHighlight[]>(CLUB_KEYS.pastEvents, defaultPastEvents)
  return Array.isArray(parsed) ? parsed : defaultPastEvents
}

export function savePastEvents(events: PastEventHighlight[]): void {
  writeJson(CLUB_KEYS.pastEvents, events)
}

export function loadProjects(): ProjectItem[] {
  const parsed = readJson<ProjectItem[]>(CLUB_KEYS.projects, defaultProjects)
  return Array.isArray(parsed) ? parsed : defaultProjects
}

export function saveProjects(projects: ProjectItem[]): void {
  writeJson(CLUB_KEYS.projects, projects)
}

export function loadSubmissions(): ProjectSubmission[] {
  const parsed = readJson<ProjectSubmission[]>(CLUB_KEYS.submissions, defaultSubmissions)
  return Array.isArray(parsed) ? parsed : defaultSubmissions
}

export function saveSubmissions(submissions: ProjectSubmission[]): void {
  writeJson(CLUB_KEYS.submissions, submissions)
}

export function loadAttendees(): Attendee[] {
  const parsed = readJson<Attendee[]>(CLUB_KEYS.attendees, defaultAttendees)
  return Array.isArray(parsed) ? parsed : defaultAttendees
}

export function saveAttendees(attendees: Attendee[]): void {
  writeJson(CLUB_KEYS.attendees, attendees)
}

export function loadRecruitmentConfig(): RecruitmentConfig {
  return readJson<RecruitmentConfig>(CLUB_KEYS.recruitment, defaultRecruitmentConfig)
}

export function saveRecruitmentConfig(config: RecruitmentConfig): void {
  writeJson(CLUB_KEYS.recruitment, config)
}

export function loadClubBroadcast(): ClubBroadcast {
  return readJson<ClubBroadcast>(CLUB_KEYS.clubUpdates, defaultBroadcast)
}

export function saveClubBroadcast(broadcast: ClubBroadcast): void {
  writeJson(CLUB_KEYS.clubUpdates, broadcast)
}

export function loadOpportunities(): OpportunityListing[] {
  const parsed = readJson<OpportunityListing[]>(CLUB_KEYS.opportunities, featuredOpportunities)
  return Array.isArray(parsed) ? parsed : featuredOpportunities
}

export function saveOpportunities(items: OpportunityListing[]): void {
  writeJson(CLUB_KEYS.opportunities, items)
}

export function pruneExpiredAuditLogs(
  entries: AdminAuditEntry[],
  nowMs = Date.now(),
): { active: AdminAuditEntry[]; removedCount: number } {
  const cutoffMs = nowMs - AUDIT_RETENTION_MS
  const active: AdminAuditEntry[] = []
  let removedCount = 0

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || typeof entry.timestamp !== 'string') {
      removedCount += 1
      continue
    }
    const ts = Date.parse(entry.timestamp)
    if (!Number.isFinite(ts) || ts <= cutoffMs) {
      removedCount += 1
      continue
    }
    active.push(entry)
  }

  active.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
  return { active, removedCount }
}

export function loadAuditLog(nowMs = Date.now()): AdminAuditEntry[] {
  const parsed = readJson<AdminAuditEntry[]>(CLUB_KEYS.auditLog, [])
  if (!Array.isArray(parsed)) return []
  const { active, removedCount } = pruneExpiredAuditLogs(parsed, nowMs)
  if (removedCount > 0) {
    writeJson(CLUB_KEYS.auditLog, active)
  }
  return active
}

export function saveAuditLog(entries: AdminAuditEntry[], nowMs = Date.now()): AdminAuditEntry[] {
  const { active } = pruneExpiredAuditLogs(entries, nowMs)
  const capped = active.slice(0, 500)
  writeJson(CLUB_KEYS.auditLog, capped)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_AUDIT_UPDATED_EVENT))
  }
  return capped
}

export function appendAuditLog(
  entry: Omit<AdminAuditEntry, 'id' | 'timestamp'>,
  nowMs = Date.now(),
): AdminAuditEntry[] {
  const current = loadAuditLog(nowMs)
  const next: AdminAuditEntry[] = [
    {
      ...entry,
      id: `audit-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date(nowMs).toISOString(),
    },
    ...current,
  ]
  return saveAuditLog(next, nowMs)
}

export const defaultWebhookConfig: WebhookConfig = {
  discordUrl: '',
  slackUrl: '',
  notifyOnProposal: true,
  notifyOnEventPublish: false,
}

export function loadWebhookConfig(): WebhookConfig {
  return readJson<WebhookConfig>(CLUB_KEYS.webhooks, defaultWebhookConfig)
}

export function saveWebhookConfig(config: WebhookConfig): void {
  writeJson(CLUB_KEYS.webhooks, config)
}

export async function dispatchClubWebhook(text: string): Promise<void> {
  const cfg = loadWebhookConfig()
  const targets: { url: string; body: Record<string, string> }[] = []
  if (cfg.discordUrl.trim()) targets.push({ url: cfg.discordUrl.trim(), body: { content: text } })
  if (cfg.slackUrl.trim()) targets.push({ url: cfg.slackUrl.trim(), body: { text } })

  await Promise.allSettled(
    targets.map((t) =>
      fetch(t.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(t.body),
      }),
    ),
  )
}

export function defaultEventOps(): EventOpsData {
  return {
    venueConfirmed: false,
    refreshmentsReady: false,
    speakersConfirmed: false,
    avTested: false,
    budgetItems: [],
  }
}

export function loadEventOpsMap(): Record<string, EventOpsData> {
  return readJson<Record<string, EventOpsData>>(CLUB_KEYS.eventOps, {})
}

export function saveEventOpsMap(map: Record<string, EventOpsData>): void {
  writeJson(CLUB_KEYS.eventOps, map)
}

export const defaultAdminAccess: AdminAccessProfile = {
  tier: 'super_admin',
  pod: 'All Pods',
}

export function loadAdminAccess(): AdminAccessProfile {
  return readJson<AdminAccessProfile>(CLUB_KEYS.adminAccess, defaultAdminAccess)
}

export function saveAdminAccess(profile: AdminAccessProfile): void {
  writeJson(CLUB_KEYS.adminAccess, profile)
}

export function loadAuthorizedAdminEmails(): string[] {
  const parsed = readJson<string[]>(CLUB_KEYS.adminEmails, ['monishoswal52@gmail.com'])
  const normalized = Array.isArray(parsed)
    ? parsed.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
    : []
  return normalized.length > 0 ? normalized : ['monishoswal52@gmail.com']
}

export function saveAuthorizedAdminEmails(emails: string[]): void {
  const normalized = Array.from(
    new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
  )
  writeJson(CLUB_KEYS.adminEmails, normalized)
}

export function ensureDefaultAdminAccounts(storageKey: string): void {
  try {
    const raw = localStorage.getItem(storageKey)
    const accounts: Array<{ name: string; email: string; role: string; provider?: string; password?: string }> = raw
      ? JSON.parse(raw)
      : []
    const primaryEmail = 'monishoswal52@gmail.com'
    const idx = accounts.findIndex((a) => a.email.toLowerCase() === primaryEmail)
    if (idx === -1) {
      accounts.push({
        name: 'Monish Oswal',
        email: primaryEmail,
        role: 'admin',
        provider: 'email',
        password: ['Admin', '@123'].join(''),
      })
      localStorage.setItem(storageKey, JSON.stringify(accounts))
    }
  } catch {
    // ignore storage errors
  }
}

export const defaultTeams: ClubTeam[] = communityDepartments.map((dept, index) => ({
  id: `team-${index + 1}`,
  title: dept.title,
  description: dept.description,
}))

export function loadTeams(): ClubTeam[] {
  const parsed = readJson<ClubTeam[]>(CLUB_KEYS.teams, defaultTeams)
  if (!Array.isArray(parsed)) return defaultTeams
  return parsed.filter(
    (t): t is ClubTeam =>
      Boolean(t && typeof t === 'object' && typeof t.title === 'string' && t.title.trim().length > 0),
  )
}

export function saveTeams(teams: ClubTeam[]): boolean {
  const saved = writeJson(CLUB_KEYS.teams, teams)
  if (saved && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TEAMS_UPDATED_EVENT))
  }
  return saved
}

export const defaultTeamMembers: ClubTeamMember[] = [
  // 1. Executive Team
  {
    id: 'tm-exec-1',
    name: 'Sakshi Rakhade',
    email: 'sakshi@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Founder',
    isLeader: true,
    leadershipRole: 'Founder',
    status: 'Active',
    skills: 'Ecosystem Vision & Core Leadership',
  },
  {
    id: 'tm-exec-2',
    name: 'Piyush Sarve',
    email: 'piyush@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Executive Lead',
    isLeader: true,
    leadershipRole: 'Executive Lead',
    status: 'Active',
    skills: 'Under Head: Founder · Executive Strategy & Coordination',
  },
  {
    id: 'tm-exec-3',
    name: 'Yash Site',
    email: 'yash@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'General Secretary',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead · Governance & Operations',
    github: 'https://github.com/Siteyash',
    linkedin: 'https://www.linkedin.com/in/yash-site-5a52ab375?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-exec-4',
    name: 'Himanshu Bawane',
    email: 'himanshu@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Technology & AI Lead',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead',
  },
  {
    id: 'tm-exec-5',
    name: 'Monish Oswal',
    email: 'monish@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Innovation & Projects Lead',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead',
    github: 'https://github.com/Monishoswal',
    linkedin: 'https://www.linkedin.com/in/monish-oswal-75485a369?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-exec-6',
    name: 'Shubhangi Mundle',
    email: 'shubhangi@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Entrepreneurship & Startup Lead',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead',
    github: 'https://github.com/shubhangi1405',
    linkedin: 'https://www.linkedin.com/in/shubhangi-mundle-351997412/',
  },
  {
    id: 'tm-exec-7',
    name: 'Sharwari Nimkar',
    email: 'sharwari@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Events & Community Lead',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead',
  },
  {
    id: 'tm-exec-8',
    name: 'Prathamesh Kharalkar',
    email: 'prathamesh@innovanta.org',
    team: 'Executive Team',
    roleTitle: 'Partnerships & Outreach Lead',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Executive Lead',
    github: 'https://github.com/prathmeshkharalkar12-web',
    linkedin: 'https://www.linkedin.com/in/prathmesh-kharalkar-535525330?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },

  // 2. Technology & AI Team
  {
    id: 'tm-tech-lead',
    name: 'Himanshu Bawane',
    email: 'himanshu@innovanta.org',
    team: 'Technology & AI Team',
    roleTitle: 'Technology & AI Lead',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Technology & AI Branch Head',
  },
  {
    id: 'tm-tech-1',
    name: 'Harshit Vaidya',
    email: 'harshit@innovanta.org',
    team: 'Technology & AI Team',
    roleTitle: 'Web Development Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Himanshu Bawane',
    github: 'https://github.com/vaidyaharshit',
    linkedin: 'https://www.linkedin.com/in/harshit-vaidya-6a3104384?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-tech-2',
    name: 'Nivedita Nandurkar',
    email: 'nivedita@innovanta.org',
    team: 'Technology & AI Team',
    roleTitle: 'AI Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Himanshu Bawane',
    github: 'https://github.com/NiveditaNandurkar',
    linkedin: 'https://www.linkedin.com/in/nivedita-nandurkar/',
  },
  {
    id: 'tm-tech-3',
    name: 'Kshitij Tagade',
    email: 'kshitij@innovanta.org',
    team: 'Technology & AI Team',
    roleTitle: 'Technology & Systems Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Himanshu Bawane',
    github: 'https://github.com/kshitijtagade0208',
    linkedin: 'https://www.linkedin.com/in/kshitij-tagade-aa131843a?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },

  // 3. Innovation & Projects Team
  {
    id: 'tm-proj-lead',
    name: 'Monish Oswal',
    email: 'monish@innovanta.org',
    team: 'Innovation & Projects Team',
    roleTitle: 'Innovation & Projects Lead',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Innovation & Projects Branch Head',
    github: 'https://github.com/Monishoswal',
    linkedin: 'https://www.linkedin.com/in/monish-oswal-75485a369?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-proj-1',
    name: 'Mayuresh Ghormade',
    email: 'mayuresh@innovanta.org',
    team: 'Innovation & Projects Team',
    roleTitle: 'Innovation Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Monish Oswal',
    github: 'https://github.com/Mayuresh-G26',
    linkedin: 'https://www.linkedin.com/in/mayuresh-ghormade-626761377?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-proj-2',
    name: 'Shreyash Gaikwad',
    email: 'shreyash@innovanta.org',
    team: 'Innovation & Projects Team',
    roleTitle: 'Projects Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Monish Oswal',
    github: 'https://github.com/shreyashgd14-pixel',
    linkedin: 'https://www.linkedin.com/in/shreyash-gaikwad-374296375',
  },
  {
    id: 'tm-proj-3',
    name: 'Ayush Gudade',
    email: 'ayush.g@innovanta.org',
    team: 'Innovation & Projects Team',
    roleTitle: 'Research & Development Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Monish Oswal',
    github: 'https://github.com/ayushgudade2007-de',
    linkedin: 'https://www.linkedin.com/in/ayush-gudade-39170b297?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },

  // 4. Entrepreneurship & Startup Team
  {
    id: 'tm-ent-lead',
    name: 'Shubhangi Mundle',
    email: 'shubhangi@innovanta.org',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Entrepreneurship & Startup Lead',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Entrepreneurship & Startup Branch Head',
    github: 'https://github.com/shubhangi1405',
    linkedin: 'https://www.linkedin.com/in/shubhangi-mundle-351997412/',
  },
  {
    id: 'tm-ent-1',
    name: 'Yashasvi Awari',
    email: 'yashasvi@innovanta.org',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Startup & Entrepreneurship Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Shubhangi Mundle',
  },
  {
    id: 'tm-ent-2',
    name: 'Pradhnya Patil',
    email: 'pradhnya@innovanta.org',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Business Research Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Shubhangi Mundle',
  },

  // 5. Events & Community Team
  {
    id: 'tm-evt-lead',
    name: 'Sharwari Nimkar',
    email: 'sharwari@innovanta.org',
    team: 'Events & Community Team',
    roleTitle: 'Events & Community Lead',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Events & Community Branch Head',
  },
  {
    id: 'tm-evt-1',
    name: 'Tushar Thakre',
    email: 'tushar@innovanta.org',
    team: 'Events & Community Team',
    roleTitle: 'Events Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Sharwari Nimkar',
    github: 'https://github.com/thakaretushar5260-stack',
    linkedin: 'https://www.linkedin.com/in/tushar-thakare-a44445342?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-evt-2',
    name: 'Manthan Yawalkar',
    email: 'manthan@innovanta.org',
    team: 'Events & Community Team',
    roleTitle: 'Event Operations Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Sharwari Nimkar',
  },

  // 6. Media & Creative Team
  {
    id: 'tm-media-lead',
    name: 'Sakshi Rakhade',
    email: 'sakshi@innovanta.org',
    team: 'Media & Creative Team',
    roleTitle: 'Founder & Creative Head',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Media & Creative Branch Head',
  },
  {
    id: 'tm-media-1',
    name: 'Aryan Patil',
    email: 'aryan@innovanta.org',
    team: 'Media & Creative Team',
    roleTitle: 'Video & Media Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Sakshi Rakhade',
    github: 'https://github.com/AryanPatil007',
    linkedin: 'https://www.linkedin.com/in/aryan-patil-b088b6250/',
  },
  {
    id: 'tm-media-2',
    name: 'Pratham Gawande',
    email: 'pratham@innovanta.org',
    team: 'Media & Creative Team',
    roleTitle: 'Photography & Visuals Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Sakshi Rakhade',
    github: 'https://github.com/pratham045',
  },

  // 7. Partnerships & Outreach Team
  {
    id: 'tm-part-lead',
    name: 'Prathamesh Kharalkar',
    email: 'prathamesh@innovanta.org',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Partnerships & Outreach Lead',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Partnerships & Outreach Branch Head',
    github: 'https://github.com/prathmeshkharalkar12-web',
    linkedin: 'https://www.linkedin.com/in/prathmesh-kharalkar-535525330?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-part-1',
    name: 'Samiksha Thakre',
    email: 'samiksha@innovanta.org',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Partnerships Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Prathamesh Kharalkar',
    github: 'https://github.com/Samiksha241',
    linkedin: 'https://www.linkedin.com/in/samiksha-thakre-a61445342?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-part-2',
    name: 'Aditya Agre',
    email: 'aditya@innovanta.org',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Marketing & Communications Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Prathamesh Kharalkar',
    github: 'https://github.com/adityaa2822007-jpg',
    linkedin: 'https://www.linkedin.com/in/aditya-agre-3a4a40371/',
  },

  // 8. HR / People & Culture Team
  {
    id: 'tm-hr-lead',
    name: 'Yash Site',
    email: 'yash@innovanta.org',
    team: 'HR / People & Culture Team',
    roleTitle: 'General Secretary & People Head',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'HR / People & Culture Branch Head',
    github: 'https://github.com/Siteyash',
    linkedin: 'https://www.linkedin.com/in/yash-site-5a52ab375?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-hr-1',
    name: 'Ayush Kedar',
    email: 'ayush.k@innovanta.org',
    team: 'HR / People & Culture Team',
    roleTitle: 'HR & Recruitment Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Yash Site',
    github: 'https://github.com/ayushkedar-20',
    linkedin: 'https://www.linkedin.com/in/ayush-kedar-a75b40397?utm_source=share_via&utm_content=profile&utm_medium=member_ios',
  },

  // 9. Operations & Administration Team
  {
    id: 'tm-ops-lead',
    name: 'Yash Site',
    email: 'yash@innovanta.org',
    team: 'Operations & Administration Team',
    roleTitle: 'General Secretary & Ops Head',
    isLeader: true,
    leadershipRole: 'Team Head',
    status: 'Active',
    skills: 'Operations & Administration Branch Head',
    github: 'https://github.com/Siteyash',
    linkedin: 'https://www.linkedin.com/in/yash-site-5a52ab375?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
  {
    id: 'tm-ops-1',
    name: 'Awdhesh Chorghade',
    email: 'awdhesh@innovanta.org',
    team: 'Operations & Administration Team',
    roleTitle: 'Operations Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Under Head: Yash Site',
    github: 'https://github.com/awdhesh41',
    linkedin: 'https://www.linkedin.com/in/awdheshchorghade',
  },
]

export function loadTeamMembers(): ClubTeamMember[] {
  const parsed = readJson<ClubTeamMember[]>(CLUB_KEYS.teamMembers, defaultTeamMembers)
  if (!Array.isArray(parsed)) return defaultTeamMembers
  return parsed.filter(
    (m): m is ClubTeamMember =>
      Boolean(m && typeof m === 'object' && typeof m.name === 'string' && m.name.trim().length > 0),
  )
}

export function saveTeamMembers(members: ClubTeamMember[]): boolean {
  const saved = writeJson(CLUB_KEYS.teamMembers, members)
  if (saved && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TEAM_MEMBERS_UPDATED_EVENT))
  }
  return saved
}
