import raw from "../../data/karate_tree.json";

export interface Person {
  id: string;
  name: string;
  printed_names: string[];
  dates_printed: string[];
  notes: string[];
  sections: string[];
}

export interface Annotation {
  id: string;
  type: string;
  person: string | null;
  other: string | null;
  section: string | null;
  detail: string;
}

export interface Section {
  id: string;
  title: string;
  era: string;
  notes: string[];
}

const LINK_KINDS = ["direct", "group", "mutual", "uncertain", "unclear"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** One end of a relationship, seen from the person at the other end. */
export interface Link {
  person: Person;
  kind: LinkKind;
  sections: string[];
  annotations: Annotation[];
}

export interface Lineage {
  teachers: Link[];
  students: Link[];
  peers: Link[];
}

export const ANNOTATION_LABELS: Record<string, string> = {
  reading_unclear: "Name or dates hard to read",
  blurry_area: "Printed in a blurry area",
  dates_conflict: "Chart gives conflicting dates",
  dates_unclear: "Dates approximate or incomplete",
  possible_duplicate: "Possibly the same person as another entry",
  connection_unclear: "Unclear line",
  questioned_on_chart: "Questioned on the chart",
  dates_inconsistent: "Dates don't fit this link",
  style_unclear: "Style unclear",
  section_number_unclear: "Section number unclear",
};

/** Wording for lists of people, where the link itself is not shown. */
export const REASON_LABELS: Record<string, string> = {
  ...ANNOTATION_LABELS,
  connection_unclear: "Has an unclear line",
  questioned_on_chart: "Has a link the chart questions",
  dates_inconsistent: "Has a link whose dates don't fit",
};

const LINK_ANNOTATIONS = new Set(["connection_unclear", "questioned_on_chart", "dates_inconsistent"]);

export const ERAS: Record<string, string> = {
  A: "Early karate lineages",
  B: "Inter-war period",
  C: "Post-World War II",
  D: "Ryukyu kobujutsu",
};

export const people: Person[] = raw.people;
export const sections: Section[] = raw.sections;
export const annotations: Annotation[] = raw.annotations;

export const peopleById = new Map(people.map((p) => [p.id, p]));
export const sectionsById = new Map(sections.map((s) => [s.id, s]));

function person(id: string): Person {
  const found = peopleById.get(id);
  if (!found) throw new Error(`unknown person in dataset: ${id}`);
  return found;
}

function linkKind(value: string): LinkKind {
  const kind = LINK_KINDS.find((k) => k === value);
  if (!kind) throw new Error(`unknown relationship kind in dataset: ${value}`);
  return kind;
}

const pairKey = (teacher: string, student: string) => `${teacher}|${student}`;

const linkNotes = Map.groupBy(
  annotations.filter((a) => LINK_ANNOTATIONS.has(a.type) && a.person && a.other),
  (a) => pairKey(a.person ?? "", a.other ?? ""),
);

const lineages = new Map<string, Lineage>(people.map((p) => [p.id, { teachers: [], students: [], peers: [] }]));

for (const r of raw.relationships) {
  const kind = linkKind(r.kind);
  const shared = { kind, sections: r.sections, annotations: linkNotes.get(pairKey(r.teacher, r.student)) ?? [] };
  const teacher = { ...shared, person: person(r.teacher) };
  const student = { ...shared, person: person(r.student) };
  lineages.get(r.student)?.[kind === "mutual" ? "peers" : "teachers"].push(teacher);
  lineages.get(r.teacher)?.[kind === "mutual" ? "peers" : "students"].push(student);
}

export function lineageOf(id: string): Lineage {
  return lineages.get(id) ?? { teachers: [], students: [], peers: [] };
}

/** Annotations about the person, as opposed to one of their links. */
const personNotes = new Map<string, Annotation[]>(people.map((p) => [p.id, []]));
for (const a of annotations) {
  if (LINK_ANNOTATIONS.has(a.type)) continue;
  if (a.person) personNotes.get(a.person)?.push(a);
  if (a.other) personNotes.get(a.other)?.push(a);
}

export function annotationsOf(id: string): Annotation[] {
  return personNotes.get(id) ?? [];
}

/** Distinct reasons to review a person: doubts about them or about any of their links. */
export function reviewReasons(id: string): string[] {
  const { teachers, students, peers } = lineageOf(id);
  const all = [...annotationsOf(id), ...[...teachers, ...students, ...peers].flatMap((l) => l.annotations)];
  return [...new Set(all.map((a) => a.type))];
}
