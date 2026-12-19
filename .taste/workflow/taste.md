# workflow

- Report only new tracked changes in chat, naming each once; never repeat tables, merged lists, or unchanged blockers; end the turn silently if nothing new.. Confidence: 0.95
- When the user asks to brainstorm or weigh pros and cons, discuss only — don't implement changes until they explicitly approve.. Confidence: 0.92
- Run long-running processes as enabled systemd services with Restart=always so they survive server restarts.. Confidence: 0.90
- Delete stale/legacy dotfiles (.ai/, .commandcode/) rather than keeping dead config; prune what nothing references.. Confidence: 0.85
- Prefer enforcing rules via lint checks/CI gates over storing them in config or lesson files.. Confidence: 0.85
- Send service stdout/stderr to a log file so output stays inspectable (e.g., tail -f) anytime.. Confidence: 0.85
- Use the web search tool for current external facts (latest versions, release notes) instead of relying on training data.. Confidence: 0.70
- When shared code changes, apply the same change to the groot boilerplate repo and release it.. Confidence: 0.70
