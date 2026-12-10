import {
  Briefcase,
  Cpu,
  Crown,
  HeartHandshake,
  Megaphone,
  Palette,
  Rocket,
  Settings,
  Users,
} from 'lucide-react'

export const communityDepartments = [
  {
    icon: Crown,
    title: 'Executive Team',
    description:
      'Founder, Executive Lead, General Secretary, and branch leads steering INNOVANTA’s vision, governance, and cross-team execution.',
  },
  {
    icon: Cpu,
    title: 'Technology & AI Team',
    description:
      'Web development, AI engineering, and core technical systems powering INNOVANTA’s digital products and experiments.',
  },
  {
    icon: Rocket,
    title: 'Innovation & Projects Team',
    description:
      'Turning bold student ideas into prototypes, R&D initiatives, and shipped interdisciplinary projects.',
  },
  {
    icon: Briefcase,
    title: 'Entrepreneurship & Startup Team',
    description:
      'Supporting student founders through startup discovery, venture building, and business research.',
  },
  {
    icon: Users,
    title: 'Events & Community Team',
    description:
      'Curating workshops, build nights, community engagement, and smooth on-ground event experiences.',
  },
  {
    icon: Palette,
    title: 'Media & Creative Team',
    description:
      'Graphic design, video production, and photography that capture INNOVANTA’s culture and showcase student builds.',
  },
  {
    icon: Megaphone,
    title: 'Partnerships & Outreach Team',
    description:
      'Building external partnerships, mentor connections, marketing, and community communications.',
  },
  {
    icon: HeartHandshake,
    title: 'HR / People & Culture Team',
    description:
      'Leading member recruitment, onboarding, and a thriving, supportive community culture.',
  },
  {
    icon: Settings,
    title: 'Operations & Administration Team',
    description:
      'Coordinating day-to-day operations, logistics, and internal administration across all pods.',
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
    id: 'role-joint-secretary',
    roleTitle: 'Joint Secretary',
    department: 'Executive Team',
    description:
      'Work directly under the Executive Lead alongside the General Secretary to coordinate governance and cross-team workflows.',
    skills: 'Under Head: Executive Lead · Leadership, documentation, and coordination.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Executive Team', 'Joint Secretary'),
  },
  {
    id: 'role-operations-lead',
    roleTitle: 'Operations Lead',
    department: 'Executive Team',
    description:
      'Lead operational execution across INNOVANTA initiatives, working directly under the Executive Lead.',
    skills: 'Under Head: Executive Lead · Execution planning, logistics, and team ops.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Executive Team', 'Operations Lead'),
  },
  {
    id: 'role-community-engagement-associate',
    roleTitle: 'Community Engagement Associate',
    department: 'Events & Community Team',
    description:
      'Drive member participation, interactive sessions, and community touchpoints under Sharwari Nimkar.',
    skills: 'Under Head: Sharwari Nimkar · Community building, hosting, and outreach.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Events & Community Team', 'Community Engagement Associate'),
  },
  {
    id: 'role-graphic-design-associate',
    roleTitle: 'Graphic Design Associate',
    department: 'Media & Creative Team',
    description:
      'Design posters, social creatives, and visual identity assets under Sakshi Rakhade.',
    skills: 'Under Head: Sakshi Rakhade · Figma, typography, and brand visuals.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Media & Creative Team', 'Graphic Design Associate'),
  },
  {
    id: 'role-people-culture-associate',
    roleTitle: 'People & Culture Associate',
    department: 'HR / People & Culture Team',
    description:
      'Support member onboarding, team bonding, and culture initiatives under Yash Site.',
    skills: 'Under Head: Yash Site · Communication, onboarding, and people ops.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('HR / People & Culture Team', 'People & Culture Associate'),
  },
  {
    id: 'role-administration-associate',
    roleTitle: 'Administration Associate',
    department: 'Operations & Administration Team',
    description:
      'Manage internal records, scheduling, and administrative coordination under Yash Site.',
    skills: 'Under Head: Yash Site · Organization, scheduling, and operations support.',
    deadline: '31 Dec 2026',
    recruitmentStatus: 'open',
    expiresAt: '2026-12-31T23:59:59Z',
    applyUrl: buildOfficialRoleFormUrl('Operations & Administration Team', 'Administration Associate'),
  },
]
