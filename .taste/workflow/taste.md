# workflow

- Judge autopilot progress by side effects only (pushed branches, PRs, trail.tsv rows); log each tick row in trail.tsv.. Confidence: 0.95
- Re-read the execution playbook from trunk each autopilot tick and fix any drift against it.. Confidence: 0.95
- Report only new tracked changes in chat, naming each once; never repeat tables, merged lists, or unchanged blockers; end the turn silently if nothing new.. Confidence: 0.95
- Stand down a stuck lane immediately and dispatch its replacement in the same tick.. Confidence: 0.95
- When the user asks to brainstorm or weigh pros and cons, discuss only — don't implement changes until they explicitly approve.. Confidence: 0.92
- Report only new tracked changes (PRs, rounds, verdicts, merges, blockers) in chat; end the turn silently if nothing new.. Confidence: 0.90
- Treat trail.tsv as append-only: preserve committed rows exactly, including historical artifacts (e.g., tab-prefixed rows); append new tick rows at EOF only.. Confidence: 0.75
- Use the web search tool for current external facts (latest versions, release notes) instead of relying on training data.. Confidence: 0.70
- When shared code changes, apply the same change to the groot boilerplate repo and release it.. Confidence: 0.70
- If an edit corrupts a tracked file, revert to the committed state immediately and redo the change correctly within the same tick.. Confidence: 0.65
- Spawn dependent autopilot lanes only after their upstream lanes complete, per the plan's dependency graph.. Confidence: 0.65
- Log autopilot trail.tsv rows on the program's trail branch (plans/agent-friendly-v2), never on main; reset any mis-aimed commit within the same tick.. Confidence: 0.60
