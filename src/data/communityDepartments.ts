import { Briefcase, Cpu, FlaskConical, GraduationCap, Rocket, Users } from 'lucide-react'

export const communityDepartments = [
  {
    icon: Cpu,
    title: 'Technology & AI',
    description: 'Explore software, emerging technologies and AI through practical learning and thoughtful experimentation.',
  },
  {
    icon: Rocket,
    title: 'Innovation & Projects',
    description: 'Shape questions into prototypes and projects, working across disciplines from early idea to iteration.',
  },
  {
    icon: FlaskConical,
    title: 'Research & Knowledge',
    description: 'Build a habit of inquiry by exploring research, sharing what is learned and connecting knowledge to practical challenges.',
  },
  {
    icon: Briefcase,
    title: 'Entrepreneurship & Startups',
    description: 'Explore how ideas can become sustainable ventures through problem discovery, business thinking and responsible experimentation.',
  },
  {
    icon: Users,
    title: 'Events & Community',
    description: 'Create spaces for people to exchange perspectives, learn together and take part in INNOVANTA initiatives.',
  },
  {
    icon: GraduationCap,
    title: 'Partnerships & Outreach',
    description: 'Connect student talent with organizations, communities and opportunities to collaborate on meaningful work.',
  },
] as const
