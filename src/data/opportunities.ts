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
    id: 'opportunity-placeholder',
    title: 'Opportunity details coming soon',
    organization: 'To be confirmed',
    category: 'To be confirmed',
    description: 'A verified opportunity listing will appear here when details are shared by an organization or community member.',
    eligibility: 'To be confirmed',
    deadline: 'Not provided',
    applicationUrl: null,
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
