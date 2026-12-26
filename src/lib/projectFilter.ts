export interface FilterControl {
  dataset: { filter?: string };
  setAttribute(name: string, value: string): void;
}

export interface FilterAnimationHandle {
  cancel(): void;
  finished?: Promise<unknown>;
}

export interface FilterRow {
  dataset: { category?: string };
  hidden: boolean;
  animate?: (keyframes: Keyframe[], options?: KeyframeAnimationOptions) => FilterAnimationHandle;
}

export interface ApplyProjectFilterOptions {
  category: string | null;
  controls: ArrayLike<FilterControl>;
  rows: ArrayLike<FilterRow>;
  status: { textContent: string | null };
  animate?: boolean;
  reduced?: boolean;
  staggerMs?: number;
  maxStagger?: number;
  activeAnimations?: Map<unknown, FilterAnimationHandle>;
}

export interface ApplyProjectFilterResult {
  selectedKey: string;
  visibleCount: number;
  animatedCount: number;
}

export function applyProjectFilter({
  category,
  controls,
  rows,
  status,
  animate = false,
  reduced = false,
  staggerMs = 40,
  maxStagger = 6,
  activeAnimations = new Map(),
}: ApplyProjectFilterOptions): ApplyProjectFilterResult {
  const controlList = Array.from(controls);
  const selected = controlList.find((c) => c.dataset.filter === category) ?? controlList[0];
  const selectedKey = selected?.dataset.filter ?? "all";
  controlList.forEach((c) => c.setAttribute("aria-pressed", String(c === selected)));

  const visibleRows: FilterRow[] = [];
  for (const row of Array.from(rows)) {
    const prev = activeAnimations.get(row);
    if (prev) {
      prev.cancel();
      activeAnimations.delete(row);
    }
    const visible = selectedKey === "all" || selectedKey === row.dataset.category;
    row.hidden = !visible;
    if (visible) visibleRows.push(row);
  }

  status.textContent = visibleRows.length === 1 ? "1 project" : `${visibleRows.length} projects`;

  let animatedCount = 0;
  if (animate && !reduced) {
    visibleRows.forEach((row, idx) => {
      if (typeof row.animate !== "function") return;
      const anim = row.animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 240,
          delay: Math.min(idx, maxStagger) * staggerMs,
          easing: "cubic-bezier(.22, 1, .36, 1)",
          fill: "backwards",
        }
      );
      activeAnimations.set(row, anim);
      const cleanup = () => {
        if (activeAnimations.get(row) === anim) {
          activeAnimations.delete(row);
        }
      };
      anim.finished?.then(cleanup, cleanup);
      animatedCount++;
    });
  }

  return { selectedKey, visibleCount: visibleRows.length, animatedCount };
}
