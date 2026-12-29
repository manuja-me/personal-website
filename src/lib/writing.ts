import { getCollection, type CollectionEntry } from "astro:content";
import {
  filterWritingByProject,
  getAdjacentWriting,
  partitionWritingArchive,
} from "./writingArchive";

export { filterWritingByProject, getAdjacentWriting, partitionWritingArchive };

export type WritingEntry = CollectionEntry<"writing">;

export const writingPath = (entry: Pick<WritingEntry, "id">) => `/writing/${entry.id}/`;

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatWritingDate(date: Date): string {
  return fullDateFormatter.format(date);
}

export function formatWritingMonthYear(date: Date): string {
  return shortDateFormatter.format(date);
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getPublishedWriting(): Promise<WritingEntry[]> {
  const entries = await getCollection("writing", ({ data }) => !data.draft);
  return entries.sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

export async function getPublishedWritingForProject(
  projectSlug: string,
  articles?: readonly WritingEntry[]
): Promise<WritingEntry[]> {
  const published = articles ?? (await getPublishedWriting());
  return filterWritingByProject(published, projectSlug);
}
