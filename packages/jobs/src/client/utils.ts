/**
 * Shorten a job ID for display. Long IDs (UUIDs) are truncated to the first 6
 * chars; short IDs are shown in full.
 */
export function formatJobId(id: string): string {
  return id.length > 8 ? id.substring(0, 6) : id;
}

/**
 * Parse a job payload typed into `JobDataEditor`. Throws an `Error` whose
 * message is meant for the person (the shell's `describeError` shows it), not
 * the raw `SyntaxError`.
 */
export function parseJobData(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("Job data is not valid JSON.");
  }
}
