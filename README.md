# Frannberry Schools

A full-stack portal for the Frannberry trust: **Nursery**, **Primary**, and **Secondary**. The stack is a **NestJS** API, a **Next.js** portal, **Prisma**, **PostgreSQL**, **Redis**, and **MinIO**.

The build order is in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md). Steps 1–8 are done.

## Architecture

```
FRANNBERRY_SCHOOL/
├── backend/          # NestJS API (TypeScript)
├── frontend/         # Next.js App Router (TypeScript, Tailwind CSS)
├── scripts/          # Setup automation
└── docker-compose.yml
```

## Tech Stack

| Layer      | Technology                                   |
| ---------- | -------------------------------------------- |
| Backend    | NestJS, Prisma ORM, Passport JWT, Socket.IO  |
| Frontend   | Next.js 14 (App Router), Tailwind CSS        |
| Database   | PostgreSQL 15                                 |
| Cache      | Redis 7                                       |
| Storage    | MinIO (S3-compatible)                         |
| Auth       | JWT + hashed refresh tokens, encrypted TOTP, backup codes |

## Prerequisites

- **Node.js** 18+
- **Docker** & **Docker Compose**
- **npm** 9+

## Quick Start

```bash
# 1. Clone the repository
git clone <repo-url> && cd FRANNBERRY_SCHOOL

# 2. Run the setup script (starts Docker, installs deps, runs migrations & seed)
chmod +x scripts/setup.sh
./scripts/setup.sh

# 3. Start the backend
cd backend && npm run start:dev

# 4. Start the frontend (in a new terminal)
cd frontend && npm run dev
```

- **Backend API**: http://localhost:4000
- **Swagger Docs**: http://localhost:4000/api/docs
- **Frontend**: http://localhost:3000

## The three schools

| School    | Ages  | Key stages        | Pupils can sign in |
| --------- | ----- | ----------------- | ------------------ |
| Nursery   | 2–4   | EYFS              | No. Pupil record only |
| Primary   | 4–11  | EYFS, KS1, KS2    | Yes. Reception stays here and is still EYFS |
| Secondary | 11–18 | KS3, KS4, KS5     | Yes |

Each school has one headteacher (`HEAD`). That account is not the office `ADMIN` account. A class that pairs a school with a key stage it does not teach is rejected.

David Smith (`david.smith@example.com`) is the parent of Poppy (Nursery, no login), Isla (Primary), and Oliver (Secondary). Poppy’s pupil record is the page a parent opens, because she cannot sign in. Each headteacher’s dashboard shows only their own school. Attendance, the timetable, announcements, and report cards follow the pupil’s school and key stage.

## Demo Credentials

Heads, office admins, and teachers must confirm an authenticator before the rest of the portal opens. That first session can only set up MFA or sign out, and those roles cannot turn MFA off. Parents, pupils, and other staff may turn it on if they want to. Five failed sign-ins lock an account for 15 minutes. A successful password reset clears the lock.

| Role    | Email                              | Password    |
| ------- | ---------------------------------- | ----------- |
| Admin   | admin@frannberry.school            | Admin123!   |
| Nursery head | helen.green@frannberry.school | Head123!    |
| Primary head | priya.shah@frannberry.school   | Head123!    |
| Secondary head | samuel.adeyemi@frannberry.school | Head123! |
| Teacher | j.williams@frannberry.school       | Teacher123! |
| Pupil   | oliver.smith@frannberry.school     | Student123! |
| Parent  | david.smith@example.com            | Parent123!  |
| Staff   | r.okonkwo@frannberry.school        | Staff123!   |

## Backend Modules

