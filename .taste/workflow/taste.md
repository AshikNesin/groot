# workflow

- Judge autopilot progress by side effects only (pushed branches, PRs, trail.tsv rows); log each tick row in trail.tsv.. Confidence: 0.95
- Re-read the execution playbook from trunk each autopilot tick and fix any drift against it.. Confidence: 0.95
- Report only new tracked changes in chat, naming each once; never repeat tables, merged lists, or unchanged blockers; end the turn silently if nothing new.. Confidence: 0.95
- Stand down a stuck lane immediately and dispatch its replacement in the same tick.. Confidence: 0.95
- When the user asks to brainstorm or weigh pros and cons, discuss only — don't implement changes until they explicitly approve.. Confidence: 0.92
- Report only new tracked changes (PRs, rounds, verdicts, merges, blockers) in chat; end the turn silently if nothing new.. Confidence: 0.90
- Treat trail.tsv as append-only: preserve committed rows exactly, including historical artifacts (e.g., tab-prefixed rows); append new tick rows at EOF only.. Confidence: 0.75
- Log autopilot trail.tsv rows from a dedicated worktree (e.g., /tmp/af-trail) on the plans branch, never in the main checkout.. Confidence: 0.70
- Name the items reported in each trail.tsv tick row (or 'none' when the tick reported nothing).. Confidence: 0.70
- Use the web search tool for current external facts (latest versions, release notes) instead of relying on training data.. Confidence: 0.70
- When shared code changes, apply the same change to the groot boilerplate repo and release it.. Confidence: 0.70
- Every trail.tsv row must include a timestamp; repair missing-timestamp rows on sight (recurring defect class).. Confidence: 0.65
- If an edit corrupts a tracked file, revert to the committed state immediately and redo the change correctly within the same tick.. Confidence: 0.65
- Spawn dependent autopilot lanes only after their upstream lanes complete, per the plan's dependency graph.. Confidence: 0.65
- Keep the plan dir in the main checkout for evidence files only; log trail rows on the trail branch via a dedicated worktree.. Confidence: 0.60
- The tick prompt names trail paths verbatim; when the plan repo and the trunk path differ, append the row to both the named path (sandbox-side) and the plans branch (main checkout side).. Confidence: 0.60
- Log autopilot trail.tsv rows on the program's trail branch (plans/agent-friendly-v2), never on main; reset any mis-aimed commit within the same tick.. Confidence: 0.60
