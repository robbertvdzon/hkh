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
async function request(path, options) {
  const token = sessionStorage.getItem("archief-account");
  const headers = { ...options?.headers };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(apiUrl(path), {
    credentials: "include",
    ...options,
    headers,
  }).catch(() => {
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  });
  if (!r.ok)
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  return await r.json();
}
async function search(query, page = 0) {
  const sequence = ++following;
  results.textContent = "De collectie wordt doorzocht…";
  const params = new URLSearchParams(new FormData(archive));
  for (const [key, value] of [...params]) if (!value) params.delete(key);
  for (const entry of activeFilters) params.append("filter", entry);
  params.set("q", query);
  params.set("page", String(page));
  const data = await request("/api/collections/search?" + params);
  if (sequence !== following) return;
  results.replaceChildren(
    element(
      "h2",
      data.total === 1 ? "1 resultaat" : data.total + " resultaten",
    ),
  );
  if (!data.total)
    results.append(
      element("p", "Probeer een ander zoekwoord of gebruik minder filters."),
    );
  results.focus();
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
    summary.append(title);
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
        row.dataset.loaded = "1";
      } catch (e) {
        row.append(element("p", e.message));
      }
    });
    results.append(row);
  }
  for (const [label, next] of [
    ["Vorige", page - 1],
    ["Volgende", page + 1],
  ]) {
    if (next < 0 || next * data.pageSize >= data.total) continue;
    const button = element("button", label);
    button.onclick = () =>
      search(query, next).catch((e) => {
        results.textContent = e.message;
      });
    results.append(button);
  }
}
let following = 0;
const questionForm = document.querySelector("#ask");
const manualMode =
  new URLSearchParams(location.search).get("zoeken") === "handmatig";
document.querySelector("#research").hidden = manualMode;
document.querySelector("#manual").hidden = !manualMode;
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

