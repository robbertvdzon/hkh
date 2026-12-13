const archiveBase = document.querySelector(".archive-page").dataset.base;
const results = document.querySelector("#results");
const archive = document.querySelector("#archive");
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function recordTitle(item) {
  const title = item.title?.trim();
  if (title && !/^(?:fotograaf|straat|titel|beschrijving)\s*:\s*$/i.test(title))
    return title;
  const description = (item.description || item.snippet || "").trim();
  if (!description) return "Archiefstuk " + item.ident;
  return description.length <= 110
    ? description
    : description.slice(0, 110).replace(/\s+\S*$/, "") + "…";
}

function mediaUrl(value) {
  const url = new URL(value, location.origin);
  if (
    url.hostname === "hkh.vdzonsoftware.nl" &&
    /^\/api\/collection-(media|thumbnail)\//.test(url.pathname)
  ) {
    return apiUrl(url.pathname + url.search);
  }
  return apiUrl(value);
}
const collectionPicker = archive.querySelector(".collection-picker");
const collectionChoices = [...collectionPicker.querySelectorAll("input")];
const manualResults = document.querySelector("#manual-results");

function showCollectionCounts(counts) {
  const values = new Map((counts || []).map(entry => [entry.collection, entry.count]));
  const total = [...values.values()].reduce((sum, n) => sum + n, 0);
  for (const choice of collectionChoices) {
    const badge = choice.parentElement.querySelector("small");
    badge.hidden = !counts;
    badge.textContent = counts ? (choice.value ? values.get(choice.value) || 0 : total).toLocaleString("nl-NL") : "";
  }
}

function manualParams() {
  const params = new URLSearchParams(new FormData(archive));
  for (const key of ["title", "description"]) {
    const value = params.get(key).trim();
    if (value) params.append("fq", key + ":" + value);
    params.delete(key);
  }
  params.set("q", params.get("q").trim());
  for (const [key, value] of [...params]) if (!value) params.delete(key);
  for (const entry of activeFilters) params.append("filter", entry);
  return params;
}

function hasManualCriteria(params) {
  return ["q", "collection", "from", "to", "fq", "filter"].some(key => params.has(key));
}

async function search(criteria, page = 0, focusResults = false) {
  const sequence = ++following;
  const params = new URLSearchParams(criteria);
  params.set("page", String(page));
  history.replaceState({...history.state, manualSearch: {
    criteria: criteria.toString(), page, fields: [...new FormData(archive)], expanded: document.querySelector("#manual-options").open,
  }}, "");
  manualResults.textContent = "De collectie wordt doorzocht…";
  let data;
  try {
    data = await request("/api/collections/search?" + params);
  } catch (error) {
    if (sequence === following) {
      manualResults.textContent = error.message;
      showCollectionCounts(null);
    }
    return;
  }
  if (sequence !== following) return;
  showCollectionCounts(data.collectionCounts);
  const scope = criteria.get("collection");
  const collectionLabel = collectionChoices.find(choice => choice.value === scope)?.nextElementSibling.textContent;
  const heading = element("h2", data.total.toLocaleString("nl-NL") + (data.total === 1 ? " resultaat" : " resultaten") +
    (collectionLabel ? " in " + collectionLabel : ""));
  manualResults.replaceChildren(heading);
  if (!data.total)
    manualResults.append(
      element("p", "Probeer een ander zoekwoord of gebruik minder filters."),
    );
  if (focusResults) manualResults.focus();
  const records = element("div");
  records.className = ["beeldbank", "objecten"].includes(scope) ? "manual-records gallery" : "manual-records";
  manualResults.append(records);
  for (const item of data.items) {
    const row = document.createElement("details");
    const summary = element("summary");
    const title = element("span", recordTitle(item));
    const photo = item.thumbnailUrl || item.imageUrl;
    if (photo) {
      const thumb = element("img");
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.src = mediaUrl(photo);
      summary.append(thumb);
    }
    const description = (item.documentSnippet || item.description || "").trim();
    const text = element("span");
    const collection = {archief:"Document", beeldbank:"Foto", library:"Bibliotheek", bidprent:"Bidprentje", artikelen:"Artikel", objecten:"Object", transcripties:"Transcriptie"};
    text.append(element("small", [collection[item.collection] || item.collection, item.year, "nr. " + item.ident].filter(Boolean).join(" · ")), title);
    if (description && description !== title.textContent) text.append(element("span", description.length > 150 ? description.slice(0,147) + "…" : description));
    text.className = "record-caption";
    summary.append(text);
    summary.className = "record-summary";
    row.append(summary, element("p", item.description || ""));
    row.addEventListener("toggle", async () => {
      if (!row.open || row.dataset.loaded) return;
      try {
        const detail = await request(
          "/api/collections/" +
            encodeURIComponent(item.collection) +
            "/" +
            encodeURIComponent(item.ident),
        );
        for (const [field, value] of Object.entries(detail.fields || {}))
          row.append(element("p", field + " · " + value));
        if (detail.imageUrl) {
          const img = document.createElement("img");
          img.className = "cover";
          img.src = mediaUrl(detail.imageUrl);
          img.alt = recordTitle(item);
          row.append(img);
        }
        if (detail.pdfUrl) {
          const link = element("a", "Open het document");
          link.href = apiUrl(detail.pdfUrl);
          row.append(link);
        }
        const full = element("a", "Bekijk het archiefstuk");
        full.href = location.pathname + location.search + "#/objecten/" + encodeURIComponent(item.collection) + "/" + encodeURIComponent(item.ident);
        row.append(full);
        row.dataset.loaded = "1";
      } catch (e) {
        row.append(element("p", e.message));
      }
    });
    records.append(row);
  }
  for (const [label, next] of [
    ["Vorige", page - 1],
    ["Volgende", page + 1],
  ]) {
    if (next < 0 || next * data.pageSize >= data.total) continue;
    const button = element("button", label);
    button.onclick = () => search(criteria, next, true);
    manualResults.append(button);
  }
}
let following = 0;
const questionForm = document.querySelector("#ask");

