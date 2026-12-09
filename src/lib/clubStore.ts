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
  teams: 'innovanta-teams-v1',
  teamMembers: 'innovanta-team-members-v1',
  openRoles: 'innovanta-open-roles-v1',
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
  // Team 1: Technology & AI (1 Leader + 3 Members)
  {
    id: 'tm-1',
    name: 'Aarav Mehta',
    email: 'aarav@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'AI Systems Lead',
    isLeader: true,
    status: 'Active',
    skills: 'TypeScript, Python, LLM Workflows',
  },
  {
    id: 'tm-2',
    name: 'Diya Kulkarni',
    email: 'diya@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'Full-Stack Developer',
    isLeader: false,
    status: 'Active',
    skills: 'React, Node.js, PostgreSQL',
  },
  {
    id: 'tm-3',
    name: 'Siddharth Rao',
    email: 'siddharth@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'ML & Data Engineer',
    isLeader: false,
    status: 'Active',
    skills: 'PyTorch, Evaluation, Data Pipelines',
  },
  {
    id: 'tm-4',
    name: 'Nandini Nair',
    email: 'nandini@innovanta.org',
    team: 'Technology & AI',
    roleTitle: 'Frontend Engineer',
    isLeader: false,
    status: 'Active',
    skills: 'TypeScript, UI Systems, Accessibility',
  },

  // Team 2: Innovation & Projects (1 Leader + 2 Members)
  {
    id: 'tm-5',
    name: 'Rohan Nair',
    email: 'rohan@innovanta.org',
    team: 'Innovation & Projects',
    roleTitle: 'Projects Team Lead',
    isLeader: true,
    status: 'Active',
    skills: 'Product Scoping, Rapid Prototyping',
  },
  {
    id: 'tm-6',
    name: 'Tanvi Deshmukh',
    email: 'tanvi@innovanta.org',
    team: 'Innovation & Projects',
    roleTitle: 'Hardware & IoT Builder',
    isLeader: false,
    status: 'Active',
    skills: 'Embedded Systems, CAD, Sensors',
  },
  {
    id: 'tm-7',
    name: 'Kabir Verma',
    email: 'kabir@innovanta.org',
    team: 'Innovation & Projects',
    roleTitle: 'Product Researcher',
    isLeader: false,
    status: 'Active',
    skills: 'User Discovery, Prototyping',
  },

  // Team 3: Media & Creative (1 Leader + 2 Members)
  {
    id: 'tm-8',
    name: 'Ishita Sharma',
    email: 'ishita@innovanta.org',
    team: 'Media & Creative',
    roleTitle: 'Creative Direction Lead',
    isLeader: true,
    status: 'Active',
    skills: 'Editorial Design, Brand Systems',
  },
  {
    id: 'tm-9',
    name: 'Vikram Joshi',
    email: 'vikram@innovanta.org',
    team: 'Media & Creative',
    roleTitle: 'Visual Designer',
    isLeader: false,
    status: 'Active',
    skills: 'Figma, Typography, Event Posters',
  },
  {
    id: 'tm-10',
    name: 'Meera Iyer',
    email: 'meera@innovanta.org',
    team: 'Media & Creative',
    roleTitle: 'Photography & Motion Editor',
    isLeader: false,
    status: 'Active',
    skills: 'Photography, Reels, Storytelling',
  },

  // Team 4: Events & Community (1 Leader + 2 Members)
  {
    id: 'tm-11',
    name: 'Ananya Rao',
    email: 'ananya@innovanta.org',
    team: 'Events & Community',
    roleTitle: 'Community & Events Lead',
    isLeader: true,
    status: 'Active',
    skills: 'Event Curation, Community Hosting',
  },
  {
    id: 'tm-12',
    name: 'Dev Patel',
    email: 'dev@innovanta.org',
    team: 'Events & Community',
    roleTitle: 'Operations Coordinator',
    isLeader: false,
    status: 'Active',
    skills: 'Venue Logistics, Check-In Desk',
  },
  {
    id: 'tm-13',
    name: 'Sanya Kapoor',
    email: 'sanya@innovanta.org',
    team: 'Events & Community',
    roleTitle: 'Member Experience Associate',
    isLeader: false,
    status: 'Active',
    skills: 'Onboarding, Speaker Outreach',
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
