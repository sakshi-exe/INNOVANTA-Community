export type ProjectStatus = 'In progress' | 'Prototype' | 'Shipped'
export type SubmissionKind = 'Collaboration' | 'Prototype' | 'Research' | 'Open source'

export interface ProjectContributor {
  id: string
  name: string
  role: string
  linkedin?: string
  github?: string
}

export interface ProjectItem {
  id: string
  title: string
  track: string
  status: ProjectStatus
  summary: string
  contributors: ProjectContributor[]
  repoUrl?: string
}

export interface ProjectSubmission {
  id: string
  title: string
  kind: SubmissionKind
  summary: string
  proposerName: string
  proposerEmail: string
  linkedin?: string
  github?: string
  submittedAt: string
  reviewStatus: 'Pending' | 'Approved' | 'Archived'
}

export const PROJECTS_STORAGE_KEY = 'innovanta-projects-v1'
export const SUBMISSIONS_STORAGE_KEY = 'innovanta-project-submissions-v1'

export const defaultProjects: ProjectItem[] = [
  {
    id: 'campus-pulse-ai',
    title: 'Campus Pulse AI',
    track: 'Technology and AI',
    status: 'In progress',
    summary:
      'An open-source campus knowledge assistant indexing student research notes, lab schedules, and community announcements.',
    repoUrl: 'https://github.com/sakshi-exe/INNOVANTA-Community',
    contributors: [
      {
        id: 'c-1',
        name: 'Sakshi',
        role: 'Ecosystem & Product Lead',
        linkedin: 'https://www.linkedin.com/',
        github: 'https://github.com/sakshi-exe',
      },
      {
        id: 'c-2',
        name: 'Aarav Mehta',
        role: 'ML & Retrieval Engineer',
        linkedin: 'https://www.linkedin.com/',
        github: 'https://github.com/',
      },
    ],
  },
  {
    id: 'open-hardware-bench',
    title: 'Open Hardware Bench',
    track: 'Innovation and Projects',
    status: 'Prototype',
    summary:
      'Modular low-cost sensor node kit for student IoT workshops, complete with open schematics and browser telemetry.',
    contributors: [
      {
        id: 'c-3',
        name: 'Rohan Nair',
        role: 'Embedded Systems',
        linkedin: 'https://www.linkedin.com/',
        github: 'https://github.com/',
      },
      {
        id: 'c-4',
        name: 'Diya Kulkarni',
        role: 'Industrial & UI Design',
        linkedin: 'https://www.linkedin.com/',
        github: 'https://github.com/',
      },
    ],
  },
  {
    id: 'innovanta-events-portal',
    title: 'INNOVANTA Events & Pass Engine',
    track: 'Events and Community',
    status: 'Shipped',
    summary:
      'Community event hub featuring an interactive schedule calendar, digital QR event passes, and door check-in workflow.',
    repoUrl: 'https://github.com/sakshi-exe/INNOVANTA-Community',
    contributors: [
      {
        id: 'c-5',
        name: 'Monish Oswal',
        role: 'Frontend & Systems',
        linkedin: 'https://www.linkedin.com/',
        github: 'https://github.com/',
      },
    ],
  },
]

export const defaultSubmissions: ProjectSubmission[] = [
  {
    id: 'sub-1',
    title: 'Peer Research Matcher',
    kind: 'Collaboration',
    summary:
      'Match students working on adjacent thesis or side-project topics for weekly critique circles.',
    proposerName: 'Kiran Rao',
    proposerEmail: 'kiran@example.com',
    linkedin: 'https://www.linkedin.com/',
    github: 'https://github.com/',
    submittedAt: '2026-11-28T10:00:00Z',
    reviewStatus: 'Pending',
  },
]
