# architecture

- Boilerplate layers (ui, logger, storage) exist for child projects: don't prune exports for zero in-repo importers; child-project usage is the bar.. Confidence: 0.85
- When evolving the groot boilerplate, audit the child projects that consume it (e.g., nesins-finance-api) for real usage and repeated hand-rolled patterns.. Confidence: 0.70
