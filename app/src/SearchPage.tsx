import { useEffect } from "react";
import { annotations, ERAS, people, REASON_LABELS, reviewReasons, sections, sectionsById } from "./data";
import { personHref, replaceFilters } from "./route";
import { search, type Filters } from "./search";

export function SearchPage({ filters }: { filters: Filters }) {
  const results = search(filters);
  const section = sectionsById.get(filters.section);
  const sectionDoubts = annotations.filter((a) => a.type === "section_number_unclear" && a.section === section?.id);
  const change = (part: Partial<Filters>) => replaceFilters({ ...filters, ...part });
  const filtered = Boolean(filters.query || filters.section || filters.review);

  useEffect(() => {
    document.title = "Karate lineage";
  }, []);

  return (
    <main>
      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="field grow">
          <span>Name</span>
          <input
            type="search"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder="Miyagi, Ogushiku, Van Lenten"
            value={filters.query}
            onChange={(e) => change({ query: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Chart section</span>
          <select value={filters.section} onChange={(e) => change({ section: e.target.value })}>
            <option value="">All sections</option>
            {Object.entries(ERAS).map(([era, label]) => (
              <optgroup key={era} label={`${era}: ${label}`}>
                {sections
                  .filter((s) => s.era === era)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} {s.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={filters.review} onChange={(e) => change({ review: e.target.checked })} />
          Needs review
        </label>
      </form>

      {section && (
        <section className="section-notes">
          <h2>
            {section.id} {section.title}
          </h2>
          {section.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
          {sectionDoubts.map((a) => (
            <p key={a.id} className="doubt">
              Section number unclear: {a.detail}
            </p>
          ))}
        </section>
      )}

      <p className="count" aria-live="polite">
        {filtered ? `${results.length} of ${people.length} people` : `${people.length} people`}
      </p>

      {results.length === 0 ? (
        <p className="empty">
          Nobody matches. Try only a surname or the first few letters, or{" "}
          <button type="button" onClick={() => replaceFilters({ query: "", section: "", review: false })}>
            clear the search and filters
          </button>
          .
        </p>
      ) : (
        <ul className="results">
          {results.map(({ person, via }) => {
            const reasons = reviewReasons(person.id);
            return (
              <li key={person.id}>
                <a href={personHref(person.id)}>
                  <span className="who">
                    <span className="name">{person.name}</span>
                    <span className="dates">{person.dates_printed.join(" / ")}</span>
                  </span>
                  {via && <span className="via">{via}</span>}
                  {reasons.length > 0 && (
                    <span className="doubt">{reasons.map((r) => REASON_LABELS[r] ?? r).join("; ")}</span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
