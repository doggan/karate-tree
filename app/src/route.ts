import { useSyncExternalStore } from "react";
import type { Filters } from "./search";

export type Route = { page: "search"; filters: Filters } | { page: "person" | "lineage"; id: string };

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function parseRoute(hash: string): Route {
  const [path = "", params = ""] = hash.replace(/^#/, "").split("?", 2);
  const [, page, id] = path.match(/^\/(person|lineage)\/(.+)$/) ?? [];
  if (id) return { page: page === "lineage" ? "lineage" : "person", id: safeDecode(id) };
  const search = new URLSearchParams(params);
  return {
    page: "search",
    filters: {
      query: search.get("q") ?? "",
      section: search.get("section") ?? "",
      review: search.get("review") === "1",
    },
  };
}

export const personHref = (id: string) => `#/person/${encodeURIComponent(id)}`;
export const lineageHref = (id: string) => `#/lineage/${encodeURIComponent(id)}`;

export function searchHref({ query = "", section = "", review = false }: Partial<Filters>): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (section) params.set("section", section);
  if (review) params.set("review", "1");
  return params.size ? `#/?${params}` : "#/";
}

/** Update the address while typing, without adding a history entry per keystroke. */
export function replaceFilters(filters: Filters): void {
  history.replaceState(null, "", searchHref(filters));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => location.hash));
}
