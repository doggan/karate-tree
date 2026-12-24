import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PersonPage } from "./PersonPage";
import { searchHref, useRoute } from "./route";
import { SearchPage } from "./SearchPage";
import "./styles.css";

function App() {
  const route = useRoute();
  return (
    <>
      <header>
        <a href={searchHref({})}>Karate lineage</a>
        <span>From the Karateka Keizu chart, 2000</span>
        {route.page === "person" && (
          <a className="to-search" href={searchHref({})}>
            Search all people
          </a>
        )}
      </header>
      {route.page === "person" ? <PersonPage id={route.id} /> : <SearchPage filters={route.filters} />}
    </>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