function pushArchivePage(url) {
  history.replaceState({...history.state, scrollY: window.scrollY}, "");
  history.pushState({archiveFrom: location.href}, "", url);
}

function backDestination() {
  const from = history.state?.archiveFrom || document.referrer;
  if (from && new URL(from).origin === location.origin && from !== location.href) return from;
  return "";
}

function updateBackLink(link) {
  const from = backDestination();
  const fallback = location.hash.startsWith("#/objecten/")
    ? archiveBase + "?zoeken=handmatig" : archiveBase;
  link.href = from || fallback;
  link.textContent = from ? "← Terug" : fallback === archiveBase ? "← Naar het archief" : "← Naar handmatig zoeken";
}

document.querySelector(".archive-page").addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.hasAttribute("data-archive-back")) {
    if (backDestination() && (history.state?.archiveFrom || history.length > 1)) {
      event.preventDefault();
      history.back();
    }
    return;
  }
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.pathname !== location.pathname ||
      !(url.hash.startsWith("#onderzoek=") || url.hash.startsWith("#/objecten/") ||
        url.searchParams.get("weergave") === "mijn-vragen")) return;
  if (url.href === location.href) return;
  event.preventDefault();
  pushArchivePage(url);
  routeArchive();
  window.scrollTo(0, 0);
});

function showView(name) {
  for (const id of ["research", "manual", "history", "account-view"]) {
    document.getElementById(id).hidden = id !== name;
  }
  for (const link of document.querySelectorAll("[data-archive-back]")) updateBackLink(link);
  document.querySelector("#research-nav").hidden = name !== "detail";
  results.classList.toggle("research-detail", name === "detail");
}
function showDetail(message) {
  showView("detail");
  if (message) results.textContent = message;
  results.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes
    ? minutes + " min " + (seconds % 60) + " sec"
    : seconds + " sec";
}

function renderAnswer(container, turn, heading, shared = false) {
  if (!shared && container.dataset.answer === turn.id) return;
  container.dataset.answer = turn.id;
  container.replaceChildren();
  const metadata = element("p");
  metadata.className = "answer-meta";
  const stats = [];
  if (Number.isFinite(turn.durationSeconds))
    stats.push("Onderzoekstijd " + formatDuration(turn.durationSeconds));
  if (Array.isArray(turn.sources))
    stats.push(
      turn.sources.length === 1
        ? "1 bron gebruikt"
        : turn.sources.length + " bronnen gebruikt",
    );
  const articleTitle = heading === "Uitgebreid artikel" || shared;
  if (articleTitle && turn.title) stats.unshift(heading);
  metadata.textContent = stats.join(" · ");
  container.append(
    element("h2", articleTitle && turn.title ? turn.title : heading),
    metadata,
    ...(!articleTitle && turn.title && turn.title !== turn.question && heading !== "Kort antwoord"
      ? [element("h3", turn.title)]
      : []),
    element(
      "p",
      "Dit antwoord is met AI samengesteld. Raadpleeg de bronnen om gegevens te controleren.",
    ),
  );
  const content = document.createElement("div");
  const fragment = document.createElement("template");
  fragment.innerHTML = turn.answerHtml;
  // Early answers appended a generated bibliography directly to the narrative.
  const legacy = fragment.content.lastElementChild;
  if (legacy?.matches("section") && legacy.querySelector(":scope > hr + h2")?.textContent.trim() === "Bronnen en afbeeldingen")
    legacy.remove();
  content.append(fragment.content);
  for (const link of content.querySelectorAll("a[href]")) enableSourcePreview(link, archiveBase);
  container.append(content);
  if (shared) return;
  if (heading === "Uitgebreid artikel" || heading === "Antwoord") metadata.after(shareControls(turn.id));
}

