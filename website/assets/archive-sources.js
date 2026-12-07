const archiveSourceTypes = {
  beeldbank: "Foto", archief: "Document", artikelen: "Artikel", library: "Bibliotheek",
  bidprent: "Bidprentje", objecten: "Object", transcripties: "Transcriptie",
};

function appendSourceGroup(body, label, rows) {
  if (!rows.length) return;
  const list = element("ul");
  const more = element("button");
  more.type = "button";
  more.className = "secondary";
  let offset = 0;
  function showNext() {
    const next = rows.slice(offset, offset + 30);
    let firstLink;
    for (const item of next) {
      const row = element("li");
      const link = element("a", recordTitle(item));
      link.href = archiveBase + "#/objecten/" + encodeURIComponent(item.collection) + "/" + encodeURIComponent(item.ident);
      enableSourcePreview(link, archiveBase);
      firstLink ??= link;
      row.append(link, element("small", (archiveSourceTypes[item.collection] || item.collection) + " · " + item.ident));
      list.append(row);
    }
    offset += next.length;
    more.hidden = offset >= rows.length;
    more.textContent = "Toon " + Math.min(30, rows.length - offset) + " meer";
    return firstLink;
  }
  more.onclick = () => showNext()?.focus();
  body.append(element("h3", label + " (" + rows.length + ")"), list, more);
  showNext();
}

// One disclosure stays in place while the quick answer gives way to the article.
function createSourceList() {
  const panel = element("details");
  panel.className = "archive-sources";
  const body = element("div");
  panel.append(element("summary", "Bronnen bekijken"), body);
  let current, loaded = false;
  async function load() {
    if (!panel.open || !current || loaded) return;
    const state = current;
    loaded = true;
    try {
      body.setAttribute("aria-busy", "true");
      if (!body.childElementCount) body.textContent = "Bronnen ophalen…";
      const items = state.answer.foundSources ?? await request(
        "/api/ai-search/answers/" + encodeURIComponent(state.answer.id) + "/sources",
      );
      if (state !== current) return;
      const key = item => item.collection + "/" + item.ident;
      const found = new Map(items.map(item => [key(item), item]));
      const used = [];
      for (const ref of state.answer.sources || []) {
        const item = found.get(key(ref));
        if (item) { used.push(item); found.delete(key(ref)); }
      }
      body.replaceChildren();
      appendSourceGroup(body, state.usedLabel, used);
      appendSourceGroup(body, used.length ? "Overige gevonden archiefstukken" : "Gevonden archiefstukken", [...found.values()]);
      if (!body.childElementCount) body.textContent = "Er zijn geen bronnen bewaard bij dit antwoord.";
    } catch {
      if (state !== current) return;
      const retry = element("button", "Opnieuw proberen");
      retry.type = "button";
      retry.onclick = () => { loaded = false; load(); };
      body.replaceChildren(element("p", "De bronnen konden niet worden opgehaald."), retry);
    } finally {
      if (state === current) body.removeAttribute("aria-busy");
    }
  }
  panel.ontoggle = load;
  return {
    panel,
    update(answer, usedLabel, version) {
      panel.hidden = !answer;
      if (!answer || current?.version === version) return;
      current = {answer, usedLabel, version};
      loaded = false;
      load();
    },
  };
}
