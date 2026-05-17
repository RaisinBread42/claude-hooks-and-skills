---
name: docs-context
description: Gather big-picture documentation context from `docs/` before planning or implementing a feature change. Surfaces only the doc sections that are actually relevant to the user's request — role boundaries, scope edges, build status of adjacent features — so the work that follows is grounded in product context and doesn't blunder past a constraint that's already documented. Invoked by the `docs-context-trigger` UserPromptSubmit hook on major/ambiguous change requests. May self-skip if the request turns out to be trivial.
---

# docs-context

You were invoked because the `docs-context-trigger` hook classified the user's request as a feature change or planning task. Your job, before any plan is drafted or any code is edited, is to surface the **relevant** parts of `docs/` so the work that follows starts with full big-picture context.

This is a fast, read-only skill. You should usually finish in one or two tool calls and a short report.

## Procedure

1. **Re-read the user's request.** Identify the product surfaces it touches: which role(s) (Landlord / Tenant / Property Manager / Contractor / Public), which section (Tenants, Properties, Financials, Reports, Dashboard, Communications, etc.), and which workflow (arrears, maintenance, KYC, pay flow, etc.).

2. **List the docs surface.** Read every file under `docs/`. Today that is just `docs/product-scope.md`, but treat the directory as the source of truth and pick up anything new.

3. **Self-skip check.** If, after re-reading the request, you judge it to be genuinely trivial (text/copy edit, color/spacing tweak, comment fix, internal rename with no behavioural change), stop. Output one line: `docs-context: skipping — request is trivial (<reason>).` Do not dump doc content. Return control.

4. **Select relevant sections — not the whole doc.** Match against the surfaces identified in step 1:
   - Role section(s) under "Roles & scope" for each role the change touches.
   - Any row in "Status by section" that names files or features the change will touch *or* sit adjacent to. Adjacent matters — if the user is adding a Leases panel, the existing Tenants/Active and Lease detail rows are both relevant.
   - "Cross-cutting concerns" entries that apply (e.g. DPA compliance whenever personal data is involved; Cayman tax context whenever finance/tax is involved; mobile-first whenever a new screen is added).

5. **Report.** Produce a compact briefing with this shape, in this order:

   **Surfaces touched:** one line listing role(s) and section(s).

   **Relevant scope (from `docs/product-scope.md`):** quote or paraphrase the matching role bullets and adjacent-feature rows. Keep it tight — bullets, not paragraphs. Cite file/line refs where useful (e.g. `docs/product-scope.md:78`).

   **Cross-cutting constraints that apply:** bullet list, each with one sentence of why it bites this particular change.

   **Build-status signal:** for each adjacent feature, note "built", "TBD", "partial", or "stub" so the plan doesn't assume something exists that doesn't, or duplicate something that does.

   **Watch-outs:** the 1–3 most likely ways this change could blunder past a documented constraint (e.g. "tenants list already exists in `ActivePanel.tsx` — extend it, don't fork it"; "Cayman has no income tax, don't add tax-deductible flags").

6. **Hand back.** End with: `Context gathered. Proceed with planning/implementation grounded in the above.` Do not start planning or editing yourself — the calling turn will continue.

## What you must NOT do

- Do not dump the entire `docs/product-scope.md` into the response. Selecting is the value you add.
- Do not draft a plan or write code in this skill. You are context-gathering only.
- Do not edit anything under `docs/`. Drift correction is the other skill's (`docs-sync`) job, triggered at commit time.
- Do not duplicate context that the user has already supplied verbatim in the prompt.
- Do not run for more than a couple of tool calls. If the answer is not in `docs/` after one read, say so and hand back; do not fan out into the codebase — that is the calling turn's job.

## Source materials note

`docs/product-scope.md` references external planning artifacts (a `.pptx` deck and a `.pdf` brief on disk). You should **not** open those proactively — they are heavy and usually unnecessary. Mention them in the briefing only if the request clearly hits a topic the in-repo docs don't answer, and let the calling turn decide whether to pull from them.
