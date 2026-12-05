import {
  Briefcase,
  Cpu,
  FlaskConical,
  GraduationCap,
  HeartHandshake,
  Megaphone,
  Palette,
  Rocket,
  Settings,
  Users,
} from 'lucide-react'

export const communityDepartments = [
  {
    icon: Cpu,
    title: 'Technology & AI',
    description:
      'Explore software, emerging technologies, and AI through practical learning, tooling, and thoughtful experimentation.',
  },
  {
    icon: Rocket,
    title: 'Innovation & Projects',
    description:
      'Shape questions into prototypes and projects, working across disciplines from early idea to iteration.',
  },
  {
    icon: FlaskConical,
    title: 'Research & Knowledge',
    description:
      'Build a habit of inquiry by exploring research, sharing what is learned, and connecting knowledge to practical challenges.',
  },
  {
    icon: Briefcase,
    title: 'Entrepreneurship & Startup',
    description:
      'Explore how ideas can become sustainable ventures through problem discovery, business thinking, and responsible experimentation.',
  },
  {
    icon: Users,
    title: 'Events & Community',
    description:
      'Create spaces for people to exchange perspectives, learn together, and take part in INNOVANTA initiatives.',
  },
  {
    icon: Palette,
    title: 'Media & Creative',
    description:
      'Craft visual storytelling, photography, motion, and editorial design that bring INNOVANTA gatherings and builds to life.',
  },
  {
    icon: GraduationCap,
    title: 'Partnerships & Outreach',
    description:
      'Connect student talent with organizations, mentors, and communities to collaborate on meaningful initiatives.',
  },
  {
    icon: Megaphone,
    title: 'Marketing & Communications',
    description:
      'Shape clear messaging, social campaigns, and community announcements that amplify student builders and events.',
  },
  {
    icon: HeartHandshake,
    title: 'HR / People & Culture',
    description:
      'Nurture an inclusive, supportive member experience across onboarding, team health, and cross-pod collaboration.',
  },
  {
    icon: Settings,
    title: 'Operations & Administration',
    description:
      'Keep logistics, scheduling, venues, passes, and internal workflows running smoothly behind every initiative.',
  },
] as const

export type RoleRecruitmentStatus = 'open' | 'upcoming' | 'closed'

export const OFFICIAL_RECRUITMENT_FORM_BASE =
  'https://docs.google.com/forms/d/e/1FAIpQLSczCWey4lBtcnEA6KGtdr54m03EU6zxE84C6eJOOj3pQwy7nQ/viewform'

export function buildOfficialRoleFormUrl(department: string, roleTitle: string): string {
  const params = new URLSearchParams({
    usp: 'pp_url',
    department,
    role: roleTitle,
  })
  return `${OFFICIAL_RECRUITMENT_FORM_BASE}?${params.toString()}`
}

export interface OpenRole {
  id: string
  roleTitle: string
  department: (typeof communityDepartments)[number]['title']
  description: string
  skills: string
  deadline: string
  recruitmentStatus?: RoleRecruitmentStatus
  expiresAt?: string
  applyUrl?: string
}

/**
 * Resolves the effective recruitment status for a role.
 * Any role whose explicit status is 'closed' or whose `expiresAt` timestamp has passed
 * is treated as 'closed' so expired forms are never shown as active opportunities.
 */
export function resolveRoleRecruitmentStatus(
  role: OpenRole,
  globalState: 'open' | 'closed' | 'pending' = 'open',
  now = new Date(),
): RoleRecruitmentStatus {
  if (globalState === 'closed' || role.recruitmentStatus === 'closed') {
    return 'closed'
  }
  if (role.expiresAt) {
    const expiryMs = new Date(role.expiresAt).getTime()
    if (!Number.isNaN(expiryMs) && expiryMs < now.getTime()) {
      return 'closed'
    }
  }
  if (globalState === 'pending' || role.recruitmentStatus === 'upcoming') {
    return 'upcoming'
  }
  return 'open'
}

