export const opportunityCategories = [
  {
    title: 'Internships',
    description: 'Explore practical experience and early-career learning.',
    icon: 'internships',
  },
  {
    title: 'Hackathons & Competitions',
    description: 'Take on creative challenges and collaborative problem-solving.',
    icon: 'competitions',
  },
  {
    title: 'Workshops & Bootcamps',
    description: 'Build knowledge through guided sessions and focused learning.',
    icon: 'workshops',
  },
  {
    title: 'Research Opportunities',
    description: 'Discover ways to investigate questions and develop new knowledge.',
    icon: 'research',
  },
  {
    title: 'Startup & Entrepreneurship',
    description: 'Explore venture ideas, startup learning and entrepreneurial skills.',
    icon: 'entrepreneurship',
  },
  {
    title: 'Scholarships & Programs',
    description: 'Find programs that support learning and personal development.',
    icon: 'scholarships',
  },
] as const

export type OpportunityStatus = 'open' | 'closed' | 'pending'

export interface OpportunityListing {
  id: string
  title: string
  organization: string
  category: string
  description: string
  eligibility: string
  deadline: string
  applicationUrl: string | null
  status: OpportunityStatus
}

export const featuredOpportunities: OpportunityListing[] = [
  {
    id: 'innovanta-builder-fellowship',
    title: 'INNOVANTA Core Builder Fellowship',
    organization: 'INNOVANTA Studio',
    category: 'Workshops & Bootcamps',
    description:
      'Hands-on 8-week cohort pairing student engineers and designers to ship open-source campus tools and AI prototypes.',
    eligibility: 'Open to all undergraduate & postgraduate builders',
    deadline: 'Rolling cohort intake',
    applicationUrl: '/community',
    status: 'open',
  },
  {
    id: 'campus-ai-systems-hackathon',
    title: 'Campus AI & Systems Hackathon',
    organization: 'INNOVANTA × Partner Labs',
    category: 'Hackathons & Competitions',
    description:
      '36-hour build sprint focused on applied retrieval systems, developer tooling, and campus automation.',
    eligibility: 'Teams of 2–4 students across any discipline',
    deadline: 'Upcoming semester cycle',
    applicationUrl: '/events',
    status: 'open',
  },
  {
    id: 'open-hardware-residency',
    title: 'Open Hardware & Embedded Lab Residency',
    organization: 'INNOVANTA Hardware Pod',
    category: 'Research Opportunities',
    description:
      'Access lab benches, ESP32/sensor kits, and mentorship to build real-world IoT and robotics demos.',
    eligibility: 'Hardware & Systems enthusiasts',
    deadline: 'Applications opening soon',
    applicationUrl: '/collaborate',
    status: 'pending',
  },
]

export const whyExplore = [
  {
    title: 'Discover opportunities',
    description: 'Find programs, experiences and openings shared with the community.',
    icon: 'discover',
  },
  {
    title: 'Learn new skills',
    description: 'Explore pathways that help you grow through learning and practice.',
    icon: 'skills',
  },
  {
    title: 'Build your portfolio',
    description: 'Turn what you learn into work you can document and share.',
    icon: 'portfolio',
  },
  {
    title: 'Connect with innovators',
    description: 'Meet curious people and discover ways to learn together.',
    icon: 'connect',
  },
] as const
