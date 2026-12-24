import { annotationsOf, people, reviewReasons, type Person } from "./data";

export interface Filters {
  query: string;
  section: string;
  review: boolean;
}

export interface Result {
  person: Person;
  /** Why this person matched, when it was not their main name. */
  via: string | null;
}

export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface Entry {
  person: Person;
  name: string;
  variants: { label: string; text: string }[];
  readings: { label: string; text: string }[];
  review: boolean;
}

const index: Entry[] = people.map((person) => ({
  person,
  name: normalize(person.name),
  variants: person.printed_names.map((label) => ({ label, text: normalize(label) })),
  // Lets "Asai Tetsuhiko" find "Asai Tetsukiko", whose note says it could be Tetsuhiko.
  readings: annotationsOf(person.id)
    .filter((a) => a.type === "reading_unclear")
    .map((a) => ({ label: a.detail, text: normalize(`${person.name} ${a.detail}`) })),
  review: reviewReasons(person.id).length > 0,
}));

/** Every query word must start a word in the text. */
function matches(text: string, words: string[]): boolean {
  const padded = ` ${text}`;
  return words.every((w) => padded.includes(` ${w}`));
}

export function search({ query, section, review }: Filters): Result[] {
  const normalized = normalize(query);
  const words = normalized.split(" ").filter(Boolean);
  // Punctuation alone is not a search for everyone.
  if (query.trim() && words.length === 0) return [];

  const ranked: (Result & { rank: number })[] = [];
  for (const entry of index) {
    if (section && !entry.person.sections.includes(section)) continue;
    if (review && !entry.review) continue;
    if (matches(entry.name, words)) {
      ranked.push({ person: entry.person, via: null, rank: entry.name.startsWith(normalized) ? 0 : 1 });
      continue;
    }
    const variant = entry.variants.find((v) => matches(v.text, words));
    if (variant) {
      ranked.push({ person: entry.person, via: `also printed as ${variant.label}`, rank: 2 });
      continue;
    }
    const reading = entry.readings.find((r) => matches(r.text, words));
    if (reading) ranked.push({ person: entry.person, via: `unclear reading: ${reading.label}`, rank: 3 });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.person.name.localeCompare(b.person.name));
}
