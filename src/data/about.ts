export interface ExecutiveMember {
  id: string
  name: string
  designation: string
  photoUrl: string
  bio: string
  linkedin?: string
}

function makePortraitDataUri(initials: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#29211e"/><stop offset="100%" stop-color="#1d1816"/></linearGradient></defs><rect width="320" height="320" fill="url(#g)"/><circle cx="160" cy="118" r="46" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.8"/><path d="M78 272c10-48 44-76 82-76s72 28 82 76" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.65"/><text x="160" y="132" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="34" font-weight="600" fill="#f3eadc">${initials}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export const aboutMission =
  'To empower students with opportunities, resources and a collaborative environment where they can learn, innovate, build projects, explore entrepreneurship and create meaningful real-world impact.'

export const aboutVision =
  'To build a collaborative student-led innovation ecosystem that connects talent, ideas, technology and opportunities, enabling students to become creators, problem-solvers and future leaders.'

export const corePhilosophy = [
  {
    num: '01',
    title: 'Manifest',
    body: 'Imagine possibilities, identify problems and envision what can be achieved.',
  },
  {
    num: '02',
    title: 'Build',
    body: 'Turn ideas into projects, solutions, initiatives and experiences through action and collaboration.',
  },
  {
    num: '03',
    title: 'Impact',
    body: 'Create meaningful value for students, communities and the wider ecosystem.',
  },
] as const

export const executiveTeam: ExecutiveMember[] = [
  {
    id: 'exec-sakshi',
    name: 'Sakshi',
    designation: 'Founder & Ecosystem Lead',
    photoUrl: makePortraitDataUri('S', '#d9a34e'),
    bio: 'Leads INNOVANTA’s strategic direction, cross-campus partnerships, and student-first ecosystem programs.',
    linkedin: 'https://www.linkedin.com/',
  },
  {
    id: 'exec-monish',
    name: 'Monish Oswal',
    designation: 'Co-Founder & Technology Lead',
    photoUrl: makePortraitDataUri('MO', '#b99be8'),
    bio: 'Architects INNOVANTA’s engineering platforms, event tooling, and open-source student build infrastructure.',
    linkedin: 'https://www.linkedin.com/',
  },
  {
    id: 'exec-aarav',
    name: 'Aarav Mehta',
    designation: 'Head of Technology & AI',
    photoUrl: makePortraitDataUri('AM', '#d9a34e'),
    bio: 'Guides applied AI research, retrieval systems, and technical mentorship across student engineering pods.',
    linkedin: 'https://www.linkedin.com/',
  },
  {
    id: 'exec-rohan',
    name: 'Rohan Nair',
    designation: 'Head of Innovation & Projects',
    photoUrl: makePortraitDataUri('RN', '#b99be8'),
    bio: 'Oversees prototype sprints, hardware-software showcases, and peer project scoping check-ins.',
    linkedin: 'https://www.linkedin.com/',
  },
  {
    id: 'exec-ananya',
    name: 'Ananya Rao',
    designation: 'Head of Events & Community',
    photoUrl: makePortraitDataUri('AR', '#d9a34e'),
    bio: 'Curates Brew & Build gatherings, speaker salons, and inclusive onboarding experiences for members.',
    linkedin: 'https://www.linkedin.com/',
  },
  {
    id: 'exec-kabir',
    name: 'Kabir Verma',
    designation: 'Head of Research & Knowledge',
    photoUrl: makePortraitDataUri('KV', '#b99be8'),
    bio: 'Drives reading circles, technical synthesis notes, and interdisciplinary academic collaborations.',
  },
]

export const longTermVisionStatement =
  'INNOVANTA aims to expand opportunities for students through interdisciplinary collaboration, research, technology development, entrepreneurship, industry engagement and community-driven initiatives.'

export const longTermPillars = [
  'Interdisciplinary Collaboration',
  'Applied Research',
  'Technology Development',
  'Entrepreneurship & Ventures',
  'Industry Engagement',
  'Community-Driven Initiatives',
] as const
