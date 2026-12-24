import { Anchor, Badge, Button, Group, Paper, Text, Title } from "@mantine/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ANNOTATION_LABELS, annotationsOf, lineageOf, peopleById, type Person } from "./data";
import { Legend } from "./Legend";
import { NotFound } from "./NotFound";
import { lineageHref, personHref } from "./route";
import { buildSide, flatten, nextGeneration, toggle, type NextGeneration, type Side, type TreeNode } from "./tree";

/** Open branches per person, so going back returns to the tree as it was left. */
const remembered = new Map<string, ReadonlySet<string>>();

const one: Record<Side, string> = { teachers: "teacher", students: "student" };

interface BranchProps {
  side: Side;
  nodes: TreeNode[];
  repeated: ReadonlySet<string>;
  onToggle: (key: string, button: HTMLElement) => void;
}

function Branch({ side, nodes, repeated, onToggle }: BranchProps) {
  return (
    <ul>
      {nodes.map(({ key, link, count, open, children }) => {
        const { person, kind, annotations } = link;
        return (
          <li key={key} className={kind}>
            <div className="node">
              <Anchor href={lineageHref(person.id)} fw={600} size="sm">
                {person.name}
              </Anchor>
              {person.dates_printed.length > 0 && (
                <Text size="xs" c="gray.7">
                  {person.dates_printed.join(" / ")}
                </Text>
              )}
              {kind === "group" && (
                <Text size="xs" c="gray.7">
                  Linked as a group on the chart
                </Text>
              )}
              {annotations.map((a) => (
                <Text key={a.id} size="xs" c="red.9">
                  {ANNOTATION_LABELS[a.type] ?? a.type}
                  {a.section && ` (${a.section})`}: {a.detail}
                </Text>
              ))}
              {annotationsOf(person.id).length > 0 && (
                <Badge component="a" href={personHref(person.id)} variant="light" color="red" className="flag">
                  Needs review
                </Badge>
              )}
              {repeated.has(person.id) && (
                <Text size="xs" c="gray.7" fs="italic">
                  On more than one branch
                </Text>
              )}
              {count > 0 && (
                <Button
                  size="compact-xs"
                  variant={open ? "default" : "light"}
                  mt={4}
                  aria-expanded={open}
                  aria-label={`${open ? "Hide" : "Show"} ${count} ${one[side]}${count > 1 ? "s" : ""} of ${person.name}`}
                  onClick={(e) => onToggle(key, e.currentTarget)}
                >
                  {open ? "Hide" : "Show"} {count} {one[side]}
                  {count > 1 && "s"}
                </Button>
              )}
            </div>
            {open && <Branch side={side} nodes={children} repeated={repeated} onToggle={onToggle} />}
          </li>
        );
      })}
    </ul>
  );
}

function GenerationButton({ side, next, onAdd }: { side: Side; next: NextGeneration; onAdd: (open: Set<string>) => void }) {
  return (
    <Button
      variant="default"
      size="xs"
      disabled={next.status !== "ready"}
      onClick={() => next.status === "ready" && onAdd(next.open)}
    >
      {next.status === "ready" && `Add a generation of ${side}`}
      {next.status === "complete" && `All ${side} shown`}
      {next.status === "too-many" && `Too many ${side} to add at once`}
    </Button>
  );
}

