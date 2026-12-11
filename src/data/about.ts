export interface ExecutiveMember {
  id: string
  name: string
  designation: string
  photoUrl: string
  email?: string
  github?: string
  linkedin?: string
}

/** Neutral placeholder portrait (4:5) used until a real profile photo is set. */
function makePortraitDataUri(initials: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#29211e"/><stop offset="100%" stop-color="#1d1816"/></linearGradient></defs><rect width="480" height="600" fill="url(#g)"/><circle cx="240" cy="300" r="160" fill="none" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.35"/><circle cx="240" cy="286" r="74" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.8"/><path d="M96 600c14-96 70-148 144-148s130 52 144 148" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.65"/><text x="240" y="300" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="46" font-weight="600" fill="#f3eadc">${initials}</text></svg>`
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

export const founder: ExecutiveMember = {
  id: 'founder-sakshi-rakhade',
  name: 'Sakshi Rakhade',
  designation: 'Founder',
  photoUrl: makePortraitDataUri('SR', '#d9a34e'),
}

export const executiveTeam: ExecutiveMember[] = [
  {
    id: 'exec-yash-site',
    name: 'Yash Site',
    designation: 'General Secretary',
    photoUrl: makePortraitDataUri('YS', '#d9a34e'),
    email: 'yashsite9@gmail.com',
    github: 'https://github.com/Siteyash',
    linkedin: 'https://www.linkedin.com/in/yash-site-5a52ab375',
  },
  {
    id: 'exec-piyush-sarve',
    name: 'Piyush Sarve',
    designation: 'Executive Lead',
    photoUrl: makePortraitDataUri('PS', '#b99be8'),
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
