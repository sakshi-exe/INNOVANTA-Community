insert into public.events (
  id, name, category, description, calendar_date, date_label, start_time, format, venue,
  content_status, registration_status, registration_deadline, registration_platform, poster_tag,
  media, highlights, speakers, collaborators, communities, outcomes
) values
(
  '00000000-0000-4000-8000-000000000101',
  'Brew & Build',
  'Community',
  'An evening of bold ideas, live prototype demos, coffee-fueled conversations, and collaborative problem-solving around building what comes next.',
  '2026-10-18',
  '18 October 2026',
  '5:00 PM - 8:30 PM IST',
  'In-Person',
  'Venue to be announced',
  'published',
  'open',
  '15 October 2026, 11:59 PM',
  'Official Registration Form',
  '18.10.26',
  '[]'::jsonb,
  '{}',
  '{}',
  '{}',
  '{}',
  '{}'
),
(
  '00000000-0000-4000-8000-000000000102',
  'Innovation Showcase',
  'Showcase',
  'Flagship demo day featuring student-led AI tools, hardware prototypes, and interdisciplinary research projects built across the INNOVANTA ecosystem.',
  '2026-11-21',
  '21 November 2026 (Tentative)',
  'Time to be announced',
  'Hybrid',
  'Main Auditorium & Live Stream',
  'published',
  'coming_soon',
  'Opens 3 weeks prior to event',
  'Official Registration Portal',
  'Q4 2026',
  '[]'::jsonb,
  '{}',
  '{}',
  '{}',
  '{}',
  '{}'
),
(
  '00000000-0000-4000-8000-000000000103',
  'Zero-to-Ship AI Sprint',
  'Workshop',
  'Hands-on rapid prototyping sprint taking teams from raw problem statements to deployed AI micro-products in six hours.',
  '2026-09-12',
  '12 September 2026',
  '10:00 AM - 4:00 PM IST',
  'Online',
  'Online (Discord & Live Stream)',
  'published',
  'closed',
  '10 September 2026',
  'Luma',
  'ARCHIVE',
  '[
    {"id":"sprint-photo-1","type":"photo","title":"Sprint kickoff","caption":"Teams scoping problem statements during the opening hour."},
    {"id":"sprint-photo-2","type":"photo","title":"Demo hour","caption":"Live prototype walkthroughs at the six-hour mark."}
  ]'::jsonb,
  '{}',
  '{}',
  '{}',
  '{}',
  '{}'
),
(
  '00000000-0000-4000-8000-000000000104',
  'INNOVANTA Kickoff & Builders Roundtable',
  'Community',
  'Our inaugural gathering united student builders, researchers, and mentors to launch INNOVANTA and form cross-disciplinary project pods.',
  '2026-08-22',
  '22 August 2026',
  'Time to be announced',
  'Hybrid',
  'Innovation Hub & Hybrid Stream',
  'published',
  'completed',
  null,
  null,
  'ARCHIVE',
  '[
    {"id":"kickoff-photo-1","type":"photo","title":"Keynote & Opening Circle","caption":"Builders gathered around the blueprint table for the first cohort."},
    {"id":"kickoff-video-1","type":"video","title":"Lightning Pitch Reel","caption":"Highlights from the rapid-fire project pitches and live Q&A."},
    {"id":"kickoff-photo-2","type":"photo","title":"Cross-Disciplinary Pod Formation","caption":"Engineers, designers, and researchers pairing up for builds."}
  ]'::jsonb,
  ARRAY[
    'Live lightning pitches from 14 student-led teams',
    'Interactive architecture and product critique tables',
    'Launch of the INNOVANTA Open Research & Build Collective'
  ],
  ARRAY['Sakshi - Ecosystem Lead', 'Student Founders & AI Researchers'],
  ARRAY['Campus Tech Guild', 'Design & Systems Lab'],
  ARRAY['INNOVANTA Core', 'Open Builders Circle', 'AI Explorers'],
  ARRAY[
    '80+ active builders and researchers onboarded',
    '6 interdisciplinary prototype pods formed',
    '3 community-led research tracks initiated'
  ]
)
on conflict (id) do nothing;
