import { categories, projects } from "../data/projects.ts";
import { getProjectNavigationState, type ActiveProjectFilters } from "./projectNavigation.ts";

export type NavTuple = readonly [
  backHref: string,
  backLabel: string,
  prevHref: string,
  prevTitle: string,
  nextHref: string,
  nextTitle: string,
];

export type ApplyNavFn = (values: NavTuple) => void;

export default function applyQueryProjectNavigation(
  slug: string,
  activeFilters: ActiveProjectFilters,
  applyNav: ApplyNavFn
): void {
  const nav = getProjectNavigationState(slug, activeFilters, projects, categories);
  if (!nav) return;
  applyNav([
    nav.backHref,
    nav.backLabel,
    nav.prev.href,
    nav.prev.title,
    nav.next.href,
    nav.next.title,
  ]);
}
