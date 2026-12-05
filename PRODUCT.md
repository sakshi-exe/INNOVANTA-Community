# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Student builders, researchers, entrepreneurs, and creative minds looking to discover and attend events, collaborate on real-world projects, explore opportunities, and connect with peers. Secondary operators include community leads and admins managing events, check-ins, and project showcases.

## Product Purpose

INNOVANTA is an open innovation ecosystem web application ("Manifest · Build · Impact") that turns shared curiosity into real-world experiences by connecting community members with events, interactive project catalogs, opportunities, and collaboration pathways.

## Positioning

A student-led open innovation ecosystem that combines editorial storytelling with live community tooling—bringing together event discovery, digital event passes and check-in, an interactive project catalog, and role-based member/admin workflows in one unified space.

## Operating Context

- **Primary public surfaces:** Home (`/`), About (`/about`), Events (`/events` with calendar, digital pass, check-in desk, and event gallery), Projects (`/projects`), Opportunities (`/opportunities`), Community (`/community`), Collaborate (`/collaborate`), and Contact (`/contact`).
- **Authenticated & operator surfaces:** Login/Signup/Password flows (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`) and role-based Admin Dashboard (`/admin`).
- **Tech & backend integrations:** Vite 8 + React 19 + TypeScript + React Router 7 + Framer Motion + Lucide React, backed by Supabase (`@supabase/supabase-js`) for auth/data and Formspree (`@formspree/react`) for collaboration/contact forms.

## Capabilities and Constraints

- Preserve existing routes, hash links (`/about#ecosystem`, `#our-story`, `#recruitment`, `#enquiry`), light/dark theme persistence (`innovanta-theme`), and `AnimatePresence` route transitions.
- Preserve existing Supabase auth, role-based access, Digital Pass / Check-In flows, and Formspree integrations.
- Do not fabricate testimonials, metrics, partner claims, or unverified event/project data.

## Brand Commitments

- **Name & Motto:** INNOVANTA — *Manifest · Build · Impact*.
- **Identity:** Warm editorial cream (`#f5efe5`) and dark brown (`#1d1816`) palette with gold accent (`--gold`), Space Grotesk (`--heading`), DM Mono (`--mono`), and Cormorant Garamond (`--serif`) typography.
- **Logo asset:** `/assets/innovanta-logo.png`.

## Evidence on Hand

- Live codebase data modules in `src/data/` (`events.ts`, `projects.ts`, `opportunities.ts`, `communityDepartments.ts`, `attendees.ts`, `nav.ts`, `recruitmentStatus.ts`).
- Visual assets in `public/assets/` including `/assets/innovanta-logo.png`.
- No external testimonials or third-party press claims are present in the repository; do not invent any.

## Product Principles

1. **Curiosity to execution:** Every surface should make the path from discovering an idea to joining an event or shipping a project immediately clear.
2. **Editorial calm with purposeful motion:** Keep the warm, legible editorial hierarchy intact while using motion to clarify interaction and spatial continuity.
3. **Real community utility:** Prioritize working flows—event discovery, passes, project browsing, and collaboration—over decorative filler.
