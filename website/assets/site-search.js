(async () => {
  const input = document.querySelector("#site-query");
  const status = document.querySelector("#site-status");
  const query = new URLSearchParams(location.search).get("q")?.trim() || "";
  input.value = query;
  if (!query) return;

  const normalize = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("nl");
  const terms = normalize(query).split(/\s+/);
  status.textContent = "De website wordt doorzocht…";
  try {
    const response = await fetch("/website-zoeken/paginas.json");
    if (!response.ok) throw new Error();
    const pages = await response.json();
    const hits = [];
    for (const page of pages) {
      const title = normalize(page.title);
      const content = normalize(page.text);
      if (!terms.every(term => title.includes(term) || content.includes(term))) continue;
      const score = terms.filter(term => title.includes(term)).length * 2 + Number(page.section === "Praktische informatie");
      hits.push({page, score});
    }
    hits.sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title, "nl"));
    status.textContent = hits.length
      ? hits.length + (hits.length === 1 ? " pagina gevonden." : " pagina’s gevonden.")
      : "Geen pagina’s gevonden. Probeer een ander woord.";
    const list = document.querySelector("#site-results");
    for (const {page} of hits) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.textContent = page.title;
      link.href = page.url;
      const section = document.createElement("small");
      section.textContent = page.section;
      item.append(link, section);
      list.append(item);
    }
  } catch {
    status.textContent = "De zoeklijst kon niet worden geladen. Probeer het opnieuw of kies een onderdeel uit het hoofdmenu.";
  }
})();
