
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
  calendarDate: string
  date: string
  time: string
  format: 'In-Person' | 'Online' | 'Hybrid'
  venue: string
  description: string
  registrationDeadline?: string
  entryFeePaise?: number
  status: RegistrationStatus
  registrationUrl?: string
  registrationPlatform?: string
  media?: EventMediaItem[]
}

export interface PastEventHighlight {
  id: string
  name: string
  calendarDate: string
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
  id: 'the-other-side',
  name: 'The Other Side',
  category: 'Community',
  posterTag: 'COMING SOON',
  calendarDate: '2027-01-01', // Replace with the confirmed event date
  date: 'Date to be announced',
  time: 'Time to be announced',
  format: 'In-Person',
  venue: 'Nagpur — Venue to be announced',
  description:
    'An intimate community experience designed to bring people together beyond the usual conversations. A space for fresh perspectives, meaningful interactions, new connections, and experiences that stay with you.',
  status: 'COMING SOON',
  registrationPlatform: 'Official Registration Portal',
},
]

export const defaultPastEvents: PastEventHighlight[] = [
  
  // BUILD YOUR FEST STALL
  {
    id: 'build-your-fest-stall',
    name: 'BUILD YOUR FEST STALL',
    calendarDate: '2026-09-30',
    date: '30 September 2026',
    venue: 'Online (Discord & Live Stream)',
    description:
      'A hands-on creative building experience where participants explored AI tools, worked on building their fest stalls, and presented their ideas through a fast-paced 60-second pitch.',
    highlights: [
      'AI Tools Workshop',
      'Build Your Fest Stall activity',
      '60-second idea pitch',
    ],
    speakers: [],
    collaborators: [],
    communities: ['INNOVANTA'],
    outcomes: [],
    media: [],
  },

  // BREW & BUILD
  {
    id: 'brew-and-build',
    name: 'Brew & Build',
    calendarDate: '2026-10-18',
    date: '18 October 2026',
    venue: 'Ofis India, Trimurti Nagar, Nagpur',
    description:
      'An evening of startup stories, conversations, fresh ideas, and meaningful connections. Brew & Build brought together curious minds to exchange perspectives, learn from experiences, and connect with fellow builders.',
    highlights: [
      'Conversations with guests and startup stories',
      'Interactive Q&A session',
      'Networking and community connections',
      'Goodies, prizes, and complimentary drinks',
      'Early Bird tickets: ₹149 | Regular tickets: ₹199',
    ],
    speakers: ['Siddharth Parihar', 'Tushar Pamnani'],
    collaborators: ['Ofis India', 'Hack with India'],
    communities: ['INNOVANTA'],
    outcomes: [],
    media: [],
  },
]
