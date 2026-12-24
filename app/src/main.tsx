import "@mantine/core/styles.css";
import "./styles.css";
import { Anchor, Badge, Container, createTheme, Group, MantineProvider, Text } from "@mantine/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LineagePage } from "./LineagePage";
import { PersonPage } from "./PersonPage";
import { searchHref, useRoute } from "./route";
import { SearchPage } from "./SearchPage";

const theme = createTheme({
  primaryColor: "indigo",
  defaultRadius: "md",
  components: {
    Badge: Badge.extend({ defaultProps: { tt: "none", fw: 500, radius: "sm" } }),
  },
});

function App() {
  const route = useRoute();
  // The tree uses the full width of the window.
  const wide = route.page === "lineage";
  return (
    <>
      <header className="site-header">
        <Container size="lg" fluid={wide} py="md">
          <Group justify="space-between">
            <Group gap="sm" align="baseline">
              <Anchor href={searchHref({})} c="dark.9" fw={700} fz="lg" underline="never">
                Karate lineage
              </Anchor>
              <Text c="gray.7" size="sm">
                From the Karateka Keizu chart, 2000
              </Text>
            </Group>
            {route.page !== "search" && <Anchor href={searchHref({})}>Search all people</Anchor>}
          </Group>
        </Container>
      </header>
      <Container component="main" size="lg" fluid={wide} py={wide ? "md" : "xl"}>
        {route.page === "search" && <SearchPage filters={route.filters} />}
        {route.page === "person" && <PersonPage id={route.id} />}
        {route.page === "lineage" && <LineagePage id={route.id} />}
      </Container>
    </>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");
createRoot(root).render(
  <StrictMode>
    <MantineProvider theme={theme} forceColorScheme="light">
      <App />
    </MantineProvider>
  </StrictMode>,
);