function LineageTree({ person }: { person: Person }) {
  const { id, name } = person;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => remembered.get(id) ?? new Set());
  const canvas = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The element that must not move on screen while the tree grows around it. */
  const anchor = useRef<{ element: HTMLElement; left: number; top: number } | null>(null);

  const teachers = buildSide(id, "teachers", open);
  const students = buildSide(id, "students", open);
  const visible = [...flatten(teachers), ...flatten(students)];
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { link } of visible) (seen.has(link.person.id) ? repeated : seen).add(link.person.id);
  const { peers } = lineageOf(id);
  const kinds = new Set(visible.map((n) => n.link.kind));

  function update(next: ReadonlySet<string>, element: HTMLElement | null) {
    if (element) {
      const { left, top } = element.getBoundingClientRect();
      anchor.current = { element, left, top };
    }
    remembered.set(id, next);
    setOpen(next);
  }

  useEffect(() => {
    document.title = `Lineage of ${name} - Karate lineage`;
    window.scrollTo(0, 0);
  }, [name]);

  useLayoutEffect(() => {
    if (!canvas.current || !root.current) return;
    const view = canvas.current.getBoundingClientRect();
    const box = root.current.getBoundingClientRect();
    canvas.current.scrollLeft += box.left + box.width / 2 - (view.left + view.width / 2);
  }, []);

  useLayoutEffect(() => {
    const held = anchor.current;
    const view = canvas.current;
    anchor.current = null;
    if (!held || !view) return;
    const now = held.element.getBoundingClientRect();
    view.scrollLeft += now.left - held.left;
    view.scrollTop += now.top - held.top;

    // Bring a newly opened branch into view if it landed beyond the edge.
    const added = held.element.closest("li")?.querySelector(":scope > ul")?.getBoundingClientRect();
    if (!added) return;
    const frame = view.getBoundingClientRect();
    const margin = 16;
    const right = added.right + margin - frame.right;
    const left = added.left - margin - frame.left;
    const shift = right > 0 ? right : left < 0 ? left : 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (shift) view.scrollBy({ left: shift, behavior: calm ? "auto" : "smooth" });
  }, [open]);

  const branch = (side: Side, nodes: TreeNode[]) => (
    <section className={`side ${side}`} aria-label={side === "teachers" ? "Teachers" : "Students"}>
      <Title order={2} size="h5" className="side-title">
        {side === "teachers" ? "Teachers" : "Students"}
      </Title>
      {nodes.length > 0 ? (
        <Branch
          side={side}
          nodes={nodes}
          repeated={repeated}
          onToggle={(key, button) => update(toggle(open, key), button)}
        />
      ) : (
        <Text size="sm" c="gray.7" className="nobody">
          No {side} on this chart
        </Text>
      )}
    </section>
  );

  return (
    <div className="lineage-page">
      <Group justify="space-between" className="lineage-bar">
        <Title order={1} size="h4">
          Lineage of {name}
        </Title>
        <Group gap="xs">
          <GenerationButton
            side="teachers"
            next={nextGeneration(teachers, open)}
            onAdd={(next) => update(next, root.current)}
          />
          <GenerationButton
            side="students"
            next={nextGeneration(students, open)}
            onAdd={(next) => update(next, root.current)}
          />
          <Button variant="subtle" size="xs" disabled={open.size === 0} onClick={() => update(new Set(), root.current)}>
            Collapse all
          </Button>
        </Group>
      </Group>

      <div className="canvas" ref={canvas} tabIndex={0} role="region" aria-label={`Lineage of ${name}`}>
        <div className="tree">
          {branch("teachers", teachers)}
          <Paper className="root" ref={root} withBorder shadow="xs">
            <Text fw={700}>{name}</Text>
            {person.dates_printed.length > 0 && <Text size="sm">{person.dates_printed.join(" / ")}</Text>}
            {annotationsOf(id).length > 0 && (
              <Badge component="a" href={personHref(id)} variant="light" color="red" className="flag">
                Needs review
              </Badge>
            )}
            {peers.map((p) => (
              <Text key={p.person.id} size="sm" mt={4}>
                Double-headed arrow with{" "}
                <Anchor href={lineageHref(p.person.id)} inherit>
                  {p.person.name}
                </Anchor>
              </Text>
            ))}
            <Anchor href={personHref(id)} size="sm" mt={4} display="block">
              View details
            </Anchor>
          </Paper>
          {branch("students", students)}
        </div>
      </div>

      {(kinds.has("uncertain") || kinds.has("unclear")) && <Legend />}
    </div>
  );
}

export function LineagePage({ id }: { id: string }) {
  const person = peopleById.get(id);
  return person ? <LineageTree key={id} person={person} /> : <NotFound />;
}
