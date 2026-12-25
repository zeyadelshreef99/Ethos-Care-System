# Field Visits (النزولات) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Temporary field-visit links that let volunteers register new cases without an account, with an automatic visit report and volunteer statistics.

**Architecture:** A new `field-visits` Nest module owns visits, volunteers and link access. Staff routes (`/field-visits`) use the existing guards; volunteer routes (`/visit-links/:token`) use a separate JWT that staff routes reject. A visit's status and report are computed from its dates and cases, so no scheduler is needed. The volunteer page reuses `CaseIntakeForm` with a `visit` prop.

**Tech Stack:** NestJS 11, Prisma 6 / PostgreSQL, Next.js 16, React 19. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-25-field-visits-design.md`

## Global Constraints
- No response on `/visit-links` contains case or family data, ids included.
- An existing family's row and members are never written by a volunteer submission.
- Grace for cases written before closing: 24 hours. Late cases are flagged.
- CASE_WORKER sees own visits only (404 otherwise); ADMIN/CEO see all.
- Migration is additive only and must run before the new backend is deployed.
- UI copy is Arabic, using the existing tokens and components.
- `JWT_SECRET` (16+ chars) must be set to run the backend test suite.

## Review Focus
1. Same case sent twice after a dropped connection: one case (Task 2).
2. Malformed `formData` from a link holder: 400, and the dashboard still loads (Task 2).
3. Mobile typed as `٠١٠...`, `+20 10...` or with spaces: same volunteer (Task 1).
4. Case added to the offline queue while the queue is flushing: not lost (Task 4).
5. Two volunteers register the same national ID at once: one family, two cases (Task 2).

---

### Task 1: Visits, links and volunteer entry

**Files:** modify `prisma/schema.prisma`, `src/app.module.ts`; create `prisma/migrations/20261225120000_add_field_visits/migration.sql`, `src/field-visits/{field-visits.module,field-visits.controller,visit-links.controller,field-visits.service,visit-rules}.ts`, `src/field-visits/dto/*.ts`; test `src/field-visits/{visit-rules,field-visits.service}.spec.ts`.

**Interfaces — produces:**
- Models `FieldVisit {id,name,place?,token unique,endsAt,closedAt?,createdById?,createdAt}`, `VisitVolunteer {id,name,phone unique}`, `VisitParticipant {id,visitId,volunteerId}` unique per pair. `Case` gains `visitId?`, `visitParticipantId?`, `submissionId? unique`, `visitLate Boolean=false`, `visitNewFamily Boolean=false`.
- `endedAt(visit, now): Date | null`; `submissionVerdict(visit, writtenAt, now): 'OK' | 'LATE' | 'CLOSED'`; `normalizePhone(raw): string | null`; `latinDigits(raw): string`.
- `POST/GET /field-visits`, `GET/PATCH /field-visits/:id`, `POST /field-visits/:id/close`; `GET /visit-links/:token`, `GET :token/locations`, `POST :token/join -> {session, sent}`, `GET :token/me -> {sent}`.

- [x] Tests: `endedAt` returns the earlier of `closedAt`/`endsAt`, null while open; verdict is OK while open, LATE when written before the end and within 24h, CLOSED when written after or past 24h; three phone spellings give `01012345678`, `123` gives null; a researcher reading another's visit gets NotFound; joining a closed visit is refused; end time in the past is refused.
- [x] Run `npx jest field-visits visit-rules`; expect failure (modules missing).
- [x] Implement. Token is 24 random bytes, base64url. Session JWT is `{kind:'visit', pid}`, 30 days. A later end time reopens a closed visit. A known phone keeps its first stored name.
- [x] Run tests; expect pass. Apply the migration to a database holding the old schema; `prisma migrate diff` reports no difference. Commit.

### Task 2: Volunteer case submission

**Files:** create `src/field-visits/volunteer-form.ts`; modify `src/cases/cases.service.ts`, `field-visits.service.ts`, `visit-links.controller.ts`; test `volunteer-form.spec.ts`, `cases.service.spec.ts`.

**Interfaces — produces:** `POST /visit-links/:token/cases` body `{submissionId: uuid, writtenAt: ISO, applicantName, nationalId?, caseType, priority?, location?, description?, formData}` returns `{sent}`; `cleanVolunteerForm(formData)` throws 400 on wrong shapes, clears `linkedFamilyId`/`specialistName`, resets `specialistOpinion` to «استكمال الأوراق»; `CasesService.createFromVisit(input)`.

- [x] Tests: existing national ID creates a case and never calls `family.update`, `familyMember.deleteMany` or `createMany`, and records differing written details in the history reason; a repeated `submissionId` creates nothing; `support.items: 5` gives 400; assignee is the opener only when CASE_WORKER.
- [x] Run; expect failure. Implement; retry once on a unique-constraint clash. Run; expect pass. Commit.

### Task 3: Report and statistics

**Files:** create `src/field-visits/visit-report.ts` and spec; modify service and controller.

**Interfaces — produces:** `GET /field-visits/:id` returns `{visit, totals:{volunteers,cases,newFamilies,urgent,missingNationalId,late}, volunteers:[{id,name,phone,cases,approved}], needs:[{name,requested}], cases:[...]}`; `GET /field-visits/stats?days=30|90|365|0` returns `{visits,openVisits,activeVolunteers,cases,approved,volunteers:[{id,name,phone,visits,cases,approved}]}`.

- [x] Tests: totals, volunteers with zero cases listed, needs sorted, approved counts APPROVED/EXECUTION/COMPLETED, active means sent at least one case. Fail, implement, pass, commit.

### Task 4: Volunteer page

**Files:** create `src/app/visit/[token]/page.tsx`, `src/services/visits.service.ts`; modify `useOfflineDraft.ts` (`queueKey` option; remove entries one by one after each send), `CaseIntakeForm.tsx` (`visit` prop: `{submit, loadLocations}`; hides staff-only fields, adds marital status, requires a 14-digit national ID when given), `types/api.ts`.

- [x] Implement with an axios client that has no staff cookie or login redirect. Closed page keeps the form mounted but hidden so queued cases still send. Type check and lint pass. Commit.

### Task 5: Staff pages and dashboard

**Files:** create `src/app/dashboard/visits/page.tsx`, `visits/[id]/page.tsx`, `src/components/dashboard/VisitStats.tsx`; modify `Sidebar.tsx`, `roles.ts`, `dashboard/page.tsx`, `caseLabels.ts`, `Breadcrumbs.tsx`.

- [x] Implement list/open/copy/WhatsApp/extend/close, printable report (case list hidden in print), statistics with period filter. Type check, lint, build pass. Commit.

### Task 6: End-to-end check

- [x] Real PostgreSQL, backend and frontend: open a visit, join, submit online and offline, close, late submission, report, dashboard; confirm link responses carry no family data. Fix what fails, run all tests, push.
