import { sanitizeHttpUrl } from '../lib/formSecurity'
import type { ClubTeamMember } from '../lib/clubStore'

export interface OfficialMemberProfile {
  key: string
  name: string
  photoUrl?: string
  caption?: string
  github?: string
  linkedin?: string
}

export interface OfficialTeamPlacement {
  id: string
  profileKey: string
  team: string
  roleTitle: string
  isLeader: boolean
  leadershipRole?: string
  caption?: string
  order: number
}

/**
 * Normalizes a GitHub or LinkedIn URL/handle from form data.
 * Treats '.' and blank values as missing and adds https:// when missing.
 */
export function normalizeMemberProfileUrl(
  raw: string | undefined,
  kind: 'github' | 'linkedin',
): string | undefined {
  const cleaned = (raw ?? '').trim().replace(/^@/, '')
  if (!cleaned || cleaned === '.') return undefined

  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(cleaned)) {
    return sanitizeHttpUrl(cleaned) ?? undefined
  }
  if (cleaned.includes('.')) {
    return sanitizeHttpUrl(`https://${cleaned}`) ?? undefined
  }
  return kind === 'github'
    ? `https://github.com/${encodeURIComponent(cleaned)}`
    : `https://www.linkedin.com/in/${encodeURIComponent(cleaned)}`
}

/**
 * Deduplicated member profiles matched from the official Excel form responses.
 * Emails and submission timestamps are intentionally excluded from public data.
 */