- **Auth** — Login, hashed refresh tokens, encrypted TOTP, eight single-use backup codes, sign-in lockout, password reset in its own table
- **School** — `GET /api/v1/school/phases` (public), `GET /api/v1/school/me`, `GET /api/v1/school/dashboard` (the signed-in head’s own school), and `GET /api/v1/school/children/:studentId` (a parent’s own child, including a nursery child who cannot sign in)
- **Admissions** — `POST /api/v1/admissions/applications` (public). A headteacher reviews their own school. The office reviews every school. A Nursery place has a pupil record and no login. Primary and Secondary places can include a login.
- **Reports** — `GET /api/v1/reports/trust` is the office admin’s report across Nursery, Primary, and Secondary. A headteacher does not receive it, and the office account is not a headteacher.
- **Users** — Profile retrieval, role-specific data
- **Admin** — User CRUD, class placement by school and key stage, terms, grading scales, invite codes
- **Assignments** — A Primary or Secondary class assignment. A pupil submits only their own class. Nursery work stays an observation. A headteacher sees their school (`GET /api/v1/assignments`).
- **Results** — Scores stay hidden until a teacher or the headteacher of that school releases them. Nursery progress is an observation, not a score (`GET /api/v1/results/family`, `GET /api/v1/results/teaching`).
- **Safeguarding and collection** — Notes stay with the school and are not shown to families. A parent names who may collect their child (`GET /api/v1/safeguarding/notes`, `GET /api/v1/collection/permissions`).
- **Messaging** — Contact rules, thread purpose/school/child, unread counts, and the weekly message allowance in West Africa Time (`GET /api/v1/messaging/contacts`, `POST /api/v1/messaging/conversations`, `GET /api/v1/messaging/conversations/:id/allowance`)
- **Announcements** — Scoped announcements (school, class, role-based)
- **CMS** — Blog posts and gallery image management
- **File Storage** — Upload to MinIO with Prisma attachment records
- **Audit** — Each audit row is chained to the hash before it. `GET /api/v1/admin/audit-logs/verify` tells the office whether the chain is intact.
- **Pupil export** — `GET /api/v1/reports/export/pupils` includes nursery children who cannot sign in.
- **Search** — `GET /api/v1/search?q=` finds a pupil from the pupil record, including a nursery child who cannot sign in, and only inside the viewer’s school or children.
- **Progress** — `GET /api/v1/analytics/student/:studentId` shows released scores to a family. Nursery progress is an observation. A headteacher sees their school, including drafts.
- **Fees** — A fee belongs to one school and is charged in naira. A parent sees each child, including a nursery child. A headteacher sees their school. The office records payments (`GET /api/v1/fees/my`, `GET /api/v1/fees/invoices`).

## Frontend Pages

### Public Pages
- **/** — Home page naming Nursery, Primary, and Secondary
- **/about** — Mission, values, leadership, facilities
- **/admissions** — Apply to Nursery, Primary, or Secondary
- **/blog** — News and blog posts (fetched from CMS API)
- **/gallery** — Photo gallery (fetched from CMS API)
- **/contact** — Contact information and enquiry form
- **/login** — Authentication with MFA support

### Portal Pages (authenticated)
- **/portal** — Role-specific dashboard. A headteacher sees only their own school. The office admin sees the trust report and is not a headteacher.
- **/portal/reports** — Office report for Nursery, Primary, and Secondary.
- **/portal/admissions** — Review applications. A headteacher sees their school. The office sees Nursery, Primary, and Secondary.
- **/portal/children** — A parent’s children. A nursery child opens as a pupil record because they cannot sign in.
- **/portal/announcements** — View all announcements
- **/portal/messages** — Real-time messaging with conversation list
- **/portal/fees** — School fees in naira. A parent sees one group per child. The office records a payment.
- **/portal/assignments** — Assignments for a pupil’s own class. Nursery work stays an observation.
- **/portal/conferences** — Parent meetings in the child’s school, including a nursery child who cannot sign in.
- **/portal/results** — Released scores for families. Staff see drafts and can release them. Nursery progress is an observation.
- **/portal/safeguarding** — School notes. Families do not see this page.
- **/portal/collection** — Adults a parent has named to collect a child. The child’s school can read the list.
- **/portal/users** — User management with role filtering (Admin only)
- **/portal/classes** — Class overview with subjects and students (Admin only)

## Database Schema

Managed with Prisma. Key models:

- `User`, `TeacherProfile`, `StudentProfile`, `ParentProfile`, `StaffProfile`
- `AcademicSession`, `Term`, `Class`, `Subject`
- `Assignment`, `Submission`, `Result`, `GradingScale`
- `Announcement`, `Conversation`, `Message`
- `BlogPost`, `GalleryImage`, `FileAttachment`
- `AuditLog`, `InviteCode`

Run `npx prisma studio` from the `backend/` directory to explore the database visually.

## Environment Variables

Copy the example and adjust as needed:

```bash
cp backend/.env.example backend/.env
```

Key variables:

| Variable            | Default                                     |
| ------------------- | ------------------------------------------- |
| DATABASE_URL        | postgresql://frannberry:frannberry@localhost:5432/frannberry |
| JWT_SECRET          | super-secret-jwt-key-change-in-production   |
| MFA_ENCRYPTION_KEY  | change-me-mfa-encryption-key                |
| REDIS_URL           | redis://localhost:6379                       |
| S3_ENDPOINT         | http://localhost:9000                         |
| S3_ACCESS_KEY       | frannberry_minio                              |
| S3_SECRET_KEY       | frannberry_minio_secret                       |

## Scripts

| Command                         | Description                        |
| ------------------------------- | ---------------------------------- |
| `./scripts/setup.sh`            | Full environment setup             |
| `cd backend && npm run start:dev` | Start backend in dev mode        |
| `cd frontend && npm run dev`    | Start frontend in dev mode         |
| `cd backend && npx prisma studio` | Open Prisma database browser     |
| `cd backend && npx prisma db seed` | Re-seed the database            |
| `cd backend && npm test` | Phase, contact, allowance, and account-security tests |

## Licence

Private — Frannberry School.
