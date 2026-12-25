# Field visits (النزولات) — design

Status: approved in conversation, 2026-12-25.

## Why
Case-management volunteers go out on field visits. Today each needs an account
created by hand, and nothing ties their cases to a visit. The case manager wants
to open a temporary link, let volunteers work from it, close it, and get a report.

## Cycle
1. A case manager (CASE_WORKER, CEO, ADMIN) opens a visit: name, place, end time.
   They get a link to share, and can extend or close it at any time.
2. A volunteer opens the link and enters name and mobile. No account, no password.
   The same mobile across visits is the same volunteer.
3. The volunteer registers new cases in one form covering family and case, with no
   field asked twice.
4. The link closes by hand or when its time runs out.
5. The system produces the visit report, printable / saved as PDF.
6. Cases go to the researcher who opened the visit, then the director, through the
   existing lifecycle (DRAFT -> REVIEW -> ...).

## Rules
- Volunteers never see case or family data, including cases they sent. They see
  only how many they have sent. No endpoint reachable by link returns such data.
- If the national ID already exists, the case is attached to that family. The
  volunteer is not told, and the family's stored data is not changed. What the
  volunteer wrote stays on the case.
- No new cases after closing. A case written offline before closing is accepted
  for up to 24 hours after it and marked «وصلت متأخر».
- Resending the same case after a dropped connection must not create a duplicate.
- A researcher sees their own visits; ADMIN/CEO see all.

## Report
Volunteers, cases, new families, urgent cases; cases per volunteer; needs by
support item; missing data (no national ID); late arrivals.

## Dashboard
«النزولات والمتطوعين»: visits, active volunteers, cases per volunteer and share
approved, with a period filter. Existing statistics keep working and include
these cases. ADMIN/CEO see all; a researcher sees only their own visits.

## Non-goals
Prepared lists of families to visit; public volunteer sign-up; volunteer accounts;
changing the researcher or director workflow. The VOLUNTEER account role stays as is.

## Approaches
- **New cases only (picked):** simplest, and exposes no family data through a link.
- **Prepared list of families:** the report could show who was not visited, but
  anyone holding the link would see names and addresses.

## Left to the builder
Token format, session handling, table names, screen details in the existing style.