export const defaultOpenRoles: OpenRole[] = [
  {
    id: 'role-tech-ai-builder',
    roleTitle: 'AI & Full-Stack Builder',
    department: 'Technology & AI',
    description:
      'Build internal community tools, AI prototypes, and open-source web experiments with the Technology & AI pod.',
    skills: 'TypeScript, React, or Python; curiosity for LLM workflows and shipping MVPs.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Technology & AI', 'AI & Full-Stack Builder'),
  },
  {
    id: 'role-innovation-lead',
    roleTitle: 'Prototype Pod Coordinator',
    department: 'Innovation & Projects',
    description:
      'Help student teams scope early ideas, run weekly build check-ins, and prepare demos for Showcase.',
    skills: 'Product thinking, collaborative scoping, and comfort guiding peer builders.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Innovation & Projects', 'Prototype Pod Coordinator'),
  },
  {
    id: 'role-research-fellow',
    roleTitle: 'Research & Salon Contributor',
    department: 'Research & Knowledge',
    description:
      'Curate paper breakdowns, lead technical reading salons, and publish concise synthesis notes.',
    skills: 'Strong analytical reading, technical writing, or interest in applied research.',
    deadline: 'Opens 15 Jan 2027',
    recruitmentStatus: 'upcoming',
    applyUrl: buildOfficialRoleFormUrl('Research & Knowledge', 'Research & Salon Contributor'),
  },
  {
    id: 'role-startup-analyst',
    roleTitle: 'Venture & Discovery Associate',
    department: 'Entrepreneurship & Startup',
    description:
      'Support early-stage student founders with user discovery, pitch feedback, and validation sprints.',
    skills: 'Interest in startups, problem discovery, and structured feedback.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Entrepreneurship & Startup', 'Venture & Discovery Associate'),
  },
  {
    id: 'role-events-host',
    roleTitle: 'Events & Experience Lead',
    department: 'Events & Community',
    description:
      'Design and host Brew & Build gatherings, sprints, and interactive mixers that welcome new members.',
    skills: 'Event planning, community hosting, and calm on-the-ground coordination.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Events & Community', 'Events & Experience Lead'),
  },
  {
    id: 'role-media-creator',
    roleTitle: 'Visual Designer & Content Creator',
    department: 'Media & Creative',
    description:
      'Produce event posters, recap reels, photography, and editorial graphics aligned with INNOVANTA’s aesthetic.',
    skills: 'Figma, Canva, photography, or video editing; eye for clean typography.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Media & Creative', 'Visual Designer & Content Creator'),
  },
  {
    id: 'role-partnerships-exec',
    roleTitle: 'Campus & Partner Liaison',
    department: 'Partnerships & Outreach',
    description:
      'Build relationships with student clubs, mentors, and industry partners for joint workshops and sponsorships.',
    skills: 'Clear written communication, outreach follow-through, and relationship building.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Partnerships & Outreach', 'Campus & Partner Liaison'),
  },
  {
    id: 'role-marketing-comms',
    roleTitle: 'Growth & Communications Lead',
    department: 'Marketing & Communications',
    description:
      'Manage launch campaigns, newsletters, and social storytelling for events, project calls, and opportunities.',
    skills: 'Copywriting, social distribution, and consistent brand voice.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Marketing & Communications', 'Growth & Communications Lead'),
  },
  {
    id: 'role-hr-culture',
    roleTitle: 'Member Experience & Onboarding Coordinator',
    department: 'HR / People & Culture',
    description:
      'Welcome incoming members, match builders to pods, and check in on team culture across cohorts.',
    skills: 'Empathy, active listening, and organized member onboarding.',
    deadline: 'Opens 15 Jan 2027',
    recruitmentStatus: 'upcoming',
    applyUrl: buildOfficialRoleFormUrl('HR / People & Culture', 'Member Experience & Onboarding Coordinator'),
  },
  {
    id: 'role-ops-admin',
    roleTitle: 'Operations & Logistics Coordinator',
    department: 'Operations & Administration',
    description:
      'Coordinate venue readiness, QR check-in operations, budgets, and cross-team documentation.',
    skills: 'Detail orientation, spreadsheets/Notion, and reliable execution.',
    deadline: 'Cycle closed · Fall 2026',
    recruitmentStatus: 'closed',
    expiresAt: '2026-11-30T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Operations & Administration', 'Operations & Logistics Coordinator'),
  },
]
