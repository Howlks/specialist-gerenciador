# Creator courses

> Status: ready · Area: site

## What it does

A creator whose videos the catalog links can show their own course on their creator page: the title, where it is sold, the language of the lessons and "Ver o curso" ("See the course"), which opens the creator's sales page (Hotmart, Kiwify, Udemy, their own site). The community page marks the creator with "tem curso" ("has a course") and lists every course in "Cursos dos criadores" ("Creator courses"), with the same button. The project sells nothing: the purchase and the lessons happen on the creator's page. When the creator offers an affiliate program, the link may be an affiliate link of the person who keeps the project, always marked. The list is curated by hand from a request on GitHub, so nothing is fetched, nothing is paid and no click is counted.

## Rules

R1. The list lives in `data/creator-courses.json`: `{ "version": 1, "courses": [...] }`. Each course has `channel` (a channel of the catalog videos, compared without a trailing slash and in any letter case; YouTube or Instagram, like the creator pages, [community-hub.md](community-hub.md) R15), `title` (1 to 120 characters), `url` (an https address with no space), `lang` (`pt` or `en`, the language of the lessons), and optionally `affiliate` (true or false, false when absent) and `en` (`{ "title" }`, 1 to 120 characters). At most 3 courses per channel and no address twice. The rule is the core's (`creatorCourseProblems`, `readCreatorCourses`).
R2. The data build (`scripts/data.mjs`) checks the file against the channels of the public catalog and stops on any problem, each line starting with `creator-courses:` and the course's number. Without the file there is nothing to check.
R3. The site reads the same file again at build time with the same rule, against the channels of its own creators (`CREATOR_COURSES`), and keeps only the courses that pass, in the file's order: a course with a problem, a repeated address and a fourth course of a channel are left out.
R4. On the creator page ([creator-page.md](creator-page.md) R2), after the header and before "Vídeos": "Curso de <name>" ("Course by <name>"), or "Cursos de <name>" for more than one, with one line saying the course belongs to the creator and that buying it and the lessons happen on the course page. Each course shows its title (the English title in English, when there is one), the sales page's host without "www." and "aulas em português" or "aulas em inglês" ("taught in Portuguese", "taught in English"), and "Ver o curso", which opens the address in a new tab with `noopener noreferrer`; its accessible name adds the title and says it opens a new tab. An affiliate course adds `sponsored` to `rel` and shows the affiliate notice under the button: `en.affiliateNotice` in English, else `affiliates.notice`, else the default text ([support.md](support.md) R11, R18). A creator with no course has no section.
R5. On the community page, a creator with at least one course carries "tem curso" ("has a course") beside the count of videos ([community-hub.md](community-hub.md) R15).
R6. The creator page's closing note has "Mostrar o meu curso aqui" ("Show my course here"), which opens the "Show a creator course" form (`creator-course.yml`, label `course`) in the `community.repository` repository in a new tab, with the title `Creator course · Curso do criador: <name>` and the channel filled in (`creatorCourseUrl`). The form asks for the channel, the sales page, the title, the language, the affiliate program (optional) and two confirmations: the channel is theirs, and nothing secret was pasted. Curation checks the request and edits the file ([CURATION.md](../../CURATION.md), "Creator courses").
R7. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".
R8. On the community page, after the creators and only when there is one, "Cursos dos criadores" ("Creator courses") lists every course of R3 in the file's order, each as in R4 plus "por <name>" ("by <name>") linked to the creator's page. Its line says each course belongs to its creator and that buying it and the lessons happen on the creator's sales page. With no course, the line instead invites a creator of the catalog videos to show their AI course there and on their creator page, says curation checks the request and nothing is charged, and the list is not there. Both end with "Mostrar o meu curso" ("Show my course"), which opens the empty form of R6 in a new tab with `noopener noreferrer` (`creatorCourseFormUrl`). The button is a plain link to the course's `url`: no redirect, tracker or count of clicks of the project's own; the `url` is the creator's sales page or the affiliate link their program gave ([CURATION.md](../../CURATION.md)).

## Files

- `data/creator-courses.json` — the curated list (R1)
- `packages/core/src/creator-courses.ts:75` — `creatorCourseProblems`; `:102` — `readCreatorCourses`; `:127` — `catalogChannels` (R1 to R3)
- `scripts/data.mjs:285` — `creatorCourseProblems`, the build check (R2)
- `apps/web/src/features/community/creator-courses.ts:10` — `CREATOR_COURSES`; `:16` — `coursesOfChannel` (R3)
- `apps/web/src/features/community/CourseList.tsx:32` — `CourseList`: one course with its button and notice, and "por <name>" (R4, R8)
- `apps/web/src/features/community/CreatorPage.tsx:24` — `CreatorPage`: the courses section and the request (R4, R6)
- `apps/web/src/features/community/CommunityHub.tsx:52` — `CommunityHub`: "Cursos dos criadores" (R8)
- `apps/web/src/features/community/Creators.tsx:30` — `Creators`: "tem curso" (R5)
- `apps/web/src/features/community/submit.ts:63` — `creatorCourseUrl` (R6); `:69` — `creatorCourseFormUrl` (R8)
- `.github/ISSUE_TEMPLATE/creator-course.yml` — the request form (R6)
- `scripts/github.mjs:32` — the `course` label (R6)
- `apps/web/src/lib/i18n/texts/community.ts:30` — the `cp.course*` texts, `hub.crCourse` and the `hub.course*` texts (R7, R8)

## Tests

- `packages/core/test/creator-courses.test.ts` — an empty list and a good course; the channel without a slash and in any case; the English title and the affiliate mark; each wrong field; a wrong shape; a repeated address and a fourth course; the host; the channels of a catalog; the real file against the real catalog (R1 to R3).
- `apps/web/test/creator-courses.test.tsx` — the data build reads the file and stops on an unknown channel; the site keeps only its creators' courses; the page with no course, one course, an affiliate course and two courses, in English; the request link; "tem curso" on one creator only; "Cursos dos criadores" with no course, with courses of two creators and an affiliate one, in English, and the empty form link; the texts (R2 to R8).
- `tests/test-github.mjs` — the form's field ids, its labels and its managed label (R6).

## Known failures

- The list starts empty: the courses and the mark show only after the first approved request; until then the community page shows only the invitation (R8).
- The check that the person speaks for the channel is by hand, from what the creator posts on the channel.
- A course's price is not shown: it changes on the sales page without notice.
- Nothing checks later that the sales page still works.
