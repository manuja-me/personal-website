export const READING_TIME_WPM = 200;

export function countWords(markdown: string): number {
  const trimmed = markdown.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateReadingTime(body?: string): string {
  const words = countWords(body ?? "");
  const minutes = Math.max(1, Math.ceil(words / READING_TIME_WPM));
  return `${minutes} min read`;
}

export function resolveReadingTime(body: string | undefined, override?: string): string {
  const trimmedOverride = override?.trim();
  return trimmedOverride || estimateReadingTime(body);
}
