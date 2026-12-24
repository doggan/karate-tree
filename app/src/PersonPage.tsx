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
      <h2>
        {title} <span className="tally">{links.length}</span>
      </h2>
      {links.length === 0 ? (
        <p className="none">None on this chart</p>
      ) : (
        <ul>
          {links.map(({ person, kind, sections, annotations }) => (
            <li key={person.id} className={kind}>
              <a href={personHref(person.id)}>{person.name}</a>
              <span className="meta">
                {person.dates_printed.length > 0 && <span className="dates">{person.dates_printed.join(" / ")}</span>}
                <span>{sections.join(", ")}</span>
              </span>
              {annotationsOf(person.id).length > 0 && <span className="doubt">This person needs review</span>}
              {KIND_NOTES[kind] && <span className="meta">{KIND_NOTES[kind]}</span>}
              {annotations.map((a) => (
                <span key={a.id} className="doubt">
                  {ANNOTATION_LABELS[a.type] ?? a.type}
                  {a.section && ` (${a.section})`}: {a.detail}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PersonNote({ note, personId }: { note: Annotation; personId: string }) {
  if (note.type === "possible_duplicate") {
    const other = peopleById.get((note.person === personId ? note.other : note.person) ?? "");
    return (
      <li>
        <strong>Possibly the same person as {other && <a href={personHref(other.id)}>{other.name}</a>}</strong>
        <span>{note.detail}</span>
      </li>
    );
  }
  return (
    <li>
      <strong>
        {ANNOTATION_LABELS[note.type] ?? note.type}
        {note.section && ` (${note.section})`}
      </strong>
      <span>{note.detail}</span>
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
      <main>
        <h1>No such person</h1>
        <p>
          The name may have been corrected since this link was made. <a href={searchHref({})}>Search for them instead</a>.
        </p>
      </main>
    );
  }

  const { teachers, students, peers } = lineageOf(id);
  const notes = annotationsOf(id);
  const kinds = new Set([...teachers, ...students].map((l) => l.kind));

  return (
    <main>
      <div className="lineage">
        <LinkList title="Teachers" side="teachers" links={teachers} />

        <article className="person">
          <h1>{person.name}</h1>
          {person.dates_printed.length > 0 && <p className="dates">{person.dates_printed.join(" / ")}</p>}
          {person.notes.length > 0 && <p>{person.notes.join("; ")}</p>}
          {person.printed_names.length > 0 && <p className="meta">Also printed as {person.printed_names.join(", ")}</p>}

          {notes.length > 0 && (
            <section className="review">
              <h2>To review</h2>
              <ul>
                {notes.map((note) => (
                  <PersonNote key={note.id} note={note} personId={id} />
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2>On the chart in</h2>
            <ul className="sections">
              {person.sections.map((s) => (
                <li key={s}>
                  <a href={searchHref({ section: s })}>
                    {s} {sectionsById.get(s)?.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          {peers.length > 0 && <LinkList title="Double-headed arrow with" side="peers" links={peers} />}
        </article>

        <LinkList title="Students" side="students" links={students} />
      </div>

      {(kinds.has("uncertain") || kinds.has("unclear")) && (
        <dl className="legend">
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
        </dl>
      )}
    </main>
  );
}
