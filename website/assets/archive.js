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
let lastManualSearch;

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
  return ["q", "from", "to", "fq", "filter"].some(key => params.has(key));
}

async function search(criteria, page = 0, focusResults = false) {
  const sequence = ++following;
  const params = new URLSearchParams(criteria);
  params.set("page", String(page));
  lastManualSearch = {criteria, page};
  results.textContent = "De collectie wordt doorzocht…";
  let data;
  try {
    data = await request("/api/collections/search?" + params);
  } catch (error) {
    if (sequence === following) {
      results.textContent = error.message;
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
  results.replaceChildren(heading);
  if (!data.total)
    results.append(
      element("p", "Probeer een ander zoekwoord of gebruik minder filters."),
    );
  if (focusResults) results.focus();
  const records = element("div");
  records.className = ["beeldbank", "objecten"].includes(scope) ? "manual-records gallery" : "manual-records";
  results.append(records);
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
    results.append(button);
  }
}
let following = 0;
const questionForm = document.querySelector("#ask");

function showView(name) {
  for (const id of ["research", "manual", "history"]) {
    document.getElementById(id).hidden = id !== name;
  }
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

for (const example of document.querySelectorAll(".example-questions button")) {
  example.onclick = () => {
    const field = document.querySelector("#question");
    field.value = example.textContent.trim();
    field.setCustomValidity("");
    field.focus();
  };
}

function showPreview(preview, box) {
  if (!preview) return;
  const version = JSON.stringify(preview);
  if (box.dataset.preview === version) return;
  box.dataset.preview = version;
  box.replaceChildren();
  box.append(
    element("h3", "Eerste treffers"),
    element(
      "p",
      preview.total +
        " archiefstukken gevonden. De AI beoordeelt nu welke bij uw vraag passen.",
    ),
  );
  const collections = {
    beeldbank: "Beeldbank",
    archief: "Documenten",
    artikelen: "Artikelen",
    library: "Bibliotheek",
    bidprent: "Bidprentjes",
    objecten: "Objecten",
    transcripties: "Transcripties",
  };
  const counts = Object.entries(preview.perCollection || {}).map(
    ([key, n]) => (collections[key] || key) + " (" + n + ")",
  );
  if (counts.length) box.append(element("p", counts.join(" · ")));
  if (preview.terms?.length)
    box.append(element("small", "Gezocht op " + preview.terms.join(", ")));
  const list = element("ul");
  for (const hit of preview.hits) {
    const row = element("li");
    if (hit.imageUrl) {
      const img = element("img");
      img.alt = "";
      img.src = mediaUrl(hit.imageUrl);
      row.append(img);
    }
    const label = element("div");
    label.append(element("strong", recordTitle(hit)));
    if (hit.year || hit.snippet)
      label.append(
        element("small", [hit.year, hit.snippet].filter(Boolean).join(" · ")),
      );
    row.append(label);
    list.append(row);
  }
  box.append(list);
}

function renderAnswer(container, turn, heading) {
  if (container.dataset.answer === turn.id) return;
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
  metadata.textContent = stats.join(" · ");
  container.append(
    element("h2", heading),
    metadata,
    ...(turn.title && turn.title !== turn.question && heading !== "Kort antwoord"
      ? [element("h3", turn.title)]
      : []),
    element(
      "p",
      "Dit antwoord is met AI samengesteld. Raadpleeg de bronnen om gegevens te controleren.",
    ),
  );
  const content = document.createElement("div");
  content.innerHTML = turn.answerHtml;
  if (turn.sourcesHtml) {
    const section = document.createElement("details");
    section.append(element("summary", "Bronnen bekijken"));
    const body = document.createElement("div");
    body.innerHTML = turn.sourcesHtml;
    section.append(body);
    content.append(section);
  }
  for (const link of content.querySelectorAll("a[href]")) enableSourcePreview(link, archiveBase);
  const pdf = element("button", "Download antwoord als PDF");
  pdf.onclick = async () => {
    pdf.disabled = true;
    pdf.textContent = "PDF wordt gemaakt…";
    try {
      const token = sessionStorage.getItem("archief-account");
      const r = await fetch(
        apiUrl(
          "/api/ai-search/" + encodeURIComponent(turn.id) + "/export/pdf",
        ),
        {
          credentials: "include",
          headers: token ? { Authorization: "Bearer " + token } : {},
        },
      );
      if (!r.ok) throw Error();
      const url = URL.createObjectURL(await r.blob()),
        a = element("a");
      a.href = url;
      a.download = "Archiefantwoord.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      container.append(element("p", "Downloaden is niet gelukt."));
    } finally {
      pdf.disabled = false;
      pdf.textContent = "Download antwoord als PDF";
    }
  };
  container.append(content, pdf);
}

function renderProgress(box, turn, cancel) {
  if (!box.firstElementChild) {
    box.append(document.querySelector("#investigation").content.cloneNode(true));
  }
  const phase = box.querySelector(".phase");
  if (["CANCELLED", "FAILED", "SUCCEEDED"].includes(turn.status)) {
    const message = turn.status === "CANCELLED" ? "Het onderzoek is gestopt." :
      turn.errorMessage || "Er is geen antwoord beschikbaar.";
    box.replaceChildren(element("p", message));
    return;
  }
  const message = turn.progressMessage || "De onderzoeker leest uw vraag…";
  if (phase.textContent !== message) phase.textContent = message;
  const progress = box.querySelector("progress");
  if (turn.progressPercent == null) progress.removeAttribute("value");
  else progress.value = turn.progressPercent;
  box.querySelector(".elapsed").textContent = formatDuration(turn.durationSeconds) + " bezig";
  const stop = box.querySelector(".stop");
  stop.textContent = turn.expandsTurnId ? "Artikel stoppen" : "Stoppen";
  stop.onclick = () => cancel(stop);
  const steps = box.querySelector(".steps");
  const texts = (turn.steps || []).map((step) => step.text);
  if (steps.dataset.version !== JSON.stringify(texts)) {
    steps.replaceChildren(...texts.map((text) => element("li", text)));
    steps.dataset.version = JSON.stringify(texts);
  }
  showPreview(turn.preview, box.querySelector(".preview"));
}

function follow(session, sequence, promptForArticle = false) {
  if (sequence !== following) return;
  const path = "/api/ai-search/sessions/" + encodeURIComponent(session.id);
  const last = session.turns.at(-1);
  const original = session.turns.find(t => t.id === last.expandsTurnId) || last;
  const title = element("h1", original.question);
  title.className = "investigation-title";
  const quick = element("section");
  const offer = element("aside");
  offer.className = "article-offer";
  const articleStatus = element("p");
  articleStatus.setAttribute("role", "status");
  const articleLink = element("button");
  articleLink.className = "text-action";
  const article = element("section");
  article.tabIndex = -1;
  articleLink.onclick = (event) => {
    event.preventDefault();
    article.focus({ preventScroll: true });
    article.scrollIntoView({ block: "start" });
  };
  article.className = "archive-article";
  const notice = element("p");
  notice.setAttribute("role", "status");
  results.replaceChildren(title, articleStatus, quick, offer, article, notice);
  showDetail();
  let timer, revision = 0, failures = 0;
  let sending = false;
  function showOffer(state, source) {
    // Tijdens het onderzoek staat de keuze boven de lijst met voorlopige treffers.
    const steps = quick.querySelector(".steps");
    if (steps && offer.nextElementSibling !== steps) steps.before(offer);
    else if (!steps && offer.parentNode !== results) quick.after(offer);
    if (offer.dataset.state === state) return;
    offer.dataset.state = state;
    offer.classList.remove("compact-offer");
    offer.hidden = state === "hidden";
    offer.replaceChildren();
    if (offer.hidden) return;
    if (state === "requested" || state === "waiting") {
      offer.append(element("strong", "Uw artikel is aangevraagd"), element("p", state === "requested"
        ? "U krijgt eerst het korte antwoord. Het artikel volgt hier vanzelf."
        : "Het korte antwoord is klaar. Het aanvullende onderzoek begint zodra de onderzoeker beschikbaar is."));
      return;
    }
    if (state === "no-sources") {
      offer.append(element("p", "De onderzoeker vond te weinig bronnen voor een aanvullend artikel."));
      return;
    }
    const retry = state === "retry";
    const button = element("button", retry ? "Artikel opnieuw aanvragen" : "Uitgebreid artikel aanvragen");
    button.className = "secondary";
    offer.classList.add("compact-offer");
    offer.append(button);
    button.onclick = () => requestArticle(source, button, retry);
  }
  async function requestArticle(source, button, retry = false) {
    if (sending) return;
    sending = true;
    button.disabled = true;
    const endpoint = source.quickFirst && !retry ? "article" : "expand";
    try {
      const updated = await request(path + "/turns/" + encodeURIComponent(source.id) + "/" + endpoint, { method: "POST" });
      if (sequence !== following) return;
      ++revision;
      session = updated;
      notice.textContent = "";
      paint();
    } catch {
      if (sequence === following) notice.textContent = "We konden de aanvraag niet bevestigen. Probeer het opnieuw.";
      button.disabled = false;
    } finally { sending = false; }
  }

  let prompt;
  function updatePrompt(state, source) {
    const eligible = state === "searching" && !source.answerHtml;
    if (prompt?.open && !eligible) prompt.close();
    if (promptForArticle && eligible) {
      promptForArticle = false;
      prompt = document.querySelector("#article-prompt").content.firstElementChild.cloneNode(true);
      results.append(prompt);
      prompt.addEventListener("close", () => {
        prompt.remove();
        if (sequence === following) results.focus({preventScroll:true});
      }, {once:true});
      for (const action of prompt.querySelectorAll("button")) {
        action.onclick = () => {
          if (prompt.querySelector("input").checked) {
            if (rememberAnswer(action.value)) resetAnswerChoice();
            else notice.textContent = "Uw keuze kon niet worden onthouden op dit apparaat.";
          }
          prompt.close();
          if (action.value === "article") requestArticle(source, offer.querySelector("button"));
        };
      }
      prompt.showModal();
    }
  }

  async function cancel(button) {
    button.disabled = true;
    try {
      const updated = await request(path + "/cancel", { method: "POST" });
      if (sequence !== following) return;
      ++revision;
      session = updated;
      paint();
    } catch { notice.textContent = "Stoppen is niet gelukt. Probeer het opnieuw."; button.disabled = false; }
  }
  function paint() {
    clearTimeout(timer);
    const source = session.turns.find(t => t.id === original.id);
    const expanded = session.turns.filter(t => t.expandsTurnId === source.id).at(-1);
    const active = t => ["RUNNING", "SUBMITTING", "QUEUED"].includes(t.status);
    if (source.answerHtml) renderAnswer(quick, source, source.quickFirst || source.answerKind === "short" ? "Kort antwoord" : "Antwoord");
    else renderProgress(quick, source, cancel);
    let state = "hidden";
    if (!expanded && (source.quickFirst || source.moreAvailable)) {
      if (active(source)) state = source.articleRequested ? "requested" : "searching";
      else if (source.answerHtml && source.moreAvailable) state = source.articleRequested ? "waiting" : "answered";
      else if (source.answerHtml && source.articleRequested) state = "no-sources";
    }
    if (expanded && ["CANCELLED", "FAILED"].includes(expanded.status) && source.moreAvailable) state = "retry";
    showOffer(state, source);
    updatePrompt(state, source);
    if (expanded) {
      const label = expanded.answerHtml ? "Lees het uitgebreide artikel ↓" :
        active(expanded) ? "Het artikel wordt geschreven. Bekijk de voortgang ↓" : "Bekijk de status van uw artikel ↓";
      if (articleLink.textContent !== label) {
        articleLink.textContent = label;
        articleStatus.replaceChildren(articleLink);
      }
      if (article.dataset.turn !== expanded.id) {
        article.replaceChildren();
        article.dataset.turn = expanded.id;
      }
      if (expanded.answerHtml) renderAnswer(article, expanded, "Uitgebreid artikel");
      else {
        if (!article.firstElementChild) article.append(element("h2", "Uitgebreid artikel"), element("div"));
        renderProgress(article.lastElementChild, expanded, cancel);
      }
    }
    if (active(source) || state === "waiting" || (expanded && active(expanded))) timer = setTimeout(poll, 1500);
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
    const choice = answerChoice.value;
    const session = await startArchiveQuestion(question, choice);
    if (sequence !== following) return;
    history.pushState(
      null,
      "",
      archiveBase + "#onderzoek=" + encodeURIComponent(session.id),
    );
    await follow(session, sequence, choice === "ask");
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
    results.textContent =
      "Het eindjaar moet gelijk zijn aan of na het beginjaar liggen.";
    results.focus();
    return;
  }
  const criteria = manualParams();
  if (!hasManualCriteria(criteria)) {
    ++following;
    lastManualSearch = null;
    showCollectionCounts(null);
    results.textContent = "Vul een zoekwoord in of kies een zoekfilter.";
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
    const labels = {beeldbank:"Beeldbank", archief:"Documenten", artikelen:"Heemskring-artikelen", library:"Bibliotheek", bidprent:"Bidprentjes", objecten:"Objecten", transcripties:"Transcripties"};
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
const sessionList = document.querySelector("#sessions"),
  account = document.querySelector("#account");
async function listSessions() {
  try {
    const rows = await request("/api/ai-search/sessions");
    sessionList.replaceChildren();
    if (!rows.length)
      sessionList.append(element("p", "U heeft nog geen archiefvragen."));
    for (const row of rows) {
      const b = element("button", row.question || row.title);
      const state =
        {
          SUCCEEDED: "Antwoord klaar",
          CANCELLED: "Gestopt",
          FAILED: "Onderzoek mislukt",
        }[row.status] || "Onderzoek loopt";
      b.append(
        element(
          "small",
          state +
            " · " +
            new Date(row.createdAt).toLocaleString("nl-NL", {
              dateStyle: "short",
              timeStyle: "short",
            }),
        ),
      );
      b.className = "secondary";
      b.onclick = () =>
        location.assign(archiveBase + "#onderzoek=" + encodeURIComponent(row.id));
      sessionList.append(b);
    }
  } catch (e) {
    sessionList.textContent = e.message;
  }
}
async function accountButton() {
  await sharedSessionReady;
  updateAccountLink();
  const signedIn = Boolean(sessionStorage.getItem("archief-account"));
  document.querySelector("#account-intro").textContent = signedIn
    ? "U bent ingelogd met Google. Open een vraag om de voortgang of het antwoord te bekijken."
    : "Log in met Google om uw archiefvragen ook op een ander apparaat terug te vinden.";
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
      listSessions();
    };
    account.append(b);
    return;
  }
  renderArchiveLogin(account, () => {
    accountButton();
    return listSessions();
  });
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
const fieldSelect = document.querySelector("#facet-key"),
  valueSelect = document.querySelector("#facet-value"),
  fragment = document.querySelector("#facet-query");
let facetRequest = 0,
  timer;
function paintFilters() {
  const list = document.querySelector("#filters");
  list.replaceChildren();
  for (const entry of activeFilters) {
    const remove = element("button", entry + " ×");
    remove.type = "button";
    remove.className = "secondary";
    remove.setAttribute("aria-label", "Filter verwijderen: " + entry);
    remove.onclick = () => {
      activeFilters.delete(entry);
      paintFilters();
      archive.requestSubmit();
    };
    list.append(remove);
  }
}
async function loadValues() {
  const version = ++facetRequest;
  const params = manualParams();
  params.set("facet", fieldSelect.value);
  params.set("facetQuery", fragment.value);
  const add = document.querySelector("#add-filter");
  function prompt(text) {
    const option = element("option", text);
    option.value = "";
    valueSelect.replaceChildren(option);
    add.disabled = true;
  }
  prompt("Filterwaarden ophalen…");
  if (!fieldSelect.value) return;
  try {
    const facet = await request("/api/collections/facets?" + params);
    if (version !== facetRequest) return;
    if (!facet.values.length) {
      prompt("Geen waarden gevonden");
      return;
    }
    valueSelect.replaceChildren();
    add.disabled = false;
    for (const entry of facet.values) {
      const option = element("option", entry.value + " (" + entry.count + ")");
      option.value = entry.value;
      valueSelect.append(option);
    }
  } catch {
    if (version === facetRequest) prompt("Waarden niet beschikbaar");
  }
}
collectionPicker.onchange = () => {
  activeFilters.clear();
  paintFilters();
  fieldSelect.replaceChildren();
  fragment.value = "";
  const keys = facetFields[collectionSelect.value] || [];
  facetBox.hidden = !keys.length;
  for (const key of keys) fieldSelect.append(element("option", key));
  ++facetRequest;
  if (document.querySelector("#manual-options").open) loadValues();
  const criteria = manualParams();
  if (hasManualCriteria(criteria)) archive.requestSubmit();
  else {
    ++following;
    lastManualSearch = null;
    results.replaceChildren();
    showCollectionCounts(null);
  }
};
document.querySelector("#manual-options").ontoggle = event => {
  if (event.target.open && !facetBox.hidden) loadValues();
};
fieldSelect.onchange = () => {
  fragment.value = "";
  loadValues();
};
fragment.oninput = () => {
  clearTimeout(timer);
  ++facetRequest;
  document.querySelector("#add-filter").disabled = true;
  timer = setTimeout(loadValues, 220);
};
document.querySelector("#add-filter").onclick = () => {
  if (valueSelect.value) {
    activeFilters.add(fieldSelect.value + ":" + valueSelect.value);
    paintFilters();
    archive.requestSubmit();
  }
};

async function routeArchive() {
  const sequence = ++following;
  results.replaceChildren();
  const match = /^#onderzoek=([a-f0-9-]{36})(&artikelkeuze)?$/i.exec(location.hash);
  if (match) {
    if (match[2]) history.replaceState(null, "", location.pathname + location.search + "#onderzoek=" + match[1]);
    showDetail("Uw onderzoek wordt geopend…");
    try {
      await follow(
        await request("/api/ai-search/sessions/" + match[1]),
        sequence, Boolean(match[2]),
      );
    } catch (error) {
      if (sequence === following) results.textContent = error.message;
    }
  } else if (location.hash.startsWith("#/objecten/")) {
    showDetail("Archiefstuk ophalen…");
    await openObject();
  } else {
    const params = new URLSearchParams(location.search);
    if (params.get("weergave") === "mijn-vragen") {
      showView("history");
      accountButton();
      listSessions();
    } else {
      resetAnswerChoice();
      const manual = params.get("zoeken") === "handmatig";
      showView(manual ? "manual" : "research");
      if (manual && lastManualSearch) search(lastManualSearch.criteria, lastManualSearch.page);
      questionForm.querySelector("button[type=submit]").disabled = false;
    }
  }
}
window.addEventListener("hashchange", routeArchive);
routeArchive();
