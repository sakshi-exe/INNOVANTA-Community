# INNOVANTA Community

**A Student-Led Open Innovation Ecosystem**

[![React](https://img.shields.io/badge/React-18%2B-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Enabled-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-Powered-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Supabase](https://img.shields.io/badge/Backend-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Deployment](https://img.shields.io/badge/Deployment-Vercel-black?logo=vercel)](https://vercel.com/)

**Live Website:** https://innovanta-community.vercel.app/

---

## Overview

INNOVANTA is a student-led open innovation ecosystem built to bring together curious minds, developers, creators, innovators, and community builders.

The platform serves as a central digital space to discover events, explore projects, connect with the community, access opportunities, and collaborate on ideas.

Our goal is to create an environment where students move beyond learning technology and start building meaningful solutions together.

## Core Modules

| Module | Description |
|---|---|
| Home | Introduction to the INNOVANTA ecosystem |
| Events | Explore upcoming events, event details, and registrations |
| Projects | Discover projects and innovation initiatives |
| Opportunities | Access opportunities for learning and collaboration |
| Community | Explore the community and its activities |
| Collaborate | Connect and participate in collaborative initiatives |
| Contact | Reach out to the INNOVANTA team |
| Authentication | User authentication and access management |
| Admin Dashboard | Administrative tools and platform management |

## Technology Stack

**Frontend**
- React
- TypeScript
- Vite
- CSS

**Backend & Services**
- Supabase
- Supabase Authentication
- Supabase Database
- Supabase Storage

**Deployment & Development**
- Git and GitHub
- Vercel
- npm

## Getting Started

Follow these steps to run the project locally.

### Prerequisites

Make sure you have installed:

- Node.js (LTS recommended)
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/sakshi-exe/INNOVANTA-Community.git
```

### 2. Navigate to the Project

```bash
cd INNOVANTA-Community
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory.

Refer to the project's existing `.env.example` or configuration files for the exact variable names and required values.

Never commit private API keys, database credentials, or service-role keys to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

### 6. Create a Production Build

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Project Structure

The repository is organized around the application's frontend, shared components, data, and backend integration.

```text
INNOVANTA-Community/
│
├── public/                 # Static assets
├── src/
│   ├── assets/             # Images, logos and media
│   ├── components/         # Reusable UI components
│   ├── pages/              # Application pages
│   ├── data/               # Application data
│   ├── lib/                # Shared libraries and integrations
│   ├── hooks/              # Custom React hooks
│   ├── App.tsx             # Main application component
│   └── main.tsx            # Application entry point
│
├── supabase/               # Supabase configuration and migrations
├── .env.example            # Environment variable template (if present)
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

*Note: The structure above is a high-level reference. Actual folders and files may vary as the project evolves.*

## Development Workflow

We follow a branch-based workflow to keep development organized.

1. Create a feature branch from `main`.
2. Implement changes within the relevant module.
3. Test the functionality locally.
4. Run the production build.
5. Open a Pull Request for review.
6. Merge approved changes into `main`.

Example:

```bash
git checkout main
git pull origin main

git checkout -b feature/your-feature-name

# Make your changes

npm run build

git add .
git commit -m "feat: describe your changes"
git push origin feature/your-feature-name
```

## Deployment

The website is hosted through **Vercel**, with the GitHub repository serving as the source for deployment.

For deployment:
1. Connect the GitHub repository to Vercel.
2. Configure the required environment variables.
3. Set the production branch to `main`.
4. Use the Vite build command: `npm run build`.
5. Deploy and verify the production build.

**Live Deployment:** https://innovanta-community.vercel.app/

## Security

- Never commit `.env` files containing secrets.
- Keep Supabase service-role credentials server-side.
- Apply appropriate database access policies.
- Protect administrative routes and privileged operations.
- Review changes before merging into the production branch.

## Contributing

Contributions, ideas, and improvements are welcome.

If you would like to contribute:

1. Fork the repository.
2. Create a new feature branch.
3. Make your changes.
4. Test your implementation.
5. Submit a Pull Request with a clear description.

Please keep contributions focused, maintainable, and consistent with the existing codebase.

## About INNOVANTA

INNOVANTA is more than a digital platform. It is an initiative to encourage innovation, collaboration, technical exploration, and student-led execution.

**Think. Build. Innovate. Together.**

---

**Maintained by the INNOVANTA Community Team**

Website: https://innovanta-community.vercel.app/

GitHub: https://github.com/sakshi-exe/INNOVANTA-Community

