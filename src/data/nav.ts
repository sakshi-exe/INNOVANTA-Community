export interface NavItem {
  label: string
  to: string
}

export const nav: NavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Events', to: '/events' },
  { label: 'Projects', to: '/projects' },
  { label: 'Opportunities', to: '/opportunities' },
  { label: 'Community', to: '/community' },
  { label: 'Notices', to: '/notices' },
  { label: 'Admin', to: '/admin' },
]
