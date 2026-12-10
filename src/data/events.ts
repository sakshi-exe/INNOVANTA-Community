export type RegistrationStatus = 'OPEN' | 'CLOSED' | 'COMING SOON'

export interface EventMediaItem {
  id: string
  type: 'photo' | 'video'
  title: string
  caption: string
  url?: string
}

export interface UpcomingEvent {
  id: string
  name: string
  category: string
  posterTag: string
  posterImage?: string
  calendarDate: string // YYYY-MM-DD
  date: string
  time: string
  format: 'In-Person' | 'Online' | 'Hybrid'
  venue: string
  description: string
  registrationDeadline?: string
  status: RegistrationStatus
  registrationUrl?: string
  registrationPlatform?: string
  media?: EventMediaItem[]
}

export interface PastEventHighlight {
  id: string
  name: string
  calendarDate: string // YYYY-MM-DD
  date: string
  venue: string
  description: string
  highlights: string[]
  speakers: string[]
  collaborators: string[]
  communities: string[]
  outcomes: string[]
  media: EventMediaItem[]
}

/**
 * Admin-friendly event catalog.
 * Edit these arrays directly or use the "Manage Events" drawer on /events
 * to add/update events and export updated JSON.
 */
export const defaultUpcomingEvents: UpcomingEvent[] = [
  {
    id: 'brew-and-build',
    name: 'Brew & Build',
    category: 'Community',
    posterTag: '18.10.26',
    calendarDate: '2026-10-18',
    date: '18 October 2026',
    time: '5:00 PM – 8:30 PM IST',
    format: 'In-Person',
    venue: 'Venue to be announced',
    description:
      'An evening of bold ideas, live prototype demos, coffee-fueled conversations, and collaborative problem-solving around building what comes next.',
    registrationDeadline: '15 October 2026, 11:59 PM',
    status: 'OPEN',
    registrationUrl: 'https://forms.gle/',
    registrationPlatform: 'Official Registration Form',
  },
  {
    id: 'innovation-showcase',
    name: 'Innovation Showcase',
    category: 'Showcase',
    posterTag: 'Q4 2026',
    calendarDate: '2026-11-21',
    date: '21 November 2026 (Tentative)',
    time: 'Time to be announced',
    format: 'Hybrid',
    venue: 'Main Auditorium & Live Stream',
    description:
      'Flagship demo day featuring student-led AI tools, hardware prototypes, and interdisciplinary research projects built across the INNOVANTA ecosystem.',
    registrationDeadline: 'Opens 3 weeks prior to event',
    status: 'COMING SOON',
    registrationPlatform: 'Official Registration Portal',
  },
  {
    id: 'zero-to-ship-sprint',
    name: 'Zero-to-Ship AI Sprint',
    category: 'Workshop',
    posterTag: 'ARCHIVE',
    calendarDate: '2026-09-12',
    date: '12 September 2026',
    time: '10:00 AM – 4:00 PM IST',
    format: 'Online',
    venue: 'Online (Discord & Live Stream)',
    description:
      'Hands-on rapid prototyping sprint taking teams from raw problem statements to deployed AI micro-products in six hours.',
    registrationDeadline: '10 September 2026',
    status: 'CLOSED',
    registrationPlatform: 'Luma',
    media: [
      {
        id: 'sprint-photo-1',
        type: 'photo',
        title: 'Sprint kickoff',
        caption: 'Teams scoping problem statements during the opening hour.',
      },
      {
        id: 'sprint-photo-2',
        type: 'photo',
        title: 'Demo hour',
        caption: 'Live prototype walkthroughs at the six-hour mark.',
      },
    ],
  },
]

export const defaultPastEvents: PastEventHighlight[] = [
  {
    id: 'founders-roundtable-01',
    name: 'INNOVANTA Kickoff & Builders Roundtable',
    calendarDate: '2026-08-22',
    date: '22 August 2026',
    venue: 'Innovation Hub & Hybrid Stream',
    description:
      'Our inaugural gathering uniting student builders, researchers, and mentors to launch INNOVANTA’s six-pillar ecosystem and form the first cross-disciplinary project pods.',
    highlights: [
      'Live lightning pitches from 14 student-led teams',
      'Interactive architecture & product critique tables',
      'Launch of the INNOVANTA Open Research & Build Collective',
    ],
    speakers: ['Sakshi — Ecosystem Lead', 'Student Founders & AI Researchers'],
    collaborators: ['Campus Tech Guild', 'Design & Systems Lab'],
    communities: ['INNOVANTA Core', 'Open Builders Circle', 'AI Explorers'],
    outcomes: [
      '80+ active builders & researchers onboarded',
      '6 interdisciplinary prototype pods formed',
      '3 community-led research tracks initiated',
    ],
    media: [
      {
        id: 'kickoff-photo-1',
        type: 'photo',
        title: 'Keynote & Opening Circle',
        caption: 'Builders gathered around the blueprint table kicking off the first cohort.',
        url: '/assets/about-studio.jpg',
      },
      {
        id: 'kickoff-video-1',
        type: 'video',
        title: 'Lightning Pitch Reel (02:15)',
        caption: 'Highlights from the 14 rapid-fire project pitches and live Q&A.',
      },
      {
        id: 'kickoff-photo-2',
        type: 'photo',
        title: 'Cross-Disciplinary Pod Formation',
        caption: 'Engineers, designers, and researchers pairing up for Q4 builds.',
        url: '/assets/community-enrollment-banner.png',
      },
    ],
  },
]
