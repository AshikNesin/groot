/** Path segments under `/api/v1/jobs` that cannot be used as job names. */
export const RESERVED_QUEUE_NAMES = [
  "schedule",
  "stats",
  "available",
  "state",
  "status",
  "bulk-rerun",
] as const;

export function isReservedQueueName(name: string): boolean {
  return (RESERVED_QUEUE_NAMES as readonly string[]).includes(name);
}
