export type CommandCategory = "Pages" | "Projects" | "Writing" | "Actions";

export type CommandAction = "toggle-theme" | "copy-email" | "copy-url";

export interface CommandItem {
  id: string;
  title: string;
  category: CommandCategory;
  subtitle?: string;
  href?: string;
  external?: boolean;
  action?: CommandAction;
  value?: string;
  keywords?: string[];
}

export interface CommandIndex {
  items: CommandItem[];
}

export const COMMAND_CATEGORY_ORDER: readonly CommandCategory[] = [
  "Pages",
  "Projects",
  "Writing",
  "Actions",
];

export function filterCommands(items: readonly CommandItem[], query: string): CommandItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...items];

  const terms = normalized.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const haystack = [
      item.title,
      item.category,
      item.subtitle ?? "",
      item.href ?? "",
      ...(item.keywords ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function groupCommands(
  items: readonly CommandItem[]
): Array<{ category: CommandCategory; items: CommandItem[] }> {
  const grouped = new Map<CommandCategory, CommandItem[]>();
  for (const item of items) {
    const bucket = grouped.get(item.category);
    if (bucket) bucket.push(item);
    else grouped.set(item.category, [item]);
  }

  const ordered: Array<{ category: CommandCategory; items: CommandItem[] }> = [];
  for (const category of COMMAND_CATEGORY_ORDER) {
    const list = grouped.get(category);
    if (list && list.length > 0) {
      ordered.push({ category, items: list });
    }
  }
  return ordered;
}

export function getNextActiveIndex(
  currentIndex: number,
  count: number,
  key: "ArrowDown" | "ArrowUp" | "Home" | "End"
): number {
  if (count <= 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") {
    return currentIndex < 0 ? 0 : (currentIndex + 1) % count;
  }
  return currentIndex <= 0 ? count - 1 : currentIndex - 1;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === "function") {
    const attr = el.getAttribute("contenteditable");
    if (attr !== null && attr !== "false") return true;
  }
  if (
    typeof el.closest === "function" &&
    el.closest('[contenteditable]:not([contenteditable="false"])')
  ) {
    return true;
  }
  return false;
}
