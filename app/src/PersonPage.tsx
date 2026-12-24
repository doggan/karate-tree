import { Alert, Anchor, Badge, Group, Paper, Stack, Text, Title } from "@mantine/core";
import { useEffect } from "react";
import {
  ANNOTATION_LABELS,
  annotationsOf,
  lineageOf,
  peopleById,
  sectionsById,
  type Annotation,
  type Link,
  type LinkKind,
} from "./data";
import { personHref, searchHref } from "./route";

const KIND_NOTES: Partial<Record<LinkKind, string>> = {
  group: "Linked as a group on the chart, not one to one",
};

function LinkList({ title, side, links }: { title: string; side: "teachers" | "students" | "peers"; links: Link[] }) {
  return (
    <section className={`links ${side}`}>
      <Title order={2} size="h5">
        {title}{" "}
        <Text span inherit c="gray.7" fw={400}>
          {links.length}
        </Text>
      </Title>
      {links.length === 0 ? (
        <Text size="sm" c="gray.7">
          None on this chart
        </Text>
      ) : (
        <ul>
          {links.map(({ person, kind, sections, annotations }) => (
            <li key={person.id} className={kind}>
              <Anchor href={personHref(person.id)} fw={600}>
                {person.name}
              </Anchor>
              <Text size="sm" c="gray.7">
                {[person.dates_printed.join(" / "), sections.join(", ")].filter(Boolean).join(" · ")}
              </Text>
              {KIND_NOTES[kind] && (
                <Text size="sm" c="gray.7">
                  {KIND_NOTES[kind]}
                </Text>
              )}
              {annotationsOf(person.id).length > 0 && (
                <Badge variant="light" color="red">
                  Needs review
                </Badge>
              )}
              {annotations.map((a) => (
                <Text key={a.id} size="sm" c="red.9">
                  {ANNOTATION_LABELS[a.type] ?? a.type}
                  {a.section && ` (${a.section})`}: {a.detail}
                </Text>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PersonNote({ note, personId }: { note: Annotation; personId: string }) {
  const other =
    note.type === "possible_duplicate"
      ? peopleById.get((note.person === personId ? note.other : note.person) ?? "")
      : undefined;
  return (
    <li>
      <Text size="sm" fw={600}>
        {other ? (
          <>
            Possibly the same person as{" "}
            <Anchor href={personHref(other.id)} inherit>
              {other.name}
            </Anchor>
          </>
        ) : (
          <>
            {ANNOTATION_LABELS[note.type] ?? note.type}
            {note.section && ` (${note.section})`}
          </>
        )}
      </Text>
      <Text size="sm">{note.detail}</Text>
    </li>
  );
}

export function PersonPage({ id }: { id: string }) {
  const person = peopleById.get(id);

  useEffect(() => {
    document.title = person ? `${person.name} - Karate lineage` : "Not found - Karate lineage";
    window.scrollTo(0, 0);
  }, [person]);

  if (!person) {
    return (
      <Stack gap="xs">
        <Title order={1}>No such person</Title>
        <Text>
          The name may have been corrected since this link was made.{" "}
          <Anchor href={searchHref({})}>Search for them instead</Anchor>.
        </Text>
      </Stack>
    );
  }

  const { teachers, students, peers } = lineageOf(id);
  const notes = annotationsOf(id);
  const kinds = new Set([...teachers, ...students].map((l) => l.kind));

  return (
    <>
      <div className="lineage">
        <LinkList title="Teachers" side="teachers" links={teachers} />

        <Paper component="article" className="person" withBorder shadow="xs" p="lg">
          <Stack gap="lg">
            <div>
              <Title order={1} size="h2">
                {person.name}
              </Title>
              {person.dates_printed.length > 0 && <Text>{person.dates_printed.join(" / ")}</Text>}
              {person.notes.length > 0 && <Text>{person.notes.join("; ")}</Text>}
              {person.printed_names.length > 0 && (
                <Text size="sm" c="gray.7">
                  Also printed as {person.printed_names.join(", ")}
                </Text>
              )}
            </div>

            {notes.length > 0 && (
              <Alert color="red" title="To review">
                <ul className="notes">
                  {notes.map((note) => (
                    <PersonNote key={note.id} note={note} personId={id} />
                  ))}
                </ul>
              </Alert>
            )}

            <section>
              <Title order={2} size="h5" mb={4}>
                On the chart in
              </Title>
              <ul className="sections">
                {person.sections.map((s) => (
                  <li key={s}>
                    <Anchor href={searchHref({ section: s })} size="sm">
                      {s} {sectionsById.get(s)?.title}
                    </Anchor>
                  </li>
                ))}
              </ul>
            </section>

            {peers.length > 0 && <LinkList title="Double-headed arrow with" side="peers" links={peers} />}
          </Stack>
        </Paper>

        <LinkList title="Students" side="students" links={students} />
      </div>

      {(kinds.has("uncertain") || kinds.has("unclear")) && (
        <Group component="dl" className="legend" gap="xl" mt="xl">
          <div>
            <dt className="direct">Solid</dt>
            <dd>drawn as a solid line on the chart</dd>
          </div>
          <div>
            <dt className="uncertain">Dashed</dt>
            <dd>dashed or marked "?" on the chart</dd>
          </div>
          <div>
            <dt className="unclear">Dotted</dt>
            <dd>can't tell from the photos who the line joins</dd>
          </div>
        </Group>
      )}
    </>
  );
}
