#!/usr/bin/env node
// UserPromptSubmit hook. Classifies the prompt and decides whether the
// `docs-context` skill should run before any planning or editing.
//
// Outcomes:
//   - no change intent           → silent pass (questions, lookups, chitchat)
//   - minor change detected      → inject note: tell user context skipped, then proceed
//   - major / planning detected  → inject note: invoke docs-context skill first
//   - ambiguous change intent    → inject note: invoke docs-context skill, let it decide
//
// The classifier is intentionally simple and biased toward running the skill
// when in doubt — missing a context-gather is worse than running an extra one.

const CHANGE_VERBS = /\b(add|build|create|implement|introduce|wire|hook|set\s?up|scaffold|design|plan|draft|architect|refactor|rework|redesign|rewrite|restructure|migrate|extract|split|merge|rename|move|delete|remove|drop|replace|extend|enhance|improve|update|change|modify|adjust|tweak|fix|repair|patch|resolve|handle|support)\b/i;

const MAJOR_SIGNALS = /\b(plan|design|architect|new\s+(feature|page|panel|flow|section|screen|surface|workflow|role|model)|whole\s+(page|flow|section)|end[\s-]to[\s-]end|overhaul|migrate|introduce|integrate|wire\s+up|implement|build\s+out|refactor|redesign|rework|restructure|spec|scope|big|large|major)\b/i;

const TRIVIAL_SIGNALS = /\b(typo|misspelling|misspelled|spelling|grammar|wording|copy[\s-]?edit|reword|rephrase|capitali[sz]ation|punctuation|whitespace|spacing|indent|indentation|format(?:ting)?|prettier|lint|color|colour|hex|hue|shade|tint|font[\s-]?size|font[\s-]?weight|line[\s-]?height|padding|margin|border[\s-]?radius|rename\s+variable|rename\s+a\s+variable|comment\s+typo|update\s+(?:the\s+)?(?:label|text|copy|string|placeholder|title)|change\s+(?:the\s+)?(?:label|text|copy|string|placeholder|title|color|colour))\b/i;

function readStdin() {
  return new Promise((resolve) => {
    let d = "";
    process.stdin.on("data", (c) => (d += c));
    process.stdin.on("end", () => resolve(d));
  });
}

function classify(prompt) {
  if (!prompt || typeof prompt !== "string") return { kind: "none" };
  const p = prompt.trim();
  if (!p) return { kind: "none" };

  const hasChangeIntent = CHANGE_VERBS.test(p);
  if (!hasChangeIntent) return { kind: "none" };

  const trivial = p.match(TRIVIAL_SIGNALS);
  const major = p.match(MAJOR_SIGNALS);

  // Major wins when both fire — a "redesign the color tokens" prompt is major,
  // even though "color" matched trivial.
  if (major) return { kind: "major", signal: major[0] };
  if (trivial && p.length < 280) return { kind: "minor", signal: trivial[0] };
  if (trivial) return { kind: "ambiguous", signal: `trivial-marker "${trivial[0]}" but long prompt` };
  return { kind: "ambiguous", signal: "change verb without major/minor marker" };
}

function emit(additionalContext) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "UserPromptSubmit",
      additionalContext,
    },
  }));
}

(async () => {
  const raw = await readStdin();
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }

  const verdict = classify(input?.prompt);

  if (verdict.kind === "none") process.exit(0);

  if (verdict.kind === "minor") {
    emit(
      [
        `[docs-context-trigger] Classified as a MINOR change (matched: "${verdict.signal}").`,
        `The docs-context skill was SKIPPED to avoid friction on small edits.`,
        `Tell the user, in one short line at the start of your response, that docs-context was skipped because the change looked minor. Then proceed normally.`,
      ].join(" ")
    );
    process.exit(0);
  }

  if (verdict.kind === "major") {
    emit(
      [
        `[docs-context-trigger] Classified as a MAJOR / planning task (matched: "${verdict.signal}").`,
        `Before drafting a plan or editing any code, invoke the \`docs-context\` skill to gather relevant documentation context from \`docs/\`.`,
        `The skill will surface the section(s) of \`docs/product-scope.md\` (and any other docs) that bear on this work — role boundaries, scope edges, build status of adjacent features — so the plan you produce is grounded in big-picture context.`,
      ].join(" ")
    );
    process.exit(0);
  }

  // ambiguous
  emit(
    [
      `[docs-context-trigger] Change intent detected but severity is ambiguous (${verdict.signal}).`,
      `Invoke the \`docs-context\` skill before editing. The skill will judge whether this is substantive enough to warrant context-gathering and either surface the relevant doc sections or self-skip with a one-line note.`,
    ].join(" ")
  );
  process.exit(0);
})();
