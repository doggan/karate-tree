import { Alert, Badge, Button, Group, Paper, Select, Stack, Switch, Text, TextInput, Title } from "@mantine/core";
import { useEffect } from "react";
import { annotations, ERAS, people, REASON_LABELS, reviewReasons, sections, sectionsById } from "./data";
import { personHref, replaceFilters } from "./route";
import { search, type Filters } from "./search";

const SECTION_OPTIONS = Object.entries(ERAS).map(([era, label]) => ({
  group: `${era}: ${label}`,
  items: sections.filter((s) => s.era === era).map((s) => ({ value: s.id, label: `${s.id} ${s.title}` })),
}));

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
    <Stack gap="lg">
      <form role="search" className="filters" onSubmit={(e) => e.preventDefault()}>
        <TextInput
          label="Name"
          type="search"
          size="md"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="Miyagi, Ogushiku, Van Lenten"
          value={filters.query}
          onChange={(e) => change({ query: e.currentTarget.value })}
        />
        <Select
          label="Chart section"
          size="md"
          placeholder="All sections"
          data={SECTION_OPTIONS}
          value={section?.id ?? null}
          onChange={(value) => change({ section: value ?? "" })}
          searchable
          clearable
          nothingFoundMessage="No section matches"
        />
        <Switch
          label="Needs review"
          size="md"
          color="red"
          checked={filters.review}
          onChange={(e) => change({ review: e.currentTarget.checked })}
        />
      </form>

      {section && (section.notes.length > 0 || sectionDoubts.length > 0) && (
        <Stack gap="xs" maw="70ch">
          <Title order={2} size="h4">
            {section.id} {section.title}
          </Title>
          {section.notes.map((note) => (
            <Text key={note}>{note}</Text>
          ))}
          {sectionDoubts.map((a) => (
            <Alert key={a.id} color="red" title="Section number unclear">
              {a.detail}
            </Alert>
          ))}
        </Stack>
      )}

      <Stack gap="xs">
        <Text size="sm" c="gray.7" aria-live="polite" className="count">
          {filtered ? `${results.length} of ${people.length} people` : `${people.length} people`}
        </Text>
        {results.length === 0 ? (
          <Paper withBorder p="xl" className="empty">
            <Text mb="md">Nobody matches. Try only a surname or the first few letters.</Text>
            <Button variant="default" onClick={() => replaceFilters({ query: "", section: "", review: false })}>
              Clear search and filters
            </Button>
          </Paper>
        ) : (
          <Paper withBorder component="ul" className="results">
            {results.map(({ person, via }) => (
              <li key={person.id}>
                <a href={personHref(person.id)}>
                  <span>
                    <Group component="span" gap="sm" align="baseline">
                      <Text span fw={600}>
                        {person.name}
                      </Text>
                      <Text span size="sm" c="gray.7">
                        {person.dates_printed.join(" / ")}
                      </Text>
                    </Group>
                    {via && (
                      <Text span display="block" size="sm" c="gray.7">
                        {via}
                      </Text>
                    )}
                  </span>
                  <span className="reasons">
                    {reviewReasons(person.id).map((r) => (
                      <Badge key={r} component="span" variant="light" color="red">
                        {REASON_LABELS[r] ?? r}
                      </Badge>
                    ))}
                  </span>
                </a>
              </li>
            ))}
          </Paper>
        )}
      </Stack>
    </Stack>
  );
}
