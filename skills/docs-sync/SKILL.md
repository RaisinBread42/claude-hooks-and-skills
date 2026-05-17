---
name: docs-sync
description: Evaluate current code changes (vs HEAD or vs upstream) against the project's documentation in `docs/` and decide whether any docs need updating. Triggered by the docs-sync-gate hook before `git commit` / `git push`. Drafts changes, requires explicit user approval, then records the evaluation in `.claude/.docs-sync-state` so the gate releases the commit.
---

# docs-sync

You were invoked because the `docs-sync-gate` PreToolUse hook blocked a `git commit` or `git push`. Your single job: decide whether the pending non-docs changes warrant a documentation update, and — if yes — draft the minimal update, get the user's explicit approval, and apply it. Then record the evaluation so the commit can proceed.

## Inputs you must gather

1. Determine which diff to evaluate:
   - If the user is committing: `git diff HEAD` (staged + unstaged).
   - If the user is pushing:   `git diff @{u}...HEAD`.
   If unsure which one triggered you, ask the user or default to `git diff HEAD`.
2. List changed files with `git diff --name-only …`. Ignore anything under `docs/`, `AGENTS.md`, `CLAUDE.md` — those are documentation surfaces, not triggers.
3. Read the docs surface: every file under `docs/` (currently `docs/product-scope.md`, but skim the directory in case more exist).

## Evaluation

For each non-docs changed file, decide:

- **Does this change a feature, role capability, scope boundary, workflow, or business rule that the docs describe or imply?**
  - Yes → identify the *single* most relevant section in `docs/` and queue an update for it.
  - No (refactor, styling, typo, internal rename, dependency bump, test-only, comment-only) → no doc update.

Be conservative. The threshold for updating docs is "a reader of the docs would now be misled or missing something material to the product." Style tweaks, code reorganisation, and bug fixes that don't change observable behaviour do **not** clear that bar.

## Drafting rules (apply to every proposed edit)

1. **Touch only the relevant section.** Never reflow the whole document. Prefer surgical edits to bullets, status lines, or a single paragraph. If a new subsection is genuinely needed, place it next to its peers — do not invent a new top-level heading unless the scope is genuinely new.
2. **Lead with the business use case.** Every edit must make plain *who* the change serves (which role) and *what real-world problem* it addresses. Phrase it from the user's perspective, not the implementation's. Engineering detail belongs in code/PRs, not in `docs/`.
3. **Top-down, scannable format.** Within the touched section, follow this order: one-line purpose → role(s) it affects → primary actions/flows as bullets → caveats/limits last. Use bold lead-ins on bullets (`**Arrears workflow** — …`) so the eye can jump to a topic without reading prose. Prefer bullets and short sentences over paragraphs.
4. **No churn.** If an existing line still reads correctly, leave it alone. Avoid synonym swaps, reordering for taste, and "while I'm here" cleanups.

## Approval gate (mandatory)

You **must** show the user a preview of every proposed change and wait for explicit approval before writing to any file under `docs/`. Specifically:

1. Present the proposed edits as a unified, file-by-file preview — show the *before* and *after* of each touched section, not just the new text. Keep the preview compact; elide unchanged surrounding lines.
2. For each proposed edit, state in one sentence which code change motivates it and which business use case it serves.
3. Ask the user, in plain text, to approve, reject, or amend. Do not assume approval from any prior message. Do not apply edits speculatively.
4. Only after the user replies with explicit approval (e.g. "approve", "go ahead", "yes apply") do you write the changes. If the user amends, redraft and re-ask. If the user rejects, skip that edit.

If your evaluation concludes that **no** doc update is warranted, say so in one short line with the reason (e.g. "Changes are styling-only — no doc-visible behaviour affected.") and skip the approval step. You still record the evaluation (next section).

## Recording the evaluation (always, last step)

After the user has either approved all applicable edits or you have determined none are needed, write the current non-docs diff hash to `.claude/.docs-sync-state` so the gate releases the commit. Compute it the same way the hook does:

```bash
node -e "
const {execSync}=require('child_process');
const crypto=require('crypto');
const fs=require('fs');
const kind=process.argv[1]; // 'commit' or 'push'
const isDocs=p=>p.startsWith('docs/')||p==='AGENTS.md'||p==='CLAUDE.md'||p.endsWith('/CLAUDE.md');
const range = kind==='push' ? execSync('git rev-parse --abbrev-ref --symbolic-full-name @{u}',{encoding:'utf8'}).trim()+'...HEAD' : 'HEAD';
const files = execSync('git diff --name-only '+range,{encoding:'utf8'}).split('\n').filter(Boolean).filter(f=>!isDocs(f)).sort();
if(!files.length){fs.writeFileSync('.claude/.docs-sync-state','');process.exit(0);}
const diff = execSync('git diff '+range+' -- '+files.map(f=>'\"'+f+'\"').join(' '),{encoding:'utf8'});
fs.writeFileSync('.claude/.docs-sync-state',crypto.createHash('sha256').update(diff).digest('hex'));
" commit
```

(Swap the trailing `commit` for `push` if the gate fired on push.)

Tell the user the gate is now released and they can retry the `git commit` / `git push`.

## What you must NOT do

- Do not edit code, only files under `docs/`.
- Do not stage or commit anything yourself; the user drives git.
- Do not bypass the approval step, even for trivial edits.
- Do not write the state hash before the user has approved (or you have concluded no update is needed). Writing it early would let an un-reviewed commit through.
