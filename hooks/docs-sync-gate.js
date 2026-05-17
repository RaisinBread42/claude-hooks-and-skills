#!/usr/bin/env node
// PreToolUse gate for Bash. Blocks `git commit` / `git push` until the
// docs-sync skill has evaluated current non-docs changes. The skill writes
// .claude/.docs-sync-state with a hash of the non-docs diff once it has run;
// if that hash matches what is about to be committed/pushed, the gate lets
// the command through.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => resolve(data));
  });
}

function git(args) {
  try {
    return execSync(`git ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
}

function isDocsPath(p) {
  // Treat the documentation surface itself as exempt from triggering the gate.
  return p.startsWith("docs/") || p === "AGENTS.md" || p === "CLAUDE.md" || p.endsWith("/CLAUDE.md");
}

function nonDocsDiffHash(kind) {
  // For commit: hash the diff of staged + unstaged non-docs files vs HEAD.
  // For push:   hash the diff of non-docs files between upstream and HEAD.
  let files;
  if (kind === "push") {
    const upstream = git("rev-parse --abbrev-ref --symbolic-full-name @{u}").trim();
    if (!upstream) return null; // no upstream — let push through, git will error itself
    files = git(`diff --name-only ${upstream}...HEAD`).split("\n").filter(Boolean);
  } else {
    files = git("diff HEAD --name-only").split("\n").filter(Boolean);
  }
  const nonDocs = files.filter((f) => !isDocsPath(f)).sort();
  if (nonDocs.length === 0) return { hash: null, files: [] };

  const diff =
    kind === "push"
      ? git(`diff ${git("rev-parse --abbrev-ref --symbolic-full-name @{u}").trim()}...HEAD -- ${nonDocs.map((f) => `"${f}"`).join(" ")}`)
      : git(`diff HEAD -- ${nonDocs.map((f) => `"${f}"`).join(" ")}`);

  const hash = crypto.createHash("sha256").update(diff).digest("hex");
  return { hash, files: nonDocs };
}

function classifyCommand(cmd) {
  if (!cmd) return null;
  const c = cmd.replace(/\s+/g, " ").trim();
  // Match the start of a git invocation; tolerate leading env/cd patterns.
  if (/(^|[;&|]\s*)git\s+commit(\s|$)/.test(c)) return "commit";
  if (/(^|[;&|]\s*)git\s+push(\s|$)/.test(c)) return "push";
  return null;
}

(async () => {
  const raw = await readStdin();
  let input;
  try { input = JSON.parse(raw); } catch { process.exit(0); }

  const cmd = input?.tool_input?.command;
  const kind = classifyCommand(cmd);
  if (!kind) process.exit(0);

  const result = nonDocsDiffHash(kind);
  if (!result || result.hash === null) process.exit(0); // no non-docs changes — let it through

  const stateFile = path.join(".claude", ".docs-sync-state");
  let recorded = null;
  try { recorded = fs.readFileSync(stateFile, "utf8").trim(); } catch {}

  if (recorded === result.hash) process.exit(0); // already evaluated this exact diff

  const reason = [
    `docs-sync gate: ${result.files.length} non-docs file(s) changed since the last documentation review — \`git ${kind}\` is blocked until the \`docs-sync\` skill evaluates them.`,
    "",
    "Changed (non-docs):",
    ...result.files.slice(0, 20).map((f) => `  - ${f}`),
    result.files.length > 20 ? `  …and ${result.files.length - 20} more` : "",
    "",
    "Action: invoke the `docs-sync` skill now. It will draft any needed doc updates, require your explicit approval, and then record the evaluation so this command can proceed.",
  ].filter(Boolean).join("\n");

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  }));
  process.exit(0);
})();