export const OFFICIAL_MEMBER_PROFILES: Record<string, OfficialMemberProfile> = {
  'sakshi-rakhade': {
    key: 'sakshi-rakhade',
    name: 'Sakshi Rakhade',
    caption: 'The catalyst behind the ecosystem.',
  },
  'piyush-sarve': {
    key: 'piyush-sarve',
    name: 'Piyush Sarve',
    caption: 'Aligning big vision with day-to-day execution.',
  },
  'yash-site': {
    key: 'yash-site',
    name: 'Yash Site',
    caption: 'Making sure the whole engine runs smoothly.',
    github: normalizeMemberProfileUrl('https://github.com/Siteyash', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/yash-site-5a52ab375?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'himanshu-bawane': {
    key: 'himanshu-bawane',
    name: 'Himanshu Bawane',
    caption: 'We build, we break, we ship it better.',
  },
  'monish-oswal': {
    key: 'monish-oswal',
    name: 'Monish Oswal',
    caption: 'Ideas in. Working prototypes out.',
    github: normalizeMemberProfileUrl('github.com/Monishoswal', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/monish-oswal-75485a369?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'shubhangi-mundle': {
    key: 'shubhangi-mundle',
    name: 'Shubhangi Mundle',
    caption: 'Big ideas, bolder student ventures.',
    github: normalizeMemberProfileUrl('https://github.com/shubhangi1405', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/shubhangi-mundle-351997412/',
      'linkedin',
    ),
  },
  'sharwari-nimkar': {
    key: 'sharwari-nimkar',
    name: 'Sharwari Nimkar',
    caption: 'Bringing builders together, IRL.',
  },
  'prathamesh-kharalkar': {
    key: 'prathamesh-kharalkar',
    name: 'Prathamesh Kharalkar',
    caption: 'Good connections, bigger possibilities.',
    github: normalizeMemberProfileUrl('https://github.com/prathmeshkharalkar12-web', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/prathmesh-kharalkar-535525330?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'harshit-vaidya': {
    key: 'harshit-vaidya',
    name: 'Harshit Vaidya',
    caption: 'Turning blank canvases into fast web experiences.',
    github: normalizeMemberProfileUrl('https://github.com/vaidyaharshit', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/harshit-vaidya-6a3104384?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'nivedita-nandurkar': {
    key: 'nivedita-nandurkar',
    name: 'Nivedita Nandurkar',
    caption: 'Powered by curiosity and applied AI.',
    github: normalizeMemberProfileUrl('https://github.com/NiveditaNandurkar', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/nivedita-nandurkar/',
      'linkedin',
    ),
  },
  'kshitij-tagade': {
    key: 'kshitij-tagade',
    name: 'Kshitij Tagade',
    caption: 'Wiring the systems behind every release.',
    github: normalizeMemberProfileUrl('https://github.com/kshitijtagade0208', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/kshitij-tagade-aa131843a?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'abhishek-pahade': {
    key: 'abhishek-pahade',
    name: 'Abhishek Pahade',
    caption: 'Automating the repetitive so builders stay building.',
  },
  'mayuresh-ghormade': {
    key: 'mayuresh-ghormade',
    name: 'Mayuresh Ghormade',
    caption: 'Exploring what comes next, one experiment at a time.',
    github: normalizeMemberProfileUrl('https://github.com/Mayuresh-G26', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/mayuresh-ghormade-626761377?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'shreyash-gaikwad': {
    key: 'shreyash-gaikwad',
    name: 'Shreyash Gaikwad',
    caption: 'Shipping prototypes from sketch to demo day.',
    github: normalizeMemberProfileUrl('https://github.com/shreyashgd14-pixel', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/shreyash-gaikwad-374296375',
      'linkedin',
    ),
  },
  'ayush-gudade': {
    key: 'ayush-gudade',
    name: 'Ayush Gudade',
    caption: 'Digging into research that backs every build.',
    github: normalizeMemberProfileUrl('https://github.com/ayushgudade2007-de', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/ayush-gudade-39170b297?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'yashasvi-awari': {
    key: 'yashasvi-awari',
    name: 'Yashasvi Awari',
    caption: 'Fueling early-stage ideas on campus.',
  },
  'pradhnya-patil': {
    key: 'pradhnya-patil',
    name: 'Pradhnya Patil',
    caption: 'Turning market questions into sharp insights.',
  },
  'tushar-thakre': {
    key: 'tushar-thakre',
    name: 'Tushar Thakre',
    caption: 'Making things happen, one event at a time.',
    github: normalizeMemberProfileUrl('https://github.com/thakaretushar5260-stack', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/tushar-thakare-a44445342?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'aryan-patil': {
    key: 'aryan-patil',
    name: 'Aryan Patil',
    caption: 'Capturing the energy behind every frame.',
    github: normalizeMemberProfileUrl('https://github.com/AryanPatil007', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/aryan-patil-b088b6250/',
      'linkedin',
    ),
  },
  'pratham-gawande': {
    key: 'pratham-gawande',
    name: 'Pratham Gawande',
    caption: 'Framing the moments that define INNOVANTA.',
    github: normalizeMemberProfileUrl('https://github.com/pratham045', 'github'),
    linkedin: normalizeMemberProfileUrl('.', 'linkedin'),
  },
  'samiksha-thakre': {
    key: 'samiksha-thakre',
    name: 'Samiksha Thakre',
    caption: 'Growing collaborations that last beyond campus.',
    github: normalizeMemberProfileUrl('https://github.com/Samiksha241', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/samiksha-thakre-a61445342?utm_source=share_via&utm_content=profile&utm_medium=member_android',
      'linkedin',
    ),
  },
  'aditya-agre': {
    key: 'aditya-agre',
    name: 'Aditya Agre',
    caption: 'Giving every project a voice worth hearing.',
    github: normalizeMemberProfileUrl('https://github.com/adityaa2822007-jpg', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/aditya-agre-3a4a40371/',
      'linkedin',
    ),
  },
  'ayush-kedar': {
    key: 'ayush-kedar',
    name: 'Ayush Kedar',
    caption: 'Finding the right people for the right teams.',
    github: normalizeMemberProfileUrl('https://github.com/ayushkedar-20', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/ayush-kedar-a75b40397?utm_source=share_via&utm_content=profile&utm_medium=member_ios',
      'linkedin',
    ),
  },
  'awdhesh-chorghade': {
    key: 'awdhesh-chorghade',
    name: 'Awdhesh Chorghade',
    caption: 'Keeping the behind-the-scenes chaos organised.',
    github: normalizeMemberProfileUrl('https://github.com/awdhesh41', 'github'),
    linkedin: normalizeMemberProfileUrl(
      'https://www.linkedin.com/in/awdheshchorghade',
      'linkedin',
    ),
  },
  'manthan-yawalkar': {
    key: 'manthan-yawalkar',
    name: 'Manthan Yawalkar',
    caption: 'Keeping workflows clear, steady, and on track.',
  },
}

export const OFFICIAL_TEAM_PLACEMENTS: OfficialTeamPlacement[] = [
  // Executive Team
  {
    id: 'tm-exec-1',
    profileKey: 'sakshi-rakhade',
    team: 'Executive Team',
    roleTitle: 'Founder',
    isLeader: true,
    leadershipRole: 'Founder & Executive Lead',
    order: 1,
  },
  {
    id: 'tm-exec-2',
    profileKey: 'piyush-sarve',
    team: 'Executive Team',
    roleTitle: 'Executive Lead',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-exec-3',
    profileKey: 'yash-site',
    team: 'Executive Team',
    roleTitle: 'General Secretary',
    isLeader: false,
    order: 3,
  },
  {
    id: 'tm-exec-4',
    profileKey: 'himanshu-bawane',
    team: 'Executive Team',
    roleTitle: 'Technology & AI Lead',
    isLeader: false,
    order: 4,
  },
  {
    id: 'tm-exec-5',
    profileKey: 'monish-oswal',
    team: 'Executive Team',
    roleTitle: 'Innovation & Projects Lead',
    isLeader: false,
    order: 5,
  },
  {
    id: 'tm-exec-6',
    profileKey: 'shubhangi-mundle',
    team: 'Executive Team',
    roleTitle: 'Entrepreneurship & Startup Lead',
    isLeader: false,
    order: 6,
  },
  {
    id: 'tm-exec-7',
    profileKey: 'sharwari-nimkar',
    team: 'Executive Team',
    roleTitle: 'Events & Community Lead',
    isLeader: false,
    order: 7,
  },
  {
    id: 'tm-exec-8',
    profileKey: 'prathamesh-kharalkar',
    team: 'Executive Team',
    roleTitle: 'Partnerships & Outreach Lead',
    isLeader: false,
    order: 8,
  },

  // 1. Technology & AI Team
  {
    id: 'tm-tech-lead',
    profileKey: 'himanshu-bawane',
    team: 'Technology & AI Team',
    roleTitle: 'Technology & AI Lead',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-tech-1',
    profileKey: 'harshit-vaidya',
    team: 'Technology & AI Team',
    roleTitle: 'Web Development Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-tech-2',
    profileKey: 'nivedita-nandurkar',
    team: 'Technology & AI Team',
    roleTitle: 'AI Associate',
    isLeader: false,
    order: 3,
  },
  {
    id: 'tm-tech-3',
    profileKey: 'kshitij-tagade',
    team: 'Technology & AI Team',
    roleTitle: 'Technology & Systems Associate',
    isLeader: false,
    order: 4,
  },
  {
    id: 'tm-tech-4',
    profileKey: 'abhishek-pahade',
    team: 'Technology & AI Team',
    roleTitle: 'Automation & Development Associate',
    isLeader: false,
    order: 5,
  },

  // 2. Innovation & Projects Team
  {
    id: 'tm-proj-lead',
    profileKey: 'monish-oswal',
    team: 'Innovation & Projects Team',
    roleTitle: 'Innovation & Projects Lead',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-proj-1',
    profileKey: 'mayuresh-ghormade',
    team: 'Innovation & Projects Team',
    roleTitle: 'Innovation Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-proj-2',
    profileKey: 'shreyash-gaikwad',
    team: 'Innovation & Projects Team',
    roleTitle: 'Projects Associate',
    isLeader: false,
    order: 3,
  },
  {
    id: 'tm-proj-3',
    profileKey: 'ayush-gudade',
    team: 'Innovation & Projects Team',
    roleTitle: 'Research & Development Associate',
    isLeader: false,
    order: 4,
  },

  // 3. Entrepreneurship & Startup Team
  {
    id: 'tm-ent-lead',
    profileKey: 'shubhangi-mundle',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Entrepreneurship & Startup Lead',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-ent-1',
    profileKey: 'yashasvi-awari',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Startup & Entrepreneurship Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-ent-2',
    profileKey: 'pradhnya-patil',
    team: 'Entrepreneurship & Startup Team',
    roleTitle: 'Business Research Associate',
    isLeader: false,
    order: 3,
  },

  // 4. Events & Community Team
  {
    id: 'tm-evt-lead',
    profileKey: 'sharwari-nimkar',
    team: 'Events & Community Team',
    roleTitle: 'Events & Community Lead',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-evt-1',
    profileKey: 'tushar-thakre',
    team: 'Events & Community Team',
    roleTitle: 'Events Associate',
    isLeader: false,
    order: 2,
  },

  // 5. Media & Creative Team
  {
    id: 'tm-media-lead',
    profileKey: 'sakshi-rakhade',
    team: 'Media & Creative Team',
    roleTitle: 'Founder & Creative Head',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-media-1',
    profileKey: 'aryan-patil',
    team: 'Media & Creative Team',
    roleTitle: 'Video & Media Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-media-2',
    profileKey: 'pratham-gawande',
    team: 'Media & Creative Team',
    roleTitle: 'Photography & Visuals Associate',
    isLeader: false,
    order: 3,
  },

  // 6. Partnerships & Outreach Team
  {
    id: 'tm-part-lead',
    profileKey: 'prathamesh-kharalkar',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Partnerships & Outreach Lead',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-part-1',
    profileKey: 'samiksha-thakre',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Partnerships Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-part-2',
    profileKey: 'aditya-agre',
    team: 'Partnerships & Outreach Team',
    roleTitle: 'Marketing & Communications Associate',
    isLeader: false,
    order: 3,
  },

  // 7. HR / People & Culture Team
  {
    id: 'tm-hr-lead',
    profileKey: 'yash-site',
    team: 'HR / People & Culture Team',
    roleTitle: 'General Secretary & People Head',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-hr-1',
    profileKey: 'ayush-kedar',
    team: 'HR / People & Culture Team',
    roleTitle: 'HR & Recruitment Associate',
    isLeader: false,
    order: 2,
  },

  // 8. Operations & Administration Team
  {
    id: 'tm-ops-lead',
    profileKey: 'yash-site',
    team: 'Operations & Administration Team',
    roleTitle: 'General Secretary & Ops Head',
    isLeader: true,
    leadershipRole: 'Department Head',
    order: 1,
  },
  {
    id: 'tm-ops-1',
    profileKey: 'awdhesh-chorghade',
    team: 'Operations & Administration Team',
    roleTitle: 'Operations Associate',
    isLeader: false,
    order: 2,
  },
  {
    id: 'tm-ops-2',
    profileKey: 'manthan-yawalkar',
    team: 'Operations & Administration Team',
    roleTitle: 'Administration Associate',
    isLeader: false,
    order: 3,
  },
]

export const OFFICIAL_ORDER_MAP = new Map(
  OFFICIAL_TEAM_PLACEMENTS.map((entry) => [entry.id, entry.order]),
)

export function buildOfficialTeamMembers(): ClubTeamMember[] {
  return OFFICIAL_TEAM_PLACEMENTS.map((entry) => {
    const profile = OFFICIAL_MEMBER_PROFILES[entry.profileKey]
    const caption = entry.caption ?? profile.caption
    return {
      id: entry.id,
      name: profile.name,
      email: '',
      team: entry.team,
      roleTitle: entry.roleTitle,
      isLeader: entry.isLeader,
      ...(entry.leadershipRole ? { leadershipRole: entry.leadershipRole } : {}),
      status: 'Active',
      ...(caption ? { bio: caption } : {}),
      ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
      ...(profile.github ? { github: profile.github } : {}),
      ...(profile.linkedin ? { linkedin: profile.linkedin } : {}),
    }
  })
}
