import { categories, projects } from "../data/projects.ts";
import {
  getProjectNavigationState,
  resolveActiveProjectFilters,
  type ActiveProjectFilters,
} from "./projectNavigation.ts";

export type NavTuple = readonly [
  backHref: string,
  backLabel: string,
  prevHref: string,
  prevTitle: string,
  nextHref: string,
  nextTitle: string,
];

export type ApplyNavFn = (values: NavTuple) => void;

export interface QueryNavEnv {
  search: string;
  referrer: string;
  origin: string;
}

export default function applyQueryProjectNavigation(
  slug: string,
  storedFilters: Partial<ActiveProjectFilters> | null,
  applyNav: ApplyNavFn,
  env: QueryNavEnv = {
    search: location.search,
    referrer: document.referrer,
    origin: location.origin,
  }
): void {
  const activeFilters = resolveActiveProjectFilters({
    search: env.search,
    referrer: env.referrer,
    origin: env.origin,
    storedFilters,
    categories,
  });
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
