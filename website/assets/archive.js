const results = document.querySelector("#results");
const archive = document.querySelector("#archive");
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
async function request(path, options) {
  const token = sessionStorage.getItem("archief-account");
  const headers = { ...options?.headers };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(apiUrl(path), {
    credentials: "include",
    ...options,
    headers,
  });
  if (!r.ok)
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  return await r.json();
}
async function search(query, page = 0) {
  const params = new URLSearchParams(new FormData(archive));
  for (const [key, value] of [...params]) if (!value) params.delete(key);
  for (const entry of activeFilters) params.append("filter", entry);
  params.set("q", query);
  params.set("page", String(page));
  const data = await request("/api/collections/search?" + params);
  results.replaceChildren(element("h2", data.total + " resultaten"));
  for (const item of data.items) {
    const row = document.createElement("details");
    row.append(
      element("summary", item.title || item.ident),
      element("p", item.description || ""),
    );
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
          img.src = apiUrl(detail.imageUrl);
          img.alt = item.title;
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
async function ask(question) {
  let session = await request("/api/ai-search/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  return follow(session);
}
let following = 0;
async function follow(session) {
  const sequence = ++following;
  while (sequence === following) {
    const turn = session.turns.at(-1);
    if (turn.answerHtml) {
      results.replaceChildren(element("h2", turn.title || "Antwoord"));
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
        }
      };
      results.append(content, pdf);
      return;
    }
    if (turn.errorMessage || ["FAILED", "CANCELLED"].includes(turn.status))
      throw Error(turn.errorMessage || "Het onderzoek is gestopt.");
    results.textContent =
      turn.progressMessage || "Het archief onderzoekt uw vraag…";
    await new Promise((resolve) => setTimeout(resolve, 3000));
    session = await request(
      "/api/ai-search/sessions/" + encodeURIComponent(session.id),
    );
  }
}
archive.addEventListener("submit", async (e) => {
  e.preventDefault();
  const buttons = archive.querySelectorAll("button");
  buttons.forEach((b) => (b.disabled = true));
  results.textContent = "Even geduld…";
  try {
    const q = archive.elements.q.value.trim();
    if (e.submitter?.value === "ai") {
      if (q.length < 3) throw Error("Typ eerst uw vraag.");
      await ask(q);
    } else {
      following++;
      await search(q);
    }
  } catch (error) {
    results.textContent = error.message;
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
});

async function openObject() {
  if (!location.hash.startsWith("#/objecten/")) return;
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
    results.replaceChildren(
      element("h2", p.title || p.ident),
      element("p", p.description || ""),
    );
    for (const [key, value] of Object.entries(p.fields || {}))
      results.append(element("p", key + " · " + value));
    if (p.imageUrl) {
      const img = element("img");
      img.className = "cover";
      img.src = apiUrl(p.imageUrl);
      img.alt = p.title;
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
      const b = element("button", row.title || row.question);
      b.className = "secondary";
      b.onclick = async () => {
        try {
          await follow(
            await request(
              "/api/ai-search/sessions/" + encodeURIComponent(row.id),
            ),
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
  valueSelect.replaceChildren();
  if (!fieldSelect.value) return;
  try {
    const facet = await request("/api/collections/facets?" + params);
    if (version !== facetRequest) return;
    for (const entry of facet.values) {
      const option = element("option", entry.value + " (" + entry.count + ")");
      option.value = entry.value;
      valueSelect.append(option);
    }
  } catch {
    if (version === facetRequest) {
      const o = element("option", "Waarden niet beschikbaar");
      o.value = "";
      valueSelect.append(o);
    }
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
  timer = setTimeout(loadValues, 220);
};
document.querySelector("#add-filter").onclick = () => {
  if (valueSelect.value) {
    activeFilters.add(fieldSelect.value + ":" + valueSelect.value);
    paintFilters();
  }
};
