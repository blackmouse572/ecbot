---
name: changelog-entry
description: 'Write the "Có gì mới" (What''s new) entry users see in the app. Use when a feat or fix PR changes something users will notice, or when the pre-push changelog reminder fires.'
metadata:
  internal: true
---

# Changelog entry

Users see these entries in the app's "Có gì mới" dialog (`apps/app/src/components/changelog`). One markdown file per shipped feature, in the same PR as the feature. An admin edits the copy, and adds a cover if they want one, in the PR before merge, so write a good first draft, not a final one.

## When to write one

Write one when a `feat` PR changes what a shop owner or their staff can see or do (new features and enhancements), or a `fix` PR fixes a bug users ran into or reported. Skip it, and say why in the PR description, for: chores, refactors, admin-only or developer-only work (API, MCP, scripts, CI), fixes users never noticed, and parts of a feature split across PRs (write the entry in the PR that makes it usable). The pre-push hook reminds you; it never blocks.

## File

`apps/app/src/components/changelog/entries/<YYYY-MM-DD>-<slug>.md`, dated the day you write it. The slug names the feature in a few kebab-case words (`bulk-tag-customers`), since the PR number may not exist yet. Copy the shape of an existing entry:

```md
---
date: 2026-12-14
kind: new
route: dashboard
---

## vi

### Việc cần bạn xử lý, ngay trên Tổng quan

Khách đang chờ bạn, khách hỏi giá mà chưa chốt và câu hỏi Agent chưa trả lời được, gom ở đầu trang Tổng quan.

[Mở Tổng quan]

## en

### Things that need you, on Overview

Customers waiting for you, customers who asked the price but haven't bought, and questions your agent couldn't answer, all at the top of Overview.

[Open Overview]
```

- `kind`: `new` for something users couldn't do before, `improved` for something that works better, `fixed` for a bug users hit (say what works now, not what was broken in the code).
- `route`: optional, a value of `ROUTES` in `apps/app/src/routes/constants.ts` for the page where users find the feature. Pick a page every member can open (not create, edit, sign-in or settings sub-pages). With a route, both languages end with a `[link label]` line ("Mở …" / "Open …"); without one, leave the line out.
- Title: what the user gets, under 60 characters. Body: one or two sentences on what changed and where to find it. No feature names from the code, no "we're excited", no em dash.
- Vietnamese first and natural, not translated word by word. Say "Agent", never "trợ lý" or "chatbot". Follow the DESIGN.md §2 glossary.

## Cover picture (optional)

A cover sits above the entry's title in the dialog. Add one only when the admin asks for it in the PR, or the PR already has a screenshot worth showing.

- Save it next to the entry with the same name: `entries/<YYYY-MM-DD>-<slug>.webp` (`.png` or `.jpg` also work). No front matter needed.
- 2:1, about 1040×520, at most 300 KB (`cwebp -q 80`). The dialog crops anything else to 2:1.
- Prefer a real screenshot of the feature: run the app locally and take it with Playwright at deviceScaleFactor 2, with demo data and no real customer names.
- Generating a picture with an AI image tool costs money: ask the admin first and say the price. Keep it plain, on the app's light theme, with no words in the picture (the title is right below it).

## Check

`pnpm --filter app exec vitest run src/components/changelog` parses every entry and enforces the rules above (format, route, links, em dash, vi wording, cover name and size).
