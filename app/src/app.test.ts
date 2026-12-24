import { describe, expect, it } from "vitest";
import {
  ANNOTATION_LABELS,
  annotations,
  annotationsOf,
  ERAS,
  lineageOf,
  people,
  peopleById,
  reviewReasons,
  sections,
  sectionsById,
} from "./data";
import { lineageHref, parseRoute, personHref, searchHref } from "./route";
import { search } from "./search";
import { buildSide, flatten, MAX_NODES, nextGeneration, toggle } from "./tree";

const find = (query: string, rest = {}) => search({ query, section: "", review: false, ...rest });
const ids = (query: string, rest = {}) => find(query, rest).map((r) => r.person.id);

describe("search", () => {
  it("returns everyone for an empty query", () => {
    expect(find("")).toHaveLength(people.length);
  });

  it("finds people by a printed variant and says so", () => {
    const hit = find("ogushiku chojo").find((r) => r.person.id === "oshiro-ogushiku-chojo");
    expect(hit).toBeDefined();
    expect(find("bushi matsumura")[0]?.via).toBe("also printed as Bushi Matsumura Sokon");
  });

  it("ignores case, word order and punctuation", () => {
    expect(ids("CHOJUN miyagi")).toEqual(["miyagi-chojun"]);
    expect(ids("miyazato eiichi")).toContain("miyazato-eiichi");
    expect(ids("frank van lenten")).toEqual(["van-lenten-frank"]);
  });

  it("finds an unclear name by its possible reading, marked as unclear", () => {
    const [hit] = find("asai tetsuhiko");
    expect(hit?.person.name).toBe("Asai Tetsukiko");
    expect(hit?.via).toMatch(/^unclear reading/);
  });

  it("combines filters", () => {
    const results = find("", { section: "C-18", review: true });
    expect(results.length).toBeGreaterThan(0);
    for (const { person } of results) {
      expect(person.sections).toContain("C-18");
      expect(reviewReasons(person.id)).not.toHaveLength(0);
    }
  });

  it("finds nobody for nonsense or punctuation alone", () => {
    expect(find("zzzz")).toEqual([]);
    expect(find("...")).toEqual([]);
  });
});

describe("lineage", () => {
  const names = (id: string, side: "teachers" | "students" | "peers") => lineageOf(id)[side].map((l) => l.person.id);

  it("links teachers and students both ways", () => {
    expect(names("hokama-tetsuhiro", "teachers").sort()).toEqual(["fukuchi-seiko", "higa-seko", "matayoshi-shinpo"]);
    expect(names("higa-seko", "students")).toContain("hokama-tetsuhiro");
  });

  it("keeps doubts on the link they belong to", () => {
    const link = lineageOf("chitose-tsuyoshi").teachers.find((l) => l.person.id === "motobu-choyu");
    expect(link?.kind).toBe("unclear");
    expect(link?.annotations.map((a) => a.type)).toEqual(["connection_unclear"]);
  });

  it("treats a double-headed arrow as neither teacher nor student", () => {
    expect(names("kojo-taitai", "peers")).toEqual(["higashionna-higaonna-kanryo"]);
    expect(names("higashionna-higaonna-kanryo", "peers")).toEqual(["kojo-taitai"]);
    expect(names("kojo-taitai", "students")).not.toContain("higashionna-higaonna-kanryo");
  });

  it("shows a possible duplicate on both people", () => {
    for (const id of ["yun-byong-in", "geka-yung"]) {
      expect(annotationsOf(id).map((a) => a.type)).toContain("possible_duplicate");
    }
  });
});

describe("lineage tree", () => {
  const none = new Set<string>();
  const names = (nodes: ReturnType<typeof buildSide>) => nodes.map((n) => n.link.person.id);

  it("starts with one generation and opens one branch at a time", () => {
    const first = buildSide("hokama-tetsuhiro", "teachers", none);
    expect(names(first)).toEqual(lineageOf("hokama-tetsuhiro").teachers.map((l) => l.person.id));
    expect(first.every((n) => n.children.length === 0)).toBe(true);

    const open = toggle(none, "teachers/higa-seko");
    const higa = buildSide("hokama-tetsuhiro", "teachers", open).find((n) => n.link.person.id === "higa-seko");
    expect(names(higa?.children ?? [])).toEqual(lineageOf("higa-seko").teachers.map((l) => l.person.id));
  });

  it("closes everything beyond a closed branch, but not similarly named neighbours", () => {
    const open = new Set(["students/a", "students/a/b", "students/a-2", "teachers/a"]);
    expect([...toggle(open, "students/a")]).toEqual(["students/a-2", "teachers/a"]);
  });

  it("adds generations until everyone is shown", () => {
    let open: ReadonlySet<string> = none;
    let steps = 0;
    for (;;) {
      const next = nextGeneration(buildSide("miyagi-chojun", "students", open), open);
      if (next.status !== "ready") {
        expect(next.status).toBe("complete");
        break;
      }
      open = next.open;
      steps += 1;
    }
    expect(steps).toBeGreaterThan(1);
    expect(flatten(buildSide("miyagi-chojun", "students", open)).every((n) => n.open || n.count === 0)).toBe(true);
  });

  it("refuses a generation that would be too large", () => {
    let open: ReadonlySet<string> = none;
    let next = nextGeneration(buildSide("kusanku", "students", open), open);
    while (next.status === "ready") {
      open = next.open;
      next = nextGeneration(buildSide("kusanku", "students", open), open);
    }
    expect(next.status).toBe("too-many");
    expect(flatten(buildSide("kusanku", "students", open)).length).toBeLessThanOrEqual(MAX_NODES);
  });
});

describe("dataset", () => {
  it("only refers to things that exist", () => {
    for (const a of annotations) {
      expect(ANNOTATION_LABELS).toHaveProperty(a.type);
      for (const id of [a.person, a.other]) if (id) expect(peopleById.has(id)).toBe(true);
    }
    for (const p of people) for (const s of p.sections) expect(sectionsById.has(s)).toBe(true);
    for (const s of sections) expect(ERAS).toHaveProperty(s.era);
  });

  it("surfaces every annotation about a person or link", () => {
    const shown = new Set(
      people.flatMap((p) => {
        const { teachers, students, peers } = lineageOf(p.id);
        return [...annotationsOf(p.id), ...[...teachers, ...students, ...peers].flatMap((l) => l.annotations)];
      }).map((a) => a.id),
    );
    expect(annotations.filter((a) => a.person && !shown.has(a.id))).toEqual([]);
  });
});

describe("routes", () => {
  it("round-trips filters and people", () => {
    const filters = { query: "a & b", section: "C-8A", review: true };
    expect(parseRoute(searchHref(filters))).toEqual({ page: "search", filters });
    expect(parseRoute(personHref("aha-choko"))).toEqual({ page: "person", id: "aha-choko" });
    expect(parseRoute(lineageHref("aha-choko"))).toEqual({ page: "lineage", id: "aha-choko" });
  });

  it("survives a malformed address", () => {
    expect(parseRoute("#/person/%E0%A4%A")).toEqual({ page: "person", id: "%E0%A4%A" });
  });
});