async function follow(session, sequence) {
  if (sequence !== following) return;
  const path = "/api/ai-search/sessions/" + encodeURIComponent(session.id);
  results.replaceChildren(
    document.querySelector("#investigation").content.cloneNode(true),
  );
  results.querySelector(".asked").textContent = session.turns.at(-1).question;
  results.focus();
  results.scrollIntoView({ block: "start" });
  const phase = results.querySelector(".phase");
  const progress = results.querySelector("progress");
  const steps = results.querySelector(".steps");
  const elapsed = results.querySelector(".elapsed");
  const preview = results.querySelector(".preview");
  const stop = results.querySelector(".stop");
  stop.onclick = async () => {
    stop.disabled = true;
    try {
      const cancelled = await request(path + "/cancel", { method: "POST" });
      if (sequence === following) await follow(cancelled, ++following);
    } catch {
      phase.textContent = "Stoppen is niet gelukt. Probeer het opnieuw.";
      stop.disabled = false;
    }
  };
  let failures = 0;
  while (sequence === following) {
    const turn = session.turns.at(-1);
    if (turn.answerHtml) {
      results.replaceChildren(
        element("h2", turn.title || "Antwoord"),
        element("p", turn.question),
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
      for (const link of content.querySelectorAll("a[href]")) {
        const u = new URL(link.href, location.href);
        if (u.hash.startsWith("#/objecten/")) link.href = "/archief/" + u.hash;
      }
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
          results.append(element("p", "Downloaden is niet gelukt."));
        } finally {
          pdf.disabled = false;
          pdf.textContent = "Download antwoord als PDF";
        }
      };
      results.append(content, pdf);
      if (turn.moreAvailable) {
        const expand = element("button", "Volledig antwoord uitwerken");
        expand.className = "secondary";
        if (turn.moreSummary) results.append(element("p", turn.moreSummary));
        results.append(expand);
        expand.onclick = async () => {
          expand.disabled = true;
          try {
            const updated = await request(
              path + "/turns/" + encodeURIComponent(turn.id) + "/expand",
              { method: "POST" },
            );
            if (sequence === following) await follow(updated, ++following);
          } catch (error) {
            results.append(element("p", error.message));
            expand.disabled = false;
          }
        };
      }
      return;
    }
    if (["CANCELLED", "FAILED", "SUCCEEDED"].includes(turn.status)) {
      phase.textContent =
        turn.status === "CANCELLED"
          ? "Het onderzoek is gestopt."
          : turn.errorMessage ||
            "Er is geen antwoord beschikbaar. Probeer uw vraag opnieuw te stellen.";
      results.querySelector(".research-card").replaceChildren(phase);
      return;
    }
    const message = turn.progressMessage || "De onderzoeker leest uw vraag…";
    if (phase.textContent !== message) phase.textContent = message;
    if (turn.progressPercent != null) progress.value = turn.progressPercent;
    elapsed.textContent =
      "Al " +
      turn.durationSeconds +
      " seconden bezig" +
      (turn.progressPercent == null ? "" : " · " + turn.progressPercent + "%");
    steps.replaceChildren(
      ...(turn.steps || []).map((step) => element("li", step.text)),
    );
    showPreview(turn.preview, preview);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (sequence !== following) return;
    try {
      session = await request(path);
      failures = 0;
    } catch {
      if (sequence !== following) return;
      if (++failures >= 3) {
        results.replaceChildren(
          element(
            "p",
            "De verbinding is verbroken. Open het onderzoek later opnieuw via Mijn archiefvragen.",
          ),
        );
        return;
      }
    }
  }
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
  const button = questionForm.querySelector("button");
  button.disabled = true;
  results.textContent = "Uw onderzoek wordt gestart…";
  try {
    const session = await request("/api/ai-search/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    if (historyPanel.open) listSessions();
    await follow(session, sequence);
  } catch (error) {
    if (sequence === following) results.textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
questionForm.querySelector("button").disabled = false;
document.querySelector("#question").oninput = (event) =>
  event.target.setCustomValidity("");
archive.onsubmit = async (event) => {
  event.preventDefault();
  if (
    archive.elements.from.value &&
    archive.elements.to.value &&
    +archive.elements.from.value > +archive.elements.to.value
  ) {
    results.textContent =
      "Het eindjaar moet gelijk zijn aan of na het beginjaar liggen.";
    results.focus();
    return;
  }
  try {
    await search(archive.elements.q.value.trim());
  } catch (error) {
    results.textContent = error.message;
  }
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
    results.replaceChildren(
      element("h2", recordTitle(p)),
      element("p", p.description || ""),
    );
    for (const [key, value] of Object.entries(p.fields || {}))
      results.append(element("p", key + " · " + value));
    if (p.imageUrl) {
      const img = element("img");
      img.className = "cover";
      img.src = mediaUrl(p.imageUrl);
      img.alt = recordTitle(p);
      results.append(img);
    }
    if (p.pdfUrl) {
      const a = element("a", "Open het document");
      a.href = apiUrl(p.pdfUrl);
      results.append(a);
    }
    results.scrollIntoView();
  } catch (e) {
    results.textContent = e.message;
  }
}
window.addEventListener("hashchange", openObject);
openObject();

const historyPanel = document.querySelector("#history"),
  sessionList = document.querySelector("#sessions"),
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
      b.onclick = async () => {
        try {
          const sequence = ++following;
          await follow(
            await request(
              "/api/ai-search/sessions/" + encodeURIComponent(row.id),
            ),
            sequence,
          );
          results.scrollIntoView();
        } catch (e) {
          results.textContent = e.message;
        }
      };
      sessionList.append(b);
    }
  } catch (e) {
    sessionList.textContent = e.message;
  }
}
function accountButton() {
  account.replaceChildren();
  if (sessionStorage.getItem("archief-account")) {
    const b = element("button", "Uitloggen");
    b.className = "secondary";
    b.onclick = async () => {
      try {
        await request("/api/auth/logout", { method: "POST" });
      } catch {}
      sessionStorage.removeItem("archief-account");
      accountButton();
      listSessions();
    };
    account.append(b);
    return;
  }
  const b = element("button", "Vragen bewaren met Google");
  b.className = "secondary";
  account.append(b);
  b.onclick = async () => {
    try {
      const config = await (await fetch("/assets/google.json")).json();
      if (!window.google) {
        await new Promise((ok, fail) => {
          const s = element("script");
          s.src = "https://accounts.google.com/gsi/client";
          s.onload = ok;
          s.onerror = fail;
          document.head.append(s);
        });
      }
      google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: async (info) => {
          try {
            const data = await request("/api/auth/google", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ idToken: info.credential }),
            });
            sessionStorage.setItem("archief-account", data.token);
            await fetch(apiUrl("/api/ai-search/sessions/claim"), {
              method: "POST",
              credentials: "include",
              headers: { Authorization: "Bearer " + data.token },
            });
            accountButton();
            listSessions();
          } catch (e) {
            account.textContent = e.message;
          }
        },
      });
      account.replaceChildren();
      google.accounts.id.renderButton(account, { locale: "nl", size: "large" });
    } catch {
      account.textContent = "Google-login is momenteel niet bereikbaar.";
    }
  };
}
historyPanel.addEventListener("toggle", () => {
  if (historyPanel.open) {
    accountButton();
    listSessions();
  }
});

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
    };
    list.append(remove);
  }
}
async function loadValues() {
  const version = ++facetRequest;
  const params = new URLSearchParams({
    collection: collectionSelect.value,
    facet: fieldSelect.value,
    facetQuery: fragment.value,
  });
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
collectionSelect.onchange = () => {
  activeFilters.clear();
  paintFilters();
  fieldSelect.replaceChildren();
  fragment.value = "";
  const keys = facetFields[collectionSelect.value] || [];
  facetBox.hidden = !keys.length;
  for (const key of keys) fieldSelect.append(element("option", key));
  loadValues();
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
  }
};
