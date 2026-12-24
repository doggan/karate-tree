import { Group } from "@mantine/core";

export function Legend() {
  return (
    <Group component="dl" className="legend" gap="xl">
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
  );
}
