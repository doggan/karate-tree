import { Anchor, Stack, Text, Title } from "@mantine/core";
import { useEffect } from "react";
import { searchHref } from "./route";

export function NotFound() {
  useEffect(() => {
    document.title = "Not found - Karate lineage";
  }, []);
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