function follow(session, sequence) {
  if (sequence !== following) return;
  const path = "/api/ai-search/sessions/" + encodeURIComponent(session.id);
  const last = session.turns.at(-1);
  if (last.method === "OPENROUTER") return followArchiveArticle(session, sequence, path);
  const original = session.turns.find(t => t.id === last.expandsTurnId) || last;
  const title = element("h1", original.question);
  title.className = "investigation-title";
  const progress = document.querySelector("#investigation").content.firstElementChild.cloneNode(true);
  const bar = progress.querySelector("progress");
  const stop = progress.querySelector(".stop");
  const quick = element("section");
  const readQuick = progress.querySelector(".read-quick");
  readQuick.onclick = () => {
    const heading = quick.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: "start"});
  };
  const article = element("section");
  const sources = createSourceList();
  const earlier = element("details");
  earlier.append(element("summary", "Eerste snelle antwoord teruglezen"));
  const notice = element("p");
  notice.setAttribute("role", "status");
  results.replaceChildren(title, progress, notice, article, quick, sources.panel, earlier);
  showDetail();
  let timer, revision = 0, failures = 0;
  let stoppedWaiting = false;
  stop.onclick = async () => {
    stop.disabled = true;
    try {
      const updated = await request(path + "/cancel", {method: "POST"});
      if (sequence !== following) return;
      ++revision;
      const latest = updated.turns.at(-1);
      stoppedWaiting = latest?.id === original.id && latest.status === "SUCCEEDED" && !latest.articleRequested;
      session = updated;
      notice.textContent = "";
      paint();
    } catch {
      if (sequence === following) notice.textContent = "Stoppen is niet gelukt. Probeer het opnieuw.";
    } finally { stop.disabled = false; }
  };
  function paint() {
    clearTimeout(timer);
    const source = session.turns.find(t => t.id === original.id);
    const expanded = session.turns.filter(t => t.expandsTurnId === source.id).at(-1);
    const current = expanded || source;
    const waiting = !expanded && source.status === "SUCCEEDED" && source.articleRequested && source.moreAvailable;
    const running = waiting || ["RUNNING", "SUBMITTING", "QUEUED"].includes(current.status);
    const complete = !running && !stoppedWaiting && current.status === "SUCCEEDED";
    const ready = Boolean(expanded?.answerHtml);
    const provisional = Boolean(source.answerHtml && running);
    const message = progress.querySelector(".phase");
    progress.hidden = !running;
    readQuick.hidden = !provisional;
    if (running) {
      const update = current.progressMessage || "De onderzoeker bereidt de zoekopdracht voor…";
      const phase = waiting ? "Het uitgebreide artikel staat in de wachtrij." :
        expanded ? update.replace(/^Het antwoord wordt geschreven uit (\d+ archiefstukken)/, "Artikel schrijven · $1") : update;
      if (message.textContent !== phase) message.textContent = phase;
      const detail = progress.querySelector(".live-activity");
      const lastStep = current.steps?.at(-1)?.text;
      const activity = waiting ? "" : current.liveActivity || (lastStep && !phase.includes(lastStep) ? lastStep : "");
      if (detail.textContent !== activity) detail.textContent = activity;
      detail.parentElement.hidden = !activity;
      const percent = current.progressPercent || 0;
      const scaled = expanded ? 50 + percent * .49 : waiting ? 50 : source.articleRequested ? percent * .5 : percent;
      bar.value = Math.min(99, Math.max(bar.value, Math.round(scaled)));
      progress.querySelector(".elapsed").textContent = bar.value + "% · " + formatDuration((source.durationSeconds || 0) + (expanded?.durationSeconds || 0));
    } else if (stoppedWaiting || current.status === "CANCELLED") {
      notice.textContent = source.answerHtml ? "Het uitgebreide onderzoek is gestopt. Uw snelle antwoord en bronnen staan hieronder." : "Het onderzoek is gestopt.";
    } else if (!complete) {
      notice.textContent = current.errorMessage || "Het onderzoek kon niet worden afgerond.";
    } else if (!ready && source.articleRequested && !source.moreAvailable) {
      notice.textContent = "Er zijn te weinig bronnen voor een uitgebreider artikel.";
    }
    stop.textContent = expanded || waiting ? "Artikel stoppen" : "Onderzoek stoppen";
    article.hidden = !ready;
    if (ready) renderAnswer(article, expanded, "Uitgebreid artikel");
    earlier.hidden = !ready || !source.answerHtml;
    if (ready && quick.parentElement !== earlier) earlier.append(quick);
    quick.hidden = !source.answerHtml;
    if (source.answerHtml) {
      renderAnswer(quick, source, source.quickFirst || expanded || source.answerKind === "short" ? "Kort antwoord" : "Antwoord");
      if (source.quickFirst || expanded) quick.querySelector("h2").textContent = provisional ? "Voorlopig snel antwoord" : "Snel antwoord";
      let hint = quick.querySelector(".quick-note");
      if (provisional && !hint) {
        hint = element("p", "Meer details volgen in het uitgebreide artikel.");
        hint.className = "quick-note";
        quick.firstElementChild.after(hint);
      } else if (!provisional) hint?.remove();
    }
    const answer = ready ? expanded : source;
    sources.update(answer.answerHtml || source.preview ? answer : null,
      ready ? "Bronnen bij het artikel" : "Bronnen bij het antwoord",
      [answer.id, answer.status, source.steps?.length, expanded?.status].join("/"));
    if (running) timer = setTimeout(poll, 1500);
  }
  async function poll() {
    if (sequence !== following) return;
    const version = revision;
    try {
      const updated = await request(path);
      if (sequence !== following || version !== revision) return;
      session = updated;
      if (failures) notice.textContent = "";
      failures = 0;
      paint();
    } catch {
      if (sequence !== following || version !== revision) return;
      if (++failures >= 3) notice.textContent = "De verbinding is onderbroken. We proberen het onderzoek opnieuw op te halen.";
      timer = setTimeout(poll, failures >= 3 ? 6000 : 1500);
    }
  }
  paint();
}

questionForm.onsubmit = async (event) => {
  event.preventDefault();
  const field = document.querySelector("#question");
  const question = field.value.trim();
  if (question.length < 3) {
    field.setCustomValidity("Schrijf een vraag van ten minste drie tekens.");
    field.reportValidity();
    return;
  }
  const sequence = ++following;
  const button = questionForm.querySelector("button[type=submit]");
  button.disabled = true;
  showDetail("Uw onderzoek wordt gestart…");
  try {
    const session = await startArchiveQuestion(question);
    if (sequence !== following) return;
    pushArchivePage(archiveBase + "#onderzoek=" + encodeURIComponent(session.id));
    await follow(session, sequence);
  } catch (error) {
    if (sequence === following) results.textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
questionForm.querySelector("button[type=submit]").disabled = false;
document.querySelector("#question").oninput = (event) =>
  event.target.setCustomValidity("");
archive.onsubmit = async (event) => {
  event.preventDefault();
  if (
    archive.elements.from.value &&
    archive.elements.to.value &&
    +archive.elements.from.value > +archive.elements.to.value
  ) {
    ++following;
    showCollectionCounts(null);
    manualResults.textContent =
      "Het eindjaar moet gelijk zijn aan of na het beginjaar liggen.";
    manualResults.focus();
    return;
  }
  const criteria = manualParams();
  if (!hasManualCriteria(criteria)) {
    ++following;
    history.replaceState({...history.state, manualSearch: null}, "");
    showCollectionCounts(null);
    manualResults.textContent = "Vul een zoekwoord in of kies een zoekfilter.";
    archive.elements.q.focus();
    return;
  }
  await search(criteria);
};
async function openObject() {
  if (!location.hash.startsWith("#/objecten/")) return;
  const sequence = ++following;
  const path = location.hash.slice(2).split("?")[0].split("/");
  if (path.length !== 3) return;
  try {
    const p = await request(
      "/api/collections/" +
        path
          .slice(1)
          .map((s) => encodeURIComponent(decodeURIComponent(s)))
          .join("/"),
    );
    if (sequence !== following) return;
    const page = element("article");
    page.className = "object-detail";
    const text = element("section");
    const labels = {beeldbank:"Beeldbank", archief:"Documenten", artikelen:"Artikelen", library:"Bibliotheek", bidprent:"Bidprentjes", objecten:"Objecten", transcripties:"Transcripties"};
    const fields = p.fields || {};
    const title = recordTitle(p);
    text.append(element("p", (labels[p.collection] || p.collection) + " · " + p.ident), element("h1", title));
    if (fields.Straatnaam) text.append(element("p", fields.Straatnaam));
    if (p.description && p.description !== title) text.append(element("p", p.description));
    function external(label, url) {
      const a = element("a", label);
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      return a;
    }
    if (p.originalUrl) text.append(external("Bekijk het origineel in ZCBS ↗", p.originalUrl));
    const keyFields = ["Straatnaam", "Wijk in Heemskerk", "Datum opname", "Fotograaf", "Thema", "Uit Map of Album", "Auteur(s)", "Uitgever", "Jaar"];
    function fieldList(entries) {
      const list = element("dl");
      for (const [key, value] of entries) if (value) list.append(element("dt", key), element("dd", value));
      return list;
    }
    const primary = keyFields.filter(key => fields[key]).map(key => [key, fields[key]]);
    if (p.year && !fields.Jaar) primary.push(["Jaar", p.year]);
    if (primary.length) text.append(fieldList(primary));
    const all = element("details");
    all.append(element("summary", "Alle bronvelden"), fieldList(Object.entries(fields)));
    if (Object.keys(fields).length) text.append(all);
    if (p.documentText) {
      const transcript = element("details");
      transcript.append(element("summary", "Documenttekst lezen"), element("p", p.documentText));
      text.append(transcript);
    }
    const visual = element("div");
    const picture = p.imageUrl || p.thumbnailUrl;
    if (picture) {
      const img = element("img");
      img.alt = title;
      img.src = mediaUrl(picture);
      const zoom = element("button");
      zoom.className = "object-zoom";
      zoom.setAttribute("aria-label", "Afbeelding vergroten");
      zoom.append(img);
      zoom.onclick = () => {
        const dialog = element("dialog");
        dialog.className = "object-lightbox";
        dialog.setAttribute("aria-label", title);
        const close = element("button", "Sluiten");
        close.onclick = () => dialog.close();
        dialog.append(close, img.cloneNode());
        document.body.append(dialog);
        dialog.onclose = () => { dialog.remove(); zoom.focus({preventScroll:true}); };
        dialog.showModal();
      };
      visual.append(zoom, external("Afbeelding openen ↗", img.src));
    }
    if (p.pdfUrl) visual.append(external("Document openen (PDF) ↗", mediaUrl(p.pdfUrl)));
    if (picture || p.pdfUrl) page.append(visual);
    page.append(text);
    results.replaceChildren(page);
  } catch (e) {
    results.textContent = e.message;
  }
}
const sessionList = document.querySelector("#sessions");
const historyTable = document.querySelector("#session-list");
const historyStatus = document.querySelector("#history-status");
const selectAll = document.querySelector("#select-questions");
const deleteQuestions = document.querySelector("#delete-questions");
const confirmDelete = document.querySelector("#confirm-delete");
const cancelDelete = document.querySelector("#cancel-delete");
const submitDelete = document.querySelector("#submit-delete");

function updateSelection() {
  const count = sessionList.querySelectorAll("input:checked").length;
  selectAll.checked = count > 0 && count === sessionList.rows.length;
  selectAll.indeterminate = count > 0 && !selectAll.checked;
  deleteQuestions.disabled = count === 0;
  deleteQuestions.textContent = count ? "Selectie verwijderen (" + count + ")" : "Selectie verwijderen";
}

selectAll.onchange = () => {
  for (const box of sessionList.querySelectorAll("input")) box.checked = selectAll.checked;
  updateSelection();
};
sessionList.onchange = updateSelection;

function showConfirmation(open) {
  confirmDelete.hidden = !open;
  deleteQuestions.hidden = open;
  selectAll.disabled = open;
  for (const box of sessionList.querySelectorAll("input")) box.disabled = open;
}

deleteQuestions.onclick = () => {
  const count = sessionList.querySelectorAll("input:checked").length;
  document.querySelector("#delete-prompt").textContent =
    (count === 1 ? "Deze vraag verwijderen?" : "Deze " + count + " vragen verwijderen?") +
    " Ook de bijbehorende antwoorden en deellinks vervallen.";
  showConfirmation(true);
  cancelDelete.focus();
};
cancelDelete.onclick = () => {
  showConfirmation(false);
  deleteQuestions.focus();
};
submitDelete.onclick = async () => {
  submitDelete.disabled = cancelDelete.disabled = true;
  const selected = [...sessionList.querySelectorAll("input:checked")];
  historyStatus.textContent = "Selectie wordt verwijderd…";
  let removed = 0;
  for (const box of selected) {
    try {
      await request("/api/ai-search/sessions/" + encodeURIComponent(box.value), {method: "DELETE"});
      box.closest("tr").remove();
      removed++;
    } catch { /* Houd mislukte vragen geselecteerd voor een nieuwe poging. */ }
  }
  showConfirmation(false);
  submitDelete.disabled = cancelDelete.disabled = false;
  updateSelection();
  historyTable.hidden = !sessionList.rows.length;
  const message = removed === 1 ? "1 vraag verwijderd." : removed + " vragen verwijderd.";
  historyStatus.textContent = removed !== selected.length
    ? message + " Probeer de overgebleven selectie opnieuw te verwijderen."
    : message + (historyTable.hidden ? " U heeft geen eerder gestelde vragen meer." : "");
  if (historyTable.hidden) document.querySelector("#history .crumb").focus();
  else if (deleteQuestions.disabled) selectAll.focus();
  else deleteQuestions.focus();
};

async function listSessions() {
  await sharedSessionReady;
  historyStatus.textContent = "Vragen ophalen…";
  try {
    const rows = await request("/api/ai-search/sessions");
    sessionList.replaceChildren();
    for (const row of rows) {
      const title = row.question || row.title || "Archiefvraag";
      const tr = sessionList.insertRow();
      const box = element("input");
      box.type = "checkbox";
      box.value = row.id;
      box.setAttribute("aria-label", title + " selecteren");
      tr.insertCell().append(box);
      const link = element("a", title);
      link.href = archiveBase + "#onderzoek=" + encodeURIComponent(row.id);
      tr.insertCell().append(link);
      tr.insertCell().textContent = new Date(row.createdAt).toLocaleString("nl-NL", {dateStyle: "short", timeStyle: "short"});
      tr.insertCell().textContent = {SUCCEEDED: "Antwoord klaar", CANCELLED: "Gestopt", FAILED: "Onderzoek mislukt"}[row.status] || "Onderzoek loopt";
    }
    historyTable.hidden = !rows.length;
    historyStatus.textContent = rows.length ? "" : "U heeft nog geen eerder gestelde vragen.";
    updateSelection();
  } catch (e) {
    historyTable.hidden = true;
    historyStatus.textContent = e.message;
  }
}
async function accountButton() {
  await sharedSessionReady;
  updateAccountLink();
  const account = document.querySelector("#account");
  account.replaceChildren();
  if (sessionStorage.getItem("archief-account")) {
    const b = element("button", "Uitloggen");
    b.className = "secondary";
    b.onclick = async () => {
      try {
        await request("/api/auth/logout", { method: "POST" });
      } catch {}
      endSession();
      accountButton();
    };
    account.append(b);
    return;
  }
  renderArchiveLogin(account, accountButton);
}
const facetFields = {
  archief: ["Type publicatie", "Thema", "Auteur(s)", "Uitgever"],
  beeldbank: [
    "Thema",
    "Wijk in Heemskerk",
    "Straatnaam",
    "Fotograaf",
    "Uit Map of Album",
  ],
  library: ["Genre", "Medium", "Auteur(s)"],
  bidprent: ["Geboren te", "Overleden te", "Leeftijd"],
  artikelen: ["Rubriek", "Auteur(s)", "Medium"],
  objecten: ["Thema object", "Materiaal"],
};

const activeFilters = new Set();
const collectionSelect = archive.elements.collection,
  facetBox = document.querySelector("#facet-controls");
const filterList = document.querySelector("#filters");

function paintFilters() {
  filterList.replaceChildren();
  for (const entry of activeFilters) {
    const label = entry.replace(":", ": ");
    const remove = element("button", label + " ×");
    remove.type = "button";
    remove.className = "secondary";
    remove.setAttribute("aria-label", "Filter verwijderen: " + label);
    remove.onclick = () => {
      activeFilters.delete(entry);
      paintFilters();
      closeFacet();
      archive.requestSubmit();
      (filterList.firstElementChild || facetBox.querySelector("summary"))?.focus();
    };
    filterList.append(remove);
  }
}

function closeFacet() {
  const panel = facetBox.querySelector("details[open]");
  if (panel) panel.open = false;
}

function facetPicker(key) {
  const panel = element("details");
  panel.name = "collection-facet";
  const summary = element("summary", key);
  const input = element("input");
  input.type = "search";
  input.placeholder = "Zoek binnen " + key.toLocaleLowerCase("nl");
  input.setAttribute("aria-label", input.placeholder);
  const choices = element("div");
  choices.className = "facet-values";
  const feedback = element("small");
  feedback.setAttribute("role", "status");
  panel.append(summary, input, feedback, choices);
  let timer, revision = 0;
  async function load(version) {
    const params = manualParams();
    params.set("facet", key);
    params.set("facetQuery", input.value.trim());
    try {
      const facet = await request("/api/collections/facets?" + params);
      if (version !== revision || !panel.open || !panel.isConnected) return;
      feedback.textContent = facet.values.length ? "" : "Geen waarden gevonden.";
      for (const {value, count} of facet.values) {
        const button = element("button", value + " (" + count.toLocaleString("nl-NL") + ")");
        button.className = "secondary";
        button.type = "button";
        const entry = key + ":" + value;
        button.disabled = activeFilters.has(entry);
        button.onclick = () => {
          activeFilters.add(entry);
          paintFilters();
          panel.open = false;
          summary.focus();
          archive.requestSubmit();
        };
        choices.append(button);
      }
    } catch {
      if (version === revision) feedback.textContent = "Ophalen is niet gelukt. Open dit filter opnieuw.";
    }
  }
  function refresh(delay) {
    clearTimeout(timer);
    const version = ++revision;
    choices.replaceChildren();
    feedback.textContent = "Waarden ophalen…";
    if (panel.open) timer = setTimeout(() => load(version), delay);
  }
  panel.ontoggle = () => {
    input.value = "";
    refresh(0);
  };
  input.oninput = () => refresh(180);
  input.onkeydown = event => {
    if (event.key === "Enter") {
      event.preventDefault();
      choices.querySelector("button:enabled")?.focus();
    }
  };
  return panel;
}
archive.addEventListener("input", event => {
  if (!facetBox.contains(event.target)) closeFacet();
});
function showFacetFields() {
  const keys = facetFields[collectionSelect.value] || [];
  facetBox.hidden = !keys.length;
  facetBox.replaceChildren(...keys.map(facetPicker));
}
collectionPicker.onchange = () => {
  activeFilters.clear();
  paintFilters();
  showFacetFields();
  if (hasManualCriteria(manualParams())) archive.requestSubmit();
  else {
    ++following;
    history.replaceState({...history.state, manualSearch: null}, "");
    manualResults.replaceChildren();
    showCollectionCounts(null);
  }
};

async function routeArchive() {
  const sequence = ++following;
  results.replaceChildren();
  const match = /^#onderzoek=([a-f0-9-]{36})(&artikelkeuze)?$/i.exec(location.hash);
  if (match) {
    if (match[2]) history.replaceState(history.state, "", location.pathname + location.search + "#onderzoek=" + match[1]);
    showDetail("Uw onderzoek wordt geopend…");
    try {
      await follow(
        await request("/api/ai-search/sessions/" + match[1]),
        sequence,
      );
    } catch (error) {
      if (sequence === following) results.textContent = error.message;
    }
  } else if (location.hash.startsWith("#/gedeeld/")) {
    await openSharedArticle(location.hash.slice("#/gedeeld/".length), sequence);
  } else if (location.hash.startsWith("#/objecten/")) {
    showDetail("Archiefstuk ophalen…");
    await openObject();
  } else {
    const params = new URLSearchParams(location.search);
    if (params.get("weergave") === "mijn-vragen") {
      showView("history");
      await listSessions();
    } else if (params.get("weergave") === "account") {
      showView("account-view");
      accountButton();
    } else {
      const manual = params.get("zoeken") === "handmatig";
      showView(manual ? "manual" : "research");
      const saved = history.state?.manualSearch;
      if (manual && saved && !manualResults.childElementCount) {
        for (const [name, value] of saved.fields) archive.elements.namedItem(name).value = value;
        const criteria = new URLSearchParams(saved.criteria);
        activeFilters.clear();
        for (const filter of criteria.getAll("filter")) activeFilters.add(filter);
        paintFilters();
        showFacetFields();
        document.querySelector("#manual-options").open = saved.expanded;
        await search(criteria, saved.page);
      }
      questionForm.querySelector("button[type=submit]").disabled = false;
    }
  }
}
window.addEventListener("popstate", async () => {
  const href = location.href;
  await routeArchive();
  if (location.href === href && Number.isFinite(history.state?.scrollY)) window.scrollTo(0, history.state.scrollY);
});
routeArchive();

// Eén OpenRouter-beurt bevat zowel de korte reactie als het groeiende artikel.
function followArchiveArticle(session, sequence, path) {
  const turn = session.turns.at(-1);
  const title = element("h1", turn.question);
  title.className = "investigation-title";
  const history = element("details");
  history.append(element("summary", "Eerdere antwoorden in dit gesprek"));
  const progress = document.querySelector("#investigation").content.firstElementChild.cloneNode(true);
  const stop = progress.querySelector(".stop");
  progress.classList.add("router-progress");
  const track = element("ol");
  track.className = "router-track";
  track.setAttribute("aria-label", "Onderzoeksfasen");
  for (const name of ["Archief doorzoeken", "Artikel schrijven", "Bronnen controleren"])
    track.append(element("li", name));
  progress.prepend(track);
  const facts = progress.querySelector(".activity-line");
  const activity = facts.querySelector(".live-activity");
  const pause = element("button", "Pauzeren");
  pause.className = "secondary";
  facts.firstElementChild.textContent = "Uit het archief";
  facts.append(pause);
  let paused = false, nextFact = 0, factTimer, phase = -1, phaseStart;
  const found = new Set();
  pause.onclick = () => {
    paused = !paused;
    pause.textContent = paused ? "Doorgaan" : "Pauzeren";
  };
  function rotate() {
    if (sequence !== following || facts.hidden) return;
    if (!paused) {
      const entries = Array.from(found);
      if (nextFact >= entries.length) nextFact = 0;
      activity.textContent = entries[nextFact++];
    }
    factTimer = setTimeout(rotate, 500);
  }
  function showProgress(t) {
    const current = t.progressPercent >= 90 ? 2 : t.progressPercent >= 65 ? 1 : 0;
    if (phase !== current) {
      phase = current;
      phaseStart = performance.now();
      Array.from(track.children).forEach((item, index) => {
        item.classList.toggle("done", index < phase);
        if (index === phase) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
    }
    const reviewing = phase === 2;
    const bar = progress.querySelector("progress");
    if (reviewing) bar.removeAttribute("value");
    else bar.value = t.progressPercent || 0;
    progress.querySelector(".phase").textContent = t.progressMessage || "Het archief wordt doorzocht…";
    progress.querySelector(".elapsed").textContent = reviewing
      ? "Controle · " + formatDuration(Math.floor((performance.now() - phaseStart) / 1000))
      : formatDuration(t.durationSeconds || 0);
    for (const step of t.steps || []) if (step.text) found.add(step.text);
    if (t.liveActivity) found.add(t.liveActivity);
    facts.hidden = !found.size || reviewing || (phase === 1 && !t.liveActivity && !t.steps?.length);
    if (facts.hidden) {
      clearTimeout(factTimer);
      factTimer = null;
    } else if (!factTimer) rotate();
  }
  const article = element("section");
  const message = element("p");
  message.setAttribute("role", "status");
  const actions = element("section");
  const sources = createSourceList();
  const active = t => ["SUBMITTING", "QUEUED", "RUNNING"].includes(t.status);
  const prior = session.turns.slice(0,-1).filter(t=>t.status==="SUCCEEDED");
  history.hidden = !prior.length;
  for (const t of prior) {
    const details = element("details");
    const text = element("section");
    details.append(element("summary", (t.expandsTurnId ? "Verdieping · " : "") + t.question),text);
    details.ontoggle = () => {
      if (!details.open || text.childElementCount) return;
      renderAnswer(text,t,"Antwoord");
      if (!active(turn) && t.method==="OPENROUTER") text.append(formFor(t));
    };
    history.append(details);
  }
  results.replaceChildren(title, history, progress, message, article, actions, sources.panel);
  showDetail();
  let pending = false, previousHtml = "", timer;
  // Live HTML contains only headings and paragraphs. Keep already-read paragraphs
  // in place as the next fragment arrives, then use the full renderer on completion.
  function showDraft(html) {
    if (!html || previousHtml === html) return;
    const draft = document.createElement("template");
    draft.innerHTML = html;
    const parts = Array.from(draft.content.children);
    for (const [index, part] of parts.entries()) {
      const current = article.children[index];
      if (!current) article.append(part);
      else if (!current.isEqualNode(part)) current.replaceWith(part);
    }
    while (article.childElementCount > parts.length) article.lastElementChild.remove();
    previousHtml = html;
  }
  async function submitAnswer(url, body, feedback) {
    if (pending) return;
    pending = true;
    feedback.textContent = "Uw onderzoek wordt gestart…";
    try {
      const updated = await request(url, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)});
      if (sequence === following) follow(updated, ++following);
    } catch (error) {
      feedback.textContent = error.message;
      pending = false;
    }
  }
  function formFor(t) {
    const form = element("form");
    form.className = "archive-followup";
    const field = element("input");
    field.required = true;
    field.minLength = 3;
    field.maxLength = 1000;
    field.placeholder = "Waar wilt u meer over weten?";
    field.setAttribute("aria-label","Uw vervolgvraag");
    form.append(element("h3","Stel een vervolgvraag"));
    for (const suggestion of t.suggestedFollowUps || []) {
      const button = element("button", suggestion);
      button.type = "button";
      button.className = "secondary";
      button.onclick = () => {field.value = suggestion; field.focus();};
      form.append(button);
    }
    const row = element("div");
    row.append(field,element("button","Vraag verder →"));
    const feedback = element("p");
    feedback.setAttribute("role","status");
    form.append(row, element("small","Elke verzonden vervolgvraag telt als één gewone vraag."),feedback);
    form.onsubmit = event => {
      event.preventDefault();
      if (field.value.trim().length<3) { feedback.textContent="Vul een vervolgvraag in."; return; }
      submitAnswer(path+"/questions",{question:field.value.trim(),followUpTo:t.id},feedback);
    };
    if (t.moreAvailable && !t.expandsTurnId && !session.turns.some(x=>x.expandsTurnId===t.id && x.status==="SUCCEEDED")) {
      const deepen = element("button","Verdiep dit onderzoek");
      deepen.type="button";
      deepen.onclick=()=>submitAnswer(path+"/turns/"+encodeURIComponent(t.id)+"/expand",{},feedback);
      form.append(element("hr"),element("p","Een uitgebreider artikel met een krachtiger model telt als één verdieping."),deepen);
    }
    return form;
  }
  stop.onclick = async () => {
    stop.disabled = true;
    try {
      const updated=await request(path+"/cancel",{method:"POST"});
      if(sequence===following) follow(updated,++following);
    } catch(error) { message.textContent=error.message; stop.disabled=false; }
  };
  function draw(t) {
    if (sequence!==following) return;
    const running=active(t);
    progress.hidden=!running;
    if(running) {
      showProgress(t);
      showDraft(t.answerHtml);
      if (phase === 1) {
        const words = article.innerText.split("Uitgebreid artikel").pop().trim();
        const writing = article.innerText.includes("Uitgebreid artikel") && words;
        progress.querySelector(".phase").textContent += writing
          ? " · " + words.split(/\s+/).length + " woorden"
          : " · De eerste alinea wordt voorbereid.";
      }
      timer=setTimeout(poll,350);
      return;
    }
    clearTimeout(timer);
    clearTimeout(factTimer);
    if(t.status!=="SUCCEEDED"){
      message.textContent=t.errorMessage || "Het onderzoek is gestopt.";
      return;
    }
    renderAnswer(article,t,"Antwoord");
    sources.update(t,"Geraadpleegde bronnen",t.id);
    actions.append(formFor(t));
    message.textContent=t.expandsTurnId?"Verdiepend artikel":"";
  }
  async function poll(){
    if(sequence!==following)return;
    try{
      const updated=await request(path);
      if(sequence!==following)return;
      session=updated;
      message.textContent="";
      if(updated.turns.at(-1).id!==turn.id) follow(updated,++following);
      else draw(updated.turns.at(-1));
    } catch {
      message.textContent="De verbinding is onderbroken. We proberen het opnieuw.";
      timer=setTimeout(poll,3000);
    }
  }
  draw(turn);
}
