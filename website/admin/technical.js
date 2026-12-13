// The administration APIs still enforce the ADMIN role on every individual operation.
const technicalPages = {
  "": "Overzicht",
  archief: "Collectie",
  "ai-instellingen": "AI-instellingen",
  "ai-vergelijken": "AI vergelijken",
  "ai-capaciteit": "Capaciteitstests",
  logboek: "Zoekverzoeken",
  "workflow-logboek": "Workflow-logboek",
};
const adminApi = (path, body, method) =>
  api("/api/admin/" + path, body, method);
const aiApi = (path, body, method) =>
  adminApi("ai-search/" + path, body, method);
const nlNumber = (value) =>
  value == null ? "—" : Number(value).toLocaleString("nl-NL");
const nlDate = (value) =>
  value
    ? new Date(value).toLocaleString("nl-NL", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
const techStatus = (value) =>
  ({
    RUNNING: "Bezig",
    SUCCEEDED: "Geslaagd",
    COMPLETED: "Afgerond",
    FAILED: "Mislukt",
    STOPPED: "Gestopt",
    PAUSED: "Gepauzeerd",
    ACTIVE: "Bezig",
    FINISHED: "Afgerond",
    CANCELLED: "Geannuleerd",
  })[value] ||
  value ||
  "—";
function techLink(label, path) {
  const link = el("a", label);
  link.href = "#/" + path;
  return link;
}
function techBox(title) {
  const box = el("section", undefined, "tech-box");
  box.append(el("h2", title));
  return box;
}
function techStat(title, value) {
  const item = el("div", undefined, "tech-stat");
  item.append(el("span", title), el("strong", value));
  return item;
}
function techTable(labels, rows, empty = "Er zijn nog geen gegevens.") {
  if (!rows.length) return el("p", empty, "hint");
  const wrap = el("div", undefined, "tech-scroll"),
    table = el("table"),
    head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const label of labels) {
    const th = el("th", label);
    th.scope = "col";
    head.append(th);
  }
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of row)
      tr.insertCell().append(
        value instanceof Node ? value : String(value ?? "—"),
      );
  }
  wrap.append(table);
  return wrap;
}
function techDetails(label, data) {
  const details = el("details");
  details.append(
    el("summary", label),
    el("pre", JSON.stringify(data, null, 2)),
  );
  return details;
}
function techSelect(parent, label, options, selected) {
  const wrap = el("label", label),
    field = el("select");
  for (const [value, name] of options)
    field.add(new Option(name, String(value)));
  if (selected !== undefined) field.value = String(selected);
  wrap.append(field);
  parent.append(wrap);
  return field;
}
function techField(parent, label, value = "", type = "text") {
  const [wrap, field] = input(label, value, type);
  parent.append(wrap);
  return field;
}
function techCheck(parent, label, checked = false) {
  const wrap = el("label"),
    field = el("input");
  field.type = "checkbox";
  field.checked = checked;
  wrap.append(field, label);
  parent.append(wrap);
  return field;
}
function techRefresh(box, fn, delay = 6000) {
  setTimeout(() => {
    if (box.isConnected)
      fn().catch((e) => {
        if (box.isConnected) statusLine.textContent = e.message;
      });
  }, delay);
}
function techPath() {
  return location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}
async function showTechnical() {
  const [part = "", ...ids] = techPath();
  const key = Object.hasOwn(technicalPages, part) ? part : "";
  view(key ? technicalPages[key] : "Technisch beheer", () =>
    location.assign("/admin/"),
  );
  const host = el("div", undefined, "tech"),
    menu = el("div", undefined, "tech-menu");
  for (const [path, name] of Object.entries(technicalPages)) {
    const link = techLink(name, path);
    if (path === key) link.setAttribute("aria-current", "page");
    menu.append(link);
  }
  const box = el("div");
  host.append(menu, box);
  screen.append(host);
  box.append(el("p", "Gegevens ophalen…", "hint"));
  const render = {
    "": techOverview,
    archief: techCollection,
    "ai-instellingen": techSettings,
    "ai-vergelijken": techCompare,
    "ai-capaciteit": techCapacity,
    logboek: techRequests,
    "workflow-logboek": techWorkflow,
  }[key];
  try {
    await render(box, ids);
  } catch (e) {
    if (box.isConnected)
      box.replaceChildren(
        el("p", e.message),
        action("Opnieuw proberen", showTechnical, "secondary"),
      );
  }
}
window.addEventListener("hashchange", () => {
  if (
    location.pathname.startsWith("/techniek/") &&
    permissions?.includes("techniek")
  )
    showTechnical();
});
async function techOverview(box) {
  const [d, collection] = await Promise.all([
    adminApi("dashboard"),
    api("/api/redactie/collectiestand"),
  ]);
  const c = d.collection,
    ai = d.ai,
    metrics = el("div", undefined, "tech-summary");
  metrics.append(
    techStat("Archiefstukken", nlNumber(c.totalRecords)),
    techStat("Documenten met tekst", nlNumber(collection.texts)),
    techStat("Bruikbare AI-kaarten", nlNumber(collection.cards)),
    techStat(
      "AI-dienst",
      ai.runtimeConfigured && ai.runtimeReachable
        ? "Verbonden"
        : "Onbereikbaar",
    ),
  );
  const heading = el(
    "p",
    "U bekijkt " +
      collection.environment +
      ". Zoekvragen gebruiken de archiefcollectie van deze omgeving.",
    "hint",
  );
  const usage = techBox("Gebruik van de website");
  const periods = [d.usage.today, d.usage.last7Days, d.usage.last30Days];
  const measures = [
    ["Bezoekers", "uniqueVisitors"],
    ["AI-vragen", "aiQuestions"],
    ["Uitwerkingen", "expansions"],
    ["Handmatige zoekopdrachten", "searches"],
    ["Gemiddelde antwoordtijd", "averageAnswerMs"],
    ["Kosten (API-equivalent)", "costUsd"],
    ["Mislukte verzoeken", "failed"],
  ];
  usage.append(
    techTable(
      ["", "Vandaag", "7 dagen", "30 dagen"],
      measures.map(([title, key]) => [
        title,
        ...periods.map((p) =>
          p[key] == null
            ? "—"
            : key === "averageAnswerMs"
              ? nlNumber(Math.round(p[key] / 1000)) + " sec"
              : key === "costUsd"
                ? Number(p[key]).toLocaleString("nl-NL", {
                    style: "currency",
                    currency: "USD",
                  })
                : nlNumber(p[key]),
        ),
      ]),
    ),
  );
  const status = techBox("Archief en AI");
  status.append(
    el(
      "p",
      "Een AI-kaart vat een archiefstuk samen en voegt zoektermen toe. " +
        nlNumber(c.cards.pending) +
        " stukken wachten op verwerking. Bij " +
        nlNumber(c.cards.failed) +
        " stukken is het maken van de kaart mislukt.",
    ),
    techLink("Collectie bekijken", "archief"),
  );
  box.replaceChildren(
    heading,
    metrics,
    usage,
    status,
    action("Vernieuwen", showTechnical, "secondary"),
  );
}
async function techCollection(box) {
  const [d, run] = await Promise.all([
    adminApi("dashboard"),
    adminApi("collections/scrape/status"),
  ]);
  const totals = techBox("Collecties");
  totals.append(
    techTable(
      ["Collectie", "Archiefstukken"],
      d.collection.collections.map((r) => [r.collection, nlNumber(r.count)]),
    ),
  );
  const job = techBox("Collectie bijwerken");
  if (run?.startedAt) {
    job.append(
      el("p", techStatus(run.status) + " · " + nlDate(run.startedAt)),
      el("p", run.message || ""),
    );
    job.append(
      techTable(
        [
          "Verwerkt",
          "Overgeslagen",
          "Mislukt",
          "Documentteksten",
          "AI-kaarten",
        ],
        [[run.processed, run.skipped, run.failed, run.documents, run.cards]],
      ),
    );
  } else job.append(el("p", "Er is nog geen import gestart in deze omgeving."));
  if (run?.running) {
    job.append(
      action(
        "Import stoppen",
        async button => {
          if (await askInline(button, "De lopende import stoppen?", "", "Import stoppen")) {
            await adminApi("collections/scrape/stop", {});
            await showTechnical();
          }
        },
        "secondary",
      ),
    );
    techRefresh(box, showTechnical);
  } else {
    const mode = techSelect(job, "Wat wilt u bijwerken?", [
      ["FAST", "Collectielijsten"],
      ["FULL", "Volledige collectie, teksten en kaarten"],
      ["TEXT", "Documentteksten"],
      ["CARDS", "AI-kaarten"],
    ]);
    const force = techCheck(
      job,
      "Ook eerder verwerkte stukken opnieuw verwerken",
    );
    job.append(
      action("Bijwerken starten", async button => {
        if (
          !await askInline(button, mode.selectedOptions[0].text + " bijwerken?", "", "Bijwerken starten")
        )
          return;
        await adminApi(
          "collections/scrape?" +
            new URLSearchParams({
              mode: mode.value,
              force: String(force.checked),
            }),
          {},
        );
        await showTechnical();
      }),
    );
  }
  box.replaceChildren(job, totals);
}
async function techSettings(box, ids) {
  const role = ["AGENT", "EXTRACTION", "WRITER", "RESEARCH"].includes(ids[0])
    ? ids[0]
    : "AGENT";
  const d = await aiApi("model?role=" + role),
    models = techBox("Model per taak"),
    options = d.options;
  const apply = async (path, body, method) => {
    await aiApi(path, body, method);
    await showTechnical();
    statusLine.textContent = "De instelling is opgeslagen.";
  };
  const method = techBox("Onderzoeksmethode");
  const selector = techSelect(
    method,
    "Methode voor nieuwe archiefvragen",
    [
      ["AGENT", "AI bepaalt de zoekstappen"],
      ["PIPELINE", "Vaste zoekstappen"],
      ...(d.routerPolicy ? [["OPENROUTER", "OpenRouter"]] : []),
    ],
    d.method,
  );
  method.append(
    action("Methode opslaan", () =>
      apply("method", { method: selector.value }, "PUT"),
    ),
  );
  if (d.routerPolicy && !d.routerReady) {
    selector.querySelector('[value="OPENROUTER"]').disabled = true;
    method.append(el("p", "OpenRouter is niet beschikbaar. Controleer de sleutel en de AI-instellingen op de server."));
  }
  if (d.method === "OPENROUTER") {
    const policy = d.routerPolicy;
    const profiles = techBox("OpenRouter voor archiefvragen");
    profiles.append(el("p", "Het korte antwoord verschijnt automatisch. Daarna volgen het artikel en de broncontrole."));
    profiles.append(el("p", "Verbruikslimieten van de website in USD • $" + policy.weeklyUsd + " per week en $" + policy.monthlyUsd + " per maand."));
    const tasks = {quick:"Kort antwoord", plan:"Zoekplan", researcher:"Archiefonderzoek", writer:"Artikel", audit:"Broncontrole", verify:"Correcties"};
    const sets = Object.values(policy.models);
    profiles.append(techTable(
      ["Taak", ...sets.map(set => set.label)],
      Object.entries(tasks).map(([key, title]) => [title, ...sets.map(set => set[key])]),
    ));
    box.replaceChildren(method, profiles);
    return;
  }
  const roles = techSelect(
    models,
    "Taak",
    d.roles.map((r) => [r.role, r.label + " · " + r.current.model]),
    role,
  );
  roles.onchange = () => (location.hash = "/ai-instellingen/" + roles.value);
  const same = (e) =>
    e.vendorId === d.current.vendorId &&
    e.model === d.current.model &&
    e.mode === d.current.mode;
  const choice = techSelect(
    models,
    "Model",
    options.map((o, i) => [
      i,
      o.execution.label + (o.available ? "" : " · offline"),
    ]),
    options.findIndex((o) => same(o.execution)),
  );
  models.append(
    el(
      "p",
      d.catalogError ||
        "Huidig model: " +
          d.current.label +
          (d.fromSetting ? " (ingesteld door beheerder)." : " (standaard)."),
    ),
  );
  if (options.length)
    models.append(
      action("Model opslaan", async () => {
        const selected = options[choice.value];
        if (!selected) throw Error("Kies eerst een model.");
        const { vendorId, model, mode } = selected.execution;
        await apply("model?role=" + role, { vendorId, model, mode }, "PUT");
      }),
    );
  if (d.fromSetting)
    models.append(
      action(
        "Standaardmodel herstellen",
        () => apply("model?role=" + role, undefined, "DELETE"),
        "secondary",
      ),
    );
  const writing = techBox("Antwoorden schrijven");
  const budget = techField(
    writing,
    "Tekstbudget in tekens",
    d.writeBudgetChars,
    "number",
  );
  budget.min = 50000;
  budget.max = 2000000;
  writing.append(
    action("Tekstbudget opslaan", () => {
      if (!budget.reportValidity()) return;
      return apply("write-budget", { chars: Number(budget.value) }, "PUT");
    }),
  );
  if (d.writeBudgetFromSetting)
    writing.append(
      action(
        "Standaardbudget herstellen",
        () => apply("write-budget", undefined, "DELETE"),
        "secondary",
      ),
    );
  for (const [path, label, enabled] of [
    ["short-first", "Eerst een kort antwoord geven", d.shortFirst],
    [
      "model-searches",
      "Bij een kort antwoord het model zelf laten zoeken",
      d.modelSearches,
    ],
  ]) {
    const field = techCheck(writing, label, enabled);
    writing.append(
      action(
        "Opslaan: " + label.toLowerCase(),
        () => apply(path, { enabled: field.checked }, "PUT"),
        "secondary",
      ),
    );
  }
  box.replaceChildren(models, method, writing);
}
async function techCompare(box) {
  const [turns, test] = await Promise.all([
    aiApi("turns?limit=200"),
    aiApi("benchmark"),
  ]);
  const bench = techBox("Vaste testvragen");
  const list = techTable(
    ["Vraag", "Diepte", ""],
    test.questions.map((q) => [
      q.question,
      q.depth,
      action(
        "Verwijderen",
        async button => {
          if (await askInline(button, "Deze testvraag verwijderen?", "", "Verwijderen", "Behouden")) {
            await aiApi("benchmark/" + q.id, undefined, "DELETE");
            await showTechnical();
          }
        },
        "plain",
      ),
    ]),
  );
  bench.append(list);
  const question = techField(bench, "Nieuwe testvraag"),
    depth = techSelect(bench, "Zoekdiepte", [
      ["FAST", "Snel"],
      ["EXTENDED", "Doorzoeken"],
      ["THOROUGH", "Uitgebreid"],
    ]);
  bench.append(
    action("Vraag toevoegen", async () => {
      await aiApi("benchmark", {
        question: question.value.trim(),
        depth: depth.value,
      });
      await showTechnical();
    }),
  );
  if (test.running)
    bench.append(
      el("p", "De testset wordt uitgevoerd."),
      action("Stand ophalen", showTechnical, "secondary"),
    );
  else if (test.questions.length)
    bench.append(
      action(
        "Testvragen uitvoeren",
        async button => {
          if (await askInline(button, "De testset uitvoeren met de AI-dienst?", "", "Test starten")) {
            await aiApi("benchmark/run", {});
            await showTechnical();
          }
        },
        "secondary",
      ),
    );
  const history = techBox("Onderzoeken vergelijken"),
    only = techCheck(history, "Alleen vaste testvragen"),
    results = el("div");
  function paint() {
    results.replaceChildren(
      techTable(
        ["Vraag", "Status", "Duur", "Bronnen", "Kosten (USD)", "Details"],
        turns
          .filter((r) => !only.checked || r.benchmarkQuestionId)
          .map((r) => [
            r.question,
            techStatus(r.status),
            r.durationSeconds + " sec",
            r.sourceCount,
            r.costUsd ?? "—",
            techDetails("Onderzoek", r),
          ]),
      ),
    );
  }
  only.onchange = paint;
  paint();
  history.append(results);
  box.replaceChildren(history, bench);
}
async function techRequests(box) {
  const rows = await adminApi("requests?limit=500"),
    filter = techBox("Zoekverzoeken"),
    term = techField(filter, "Zoek op vraag of onderwerp");
  const results = el("div");
  function paint() {
    results.replaceChildren(
      techTable(
        ["Tijdstip", "Soort", "Vraag of zoektekst", "Status", "Details"],
        rows
          .filter((r) =>
            r.question.toLowerCase().includes(term.value.toLowerCase()),
          )
          .map((r) => [
            nlDate(r.createdAt),
            r.kind === "AI_QUESTION"
              ? r.expansion
                ? "Uitwerking"
                : "AI-vraag"
              : "Collectie",
            r.question,
            techStatus(r.status),
            techDetails("Details", r),
          ]),
      ),
    );
  }
  term.oninput = paint;
  paint();
  filter.append(results);
  box.replaceChildren(filter);
}
async function techWorkflow(box, ids) {
  const get = (path) => adminApi("workflow-log/" + path);
  if (ids[0]) {
    const d = await get("sessions/" + encodeURIComponent(ids[0]));
    box.replaceChildren(
      techLink("← Workflow-logboek", "workflow-logboek"),
      el("h2", "Verloop van de sessie"),
      techTable(
        ["Tijdstip", "Fase", "Status", "Melding"],
        d.events.map((e) => [
          nlDate(e.createdAt),
          e.phaseLabel || e.phase,
          techStatus(e.status),
          e.message,
        ]),
      ),
      techDetails("Sessiegegevens", d.summary),
      techDetails("Momentopname", d.snapshot),
    );
    return;
  }
  const panel = techBox("Gebeurtenissen in de workflow-app");
  const kind = techSelect(panel, "Onderdeel", [
    ["app-logs/overview", "Computers en versies"],
    ["app-logs", "Applicatielog"],
    ["logins", "Inlogpogingen"],
    ["NEW_FILES", "Nieuwe bestanden"],
    ["EDIT", "Recordwijzigingen"],
    ["settings-changes", "Instellingen"],
    ["version-changes", "Versiewijzigingen"],
    ["file-requests", "Bestanden opvragen"],
    ["commands", "Opdrachten op afstand"],
  ]);
  const sources = await get("sources"),
    source = techSelect(panel, "Bron", [
      ["", "Alle bronnen"],
      ...sources.map((s) => [s, s]),
    ]);
  const filters = el("div"),
    results = el("div");
  panel.append(filters, results);
  box.replaceChildren(panel);
  const level = techSelect(filters, "Niveau", [
    ["", "Alle niveaus"],
    ["INFO", "Info"],
    ["WARN", "Waarschuwing"],
    ["ERROR", "Fout"],
  ]);
  const computer = techField(filters, "Computer"),
    version = techField(filters, "Versie"),
    query = techField(filters, "Zoek in de meldingen");
  let sequence = 0;
  async function load(before = "") {
    const turn = ++sequence,
      path = kind.value,
      logs = path === "app-logs",
      sessions = ["NEW_FILES", "EDIT"].includes(path);
    filters.hidden = !logs;
    if (path === "file-requests") {
      await techFiles(results, source.value, () => turn === sequence);
      return;
    }
    if (path === "commands") {
      await techCommands(results, source.value, () => turn === sequence);
      return;
    }
    const params = new URLSearchParams({ limit: "100" });
    if (source.value) params.set("source", source.value);
    if (sessions) params.set("kind", path);
    if (logs)
      for (const [key, value] of [
        ["before", before],
        ["q", query.value],
        ["level", level.value],
        ["computer", computer.value],
        ["version", version.value],
      ])
        if (value) params.set(key, value);
    const d = await get((sessions ? "sessions" : path) + "?" + params);
    if (turn !== sequence) return;
    const rows = (logs ? d.items : d).filter(
      (r) => !source.value || r.source === source.value,
    );
    const table = techTable(
      ["Wanneer", "Bron / computer", "Gebeurtenis", "Details"],
      rows.map((r) => {
        let detail = techDetails("Details", r);
        if (sessions)
          detail = techLink("Sessie openen", "workflow-logboek/" + r.id);
        if (path === "settings-changes")
          detail = action(
            "Wijzigingen bekijken",
            async () => {
              const info = await get(path + "/" + r.id);
              detail.replaceWith(
                techDetails("Instellingen en wijzigingen", info),
              );
            },
            "plain",
          );
        const message =
          r.message ||
          r.reason ||
          r.phaseLabel ||
          (path === "logins"
            ? r.success
              ? "Ingelogd"
              : "Inloggen mislukt"
            : r.appVersion) ||
          "—";
        return [
          nlDate(r.time || r.createdAt || r.lastSeen),
          [r.source, r.computer].filter(Boolean).join(" · "),
          message,
          detail,
        ];
      }),
    );
    if (!before) results.replaceChildren();
    results.querySelector(".more-logs")?.remove();
    results.append(table);
    if (logs && d.next) {
      const more = action(
        "Oudere meldingen",
        () => load(d.next),
        "secondary more-logs",
      );
      results.append(more);
    }
  }
  const reload = () =>
    load().catch((e) => {
      statusLine.textContent = e.message;
    });
  kind.onchange = source.onchange = reload;
  filters.append(action("Filters toepassen", reload, "secondary"));
  await load();
}
const techFileStatus = (f) =>
  ({
    OK: f.available ? "Aangekomen" : "Aangekomen, niet meer bewaard",
    WAITING: "Onderweg",
    MISSING: "Bestaat niet",
    REFUSED: "Geweigerd door de app",
    TOO_LARGE: "Te groot",
  })[f.status] || "Mislukt";
const techSize = (bytes) =>
  bytes == null
    ? "—"
    : bytes < 1000
      ? bytes + " B"
      : bytes < 1e6
        ? (bytes / 1000).toFixed(1) + " kB"
        : (bytes / 1e6).toFixed(1) + " MB";
// Voor onderzoek op afstand: een maplijst of bestanden opvragen bij een computer met de workflow-app, en wat aankwam downloaden.
// De app haalt een verzoek binnen ongeveer een minuut op. De bestanden staan tijdelijk op de server: na een herstart zijn ze weg.
async function techFiles(box, source, current) {
  const files = (path = "", body, method) =>
    adminApi("workflow-log/file-requests" + path, body, method);
  const reload = () => techFiles(box, source, current);
  const ask = async (kind, paths, recursive = false) => {
    const made = await files("", { source, kind, paths, recursive });
    techFilesOpen = made.id;
    await reload();
  };
  const requests = await files(
    "?" + new URLSearchParams(source ? { source } : {}),
  );
  const opened = requests.find((r) => r.id === techFilesOpen);
  const detail = opened ? await files("/" + opened.id) : null;
  if (!current() || !box.isConnected) return;
  const form = el("div");
  form.append(
    el(
      "p",
      "De app kijkt ongeveer elke minuut of er een verzoek klaarstaat en stuurt alleen uit zijn eigen mappen (werkmap, back-up, scans en logboek), nooit instellingen met wachtwoorden. Wat aankomt staat tijdelijk op deze server: na een herstart is het weg en vraagt u het opnieuw op.",
      "hint",
    ),
  );
  if (!source) {
    form.append(
      el("p", "Kies hierboven eerst de bron (de computer) waar u iets wilt opvragen."),
    );
  } else {
    const folder = techField(form, "Map op " + source + " (leeg = de mappen waar de app bij mag)"),
      recursive = techCheck(form, " Met submappen"),
      paths = el("textarea");
    paths.rows = 3;
    const wrap = el("label", "Bestanden (één volledig pad per regel)");
    wrap.append(paths);
    form.append(
      action("Maplijst opvragen", () =>
        ask("LIST", folder.value.trim() ? [folder.value.trim()] : [], recursive.checked),
      ),
      wrap,
      action(
        "Bestanden opvragen",
        async () => {
          const list = paths.value.split("\n").map((l) => l.trim()).filter(Boolean);
          if (list.length) await ask("FILES", list);
        },
        "secondary",
      ),
    );
  }
  const download = async (request, file) => {
    const response = await fetch(
      "/api/admin/workflow-log/file-requests/" + request.id + "/files/" + file.id,
      { headers: { Authorization: "Bearer " + sessionStorage.getItem(sessionKey) } },
    );
    if (response.status === 410)
      throw Error("Het bestand staat niet meer op de server (die is herstart). Vraag het opnieuw op.");
    if (!response.ok) throw Error("Downloaden is niet gelukt.");
    const link = el("a");
    link.href = URL.createObjectURL(await response.blob());
    link.download = file.path.split(/[\\/]/).pop();
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  const body = (request) => {
    const part = el("div");
    if (request.message) part.append(el("p", request.message));
    if (request.kind === "LIST") {
      if (request.status === "OPEN") return el("p", "Nog niet binnen.", "hint");
      if (request.truncated)
        part.append(el("p", "De lijst is afgekapt; vraag een map dieper op voor de rest.", "hint"));
      const chosen = new Set();
      const button = action("Aangevinkte bestanden opvragen", () =>
        ask("FILES", [...chosen].sort()),
      );
      button.hidden = true;
      part.append(
        techTable(
          ["", "Pad", "Grootte", "Gewijzigd"],
          (request.entries || []).map((e) => {
            if (e.directory)
              return [
                action("Openen", () => ask("LIST", [e.path]), "plain"),
                e.path,
                "map",
                nlDate(e.modified),
              ];
            const box = el("input");
            box.type = "checkbox";
            box.setAttribute("aria-label", e.path);
            box.onchange = () => {
              box.checked ? chosen.add(e.path) : chosen.delete(e.path);
              button.hidden = !chosen.size;
              button.textContent = chosen.size + " aangevinkte bestanden opvragen";
            };
            return [box, e.path, techSize(e.size), nlDate(e.modified)];
          }),
          "De map is leeg.",
        ),
        button,
      );
      return part;
    }
    part.append(
      techTable(
        ["Pad", "Grootte", "Stand", ""],
        request.files.map((f) => [
          f.path,
          techSize(f.size),
          techFileStatus(f) + (f.message && f.status !== "OK" ? ": " + f.message : ""),
          f.status === "OK" && f.available
            ? action("Download", () => download(request, f), "plain")
            : "",
        ]),
      ),
    );
    return part;
  };
  const list = techTable(
    ["Wanneer", "Bron", "Verzoek", "Stand", ""],
    requests.map((r) => {
      const title =
        r.kind === "LIST"
          ? "Maplijst: " + (r.paths[0] || "de mappen waar de app bij mag") + (r.recursive ? " (met submappen)" : "")
          : "Bestanden: " + (r.paths.length === 1 ? r.paths[0] : r.paths.length + " stuks");
      const stand =
        r.status === "OPEN"
          ? r.pickedAt
            ? "De app is bezig"
            : "Wacht op de app"
          : r.status === "DONE"
            ? r.kind === "LIST"
              ? "Klaar, " + r.entryCount + " regels"
              : "Klaar, " + r.files.filter((f) => f.status === "OK").length + " van " + r.files.length + " aangekomen"
            : "Mislukt";
      const cell = el("div");
      cell.append(
        action(
          title,
          async () => {
            techFilesOpen = techFilesOpen === r.id ? null : r.id;
            await reload();
          },
          "plain",
        ),
      );
      if (detail && detail.id === r.id) cell.append(body(detail));
      return [
        nlDate(r.createdAt),
        r.source,
        cell,
        stand,
        action(
          "Verwijderen",
          async () => {
            await files("/" + r.id, undefined, "DELETE");
            await reload();
          },
          "plain",
        ),
      ];
    }),
    "Er zijn nog geen verzoeken.",
  );
  box.replaceChildren(form, list);
  // Zolang er een verzoek openstaat, kijken we mee tot de app het heeft afgehandeld.
  // Niet terwijl iemand een pad typt of bestanden aanvinkt: dan zou dat verloren gaan.
  const watch = () =>
    setTimeout(() => {
      if (!box.isConnected || !current() || !box.contains(list)) return;
      if (form.contains(document.activeElement) || box.querySelector("input[type=checkbox]:checked")) watch();
      else reload().catch(() => {});
    }, 10000);
  if (requests.some((r) => r.status === "OPEN")) watch();
}
let techFilesOpen = null;
// Opdrachten op afstand: de workflow-app nu laten bijwerken, of een doorloop laten afmaken die bij de upload of de back-up is blijven staan.
// De app kent alleen deze vaste opdrachten, haalt ze binnen ongeveer een minuut op en meldt de afloop. Een opdracht die een uur blijft liggen vervalt.
async function techCommands(box, source, current) {
  const commands = (path = "", body, method) =>
    adminApi("workflow-log/commands" + path, body, method);
  const reload = () => techCommands(box, source, current);
  const give = async (command, args, question) => {
    if (!confirm(question)) return;
    await commands("", { source, command, arguments: args });
    await reload();
  };
  const given = await commands("?" + new URLSearchParams(source ? { source } : {}));
  if (!current() || !box.isConnected) return;
  const form = el("div");
  form.append(
    el(
      "p",
      "De app kijkt ongeveer elke minuut of er een opdracht klaarstaat. Hij voert alleen deze twee opdrachten uit en doet daarbij hetzelfde als de knoppen in de app: bijwerken wacht zolang er een programma loopt, de upload overschrijft nooit en er wordt pas opgeruimd na de back-up. De beheerder van de app kan dit in de instellingen uitzetten.",
      "hint",
    ),
  );
  if (!source) {
    form.append(el("p", "Kies hierboven eerst de bron (de computer) waar de opdracht voor is."));
  } else {
    form.append(
      action("Nu bijwerken", () =>
        give("UPDATE", {}, "De workflow-app op " + source + " nu laten bijwerken naar de nieuwste versie? De app is daarna ongeveer een halve minuut weg."),
      ),
    );
    const user = techField(form, "Gebruiker van de doorloop (zoals bij Nieuwe bestanden)"),
      collection = techField(form, "Collectie", "archief"),
      skip = techCheck(form, " Een upload die weigert overslaan (de tekst en pdf staan al op de website)");
    form.append(
      action(
        "Doorloop afmaken",
        async () => {
          if (!user.value.trim()) throw Error("Vul de gebruiker van de doorloop in.");
          const args = { user: user.value.trim(), collection: collection.value.trim() || "archief" };
          if (skip.checked) args.skipFailedUpload = "true";
          await give(
            "FINISH_FLOW",
            args,
            "De doorloop van " + args.user + " in " + args.collection + " op " + source + " afmaken? De app uploadt de tekst en pdf, maakt de back-up en ruimt daarna op. Is de uitvoer van images.exe nog niet gecontroleerd, dan geldt deze opdracht als die controle.",
          );
        },
        "secondary",
      ),
    );
  }
  const names = { UPDATE: "Nu bijwerken", FINISH_FLOW: "Doorloop afmaken" };
  const list = techTable(
    ["Wanneer", "Bron", "Opdracht", "Door", "Stand", "Afloop", ""],
    given.map((c) => [
      nlDate(c.createdAt),
      c.source,
      (names[c.command] || c.command) +
        (c.arguments.user ? ": " + c.arguments.user + " in " + (c.arguments.collection || "archief") : "") +
        (c.arguments.skipFailedUpload === "true" ? " (upload overslaan)" : ""),
      c.createdBy,
      c.status === "OPEN"
        ? c.pickedAt
          ? "De app is bezig"
          : "Wacht op de app"
        : c.status === "DONE"
          ? "Gelukt"
          : c.status === "FAILED"
            ? "Niet gelukt"
            : "Vervallen",
      c.message || "",
      c.status === "OPEN"
        ? action(
            "Intrekken",
            async () => {
              await commands("/" + c.id, undefined, "DELETE");
              await reload();
            },
            "plain",
          )
        : "",
    ]),
    "Er zijn nog geen opdrachten gegeven.",
  );
  box.replaceChildren(form, list);
  // Zolang er een opdracht openstaat, kijken we mee tot de app de afloop meldt. Niet terwijl iemand iets invult.
  const watch = () =>
    setTimeout(() => {
      if (!box.isConnected || !current() || !box.contains(list)) return;
      if (form.contains(document.activeElement)) watch();
      else reload().catch(() => {});
    }, 10000);
  if (given.some((c) => c.status === "OPEN")) watch();
}
async function techCapacity(box, ids) {
  const capacity = (path = "", body) => aiApi("capacity" + path, body);
  const [campaignId, runId, section] = ids;
  const uuid = /^[a-f0-9-]{36}$/i;
  if (ids.length && (!uuid.test(campaignId) || (runId && !uuid.test(runId))))
    throw Error("Dit testadres is ongeldig.");
  if (campaignId) {
    const base = "/campaigns/" + campaignId,
      route = "ai-capaciteit/" + campaignId;
    if (runId && section !== "uitvoering") {
      const result = await capacity(base + "/runs/" + runId + "/result");
      box.replaceChildren(techLink("← Naar capaciteitstest", route));
      for (const turn of result.turns) {
        const card = techBox(turn.title || turn.question);
        card.append(el("p", turn.question + " · " + techStatus(turn.status)));
        for (const [label, html] of [
          ["Antwoord", turn.answerHtml],
          ["Bronnen", turn.sourcesHtml],
        ]) {
          if (!html) continue;
          // The backend returns sanitized answer HTML, also used on the public archive page.
          const body = el("div");
          body.innerHTML = html;
          for (const a of body.querySelectorAll("a[href]")) {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            enableSourcePreview(a, new URL("/archief/", config.publicOrigin));
          }
          card.append(el("h3", label), body);
        }
        if (turn.errorMessage) card.append(el("p", turn.errorMessage));
        box.append(card);
      }
      box.append(
        techLink("Uitvoeringsdetails", route + "/" + runId + "/uitvoering"),
      );
      return;
    }
    const d = await capacity(base),
      c = d.campaign;
    if (runId) {
      const run = d.runs.find((r) => r.id === runId);
      if (!run) throw Error("Deze uitvoering is niet gevonden.");
      const phases = d.phases.filter((p) => p.run_id === runId),
        jobs = new Set(phases.map((p) => p.job_id));
      box.replaceChildren(
        techLink("← Naar capaciteitstest", route),
        el("h2", run.question?.question || "Uitvoeringsdetails"),
        techTable(
          ["Stap", "Status", "Tijdstip", "Fout"],
          phases.map((p) => [
            p.phase_key,
            techStatus(p.status),
            nlDate(p.updated_at),
            p.error_message || "—",
          ]),
        ),
        techDetails("Uitvoering", run),
        techDetails("Runtime-jobs en pogingen", phases),
        techDetails(
          "Limieten",
          d.limits.filter((l) => jobs.has(l.job_id)),
        ),
        techDetails(
          "Onderzoeksrondes",
          d.turns.filter((t) => t.run_id === runId),
        ),
      );
      return;
    }
    const report = techBox(c.name),
      controls = el("div", undefined, "toolbar");
    report.append(
      el("p", techStatus(c.status) + " · " + nlDate(c.created_at)),
      el("p", c.reason || ""),
    );
    for (const [key, label, states] of [
      ["pause", "Pauzeren", ["RUNNING", "WAITING_LIMIT"]],
      ["resume", "Hervatten", ["PAUSED"]],
      ["stop", "Stoppen", ["RUNNING", "PAUSED", "WAITING_LIMIT", "PAUSING"]],
    ]) {
      if (states.includes(c.status))
        controls.append(
          action(
            label,
            async button => {
              if (
                key === "stop" &&
                !await askInline(button, "De test stoppen?", "Lopende opdrachten worden geannuleerd.", "Test stoppen")
              )
                return;
              await capacity(base + "/" + key, {});
              await showTechnical();
            },
            "secondary",
          ),
        );
    }
    function download(file, type, value) {
      const url = URL.createObjectURL(new Blob([value], { type })),
        a = el("a");
      a.href = url;
      a.download = file;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    const formatCsv = (value) => {
      let text = String(value ?? "");
      if (/^[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const csvRows = d.runs.map((r) => [
      r.ordinal,
      r.question.question,
      r.status,
      r.started_at,
      r.turn_completed_at,
      r.turn_error,
    ]);
    const lines = [
      ["Nummer", "Vraag", "Status", "Begin", "Einde", "Fout"],
      ...csvRows,
    ];
    controls.append(
      action(
        "JSON downloaden",
        () =>
          download(
            "capaciteitstest.json",
            "application/json",
            JSON.stringify(d, null, 2),
          ),
        "secondary",
      ),
      action(
        "CSV downloaden",
        () =>
          download(
            "capaciteitstest.csv",
            "text/csv",
            lines.map((r) => r.map(formatCsv).join(",")).join("\r\n"),
          ),
        "secondary",
      ),
      action("Stand ophalen", showTechnical, "secondary"),
    );
    report.append(
      controls,
      techTable(["Status", "Aantal"], Object.entries(d.counts)),
      techDetails("Metingen en instellingen", {
        metingen: d.report,
        instellingen: c.config,
        vragenlijst: d.dataset,
      }),
      techDetails("Gebeurtenissen en limieten", {
        events: d.events,
        limits: d.limits,
      }),
    );
    box.replaceChildren(
      techLink("← Alle capaciteitstests", "ai-capaciteit"),
      report,
      techTable(
        ["Nr.", "Vraag", "Status", "Resultaat", "Uitvoering"],
        d.runs.map((r) => [
          r.ordinal,
          r.question.question,
          techStatus(r.status),
          techLink("Antwoord", route + "/" + r.id),
          techLink("Details", route + "/" + r.id + "/uitvoering"),
        ]),
      ),
    );
    return;
  }
  const d = await capacity(),
    existing = techBox("Capaciteitstests"),
    datasets = techBox("Vragenlijsten");
  existing.append(
    techTable(
      ["Test", "Status", "Gestart", "Geslaagd", "Mislukt"],
      d.campaigns.map((c) => [
        techLink(c.name, "ai-capaciteit/" + c.id),
        techStatus(c.status),
        c.started,
        c.succeeded,
        c.failed,
      ]),
      "Er zijn nog geen capaciteitstests.",
    ),
  );
  datasets.append(
    techTable(
      ["Vragenlijst", "Aantal vragen"],
      d.datasets.map((s) => [s.name, s.count]),
      "Er zijn nog geen vragenlijsten.",
    ),
  );
  const imp = el("details");
  imp.append(el("summary", "Vragenlijst toevoegen"));
  const label = techField(imp, "Naam van de vragenlijst"),
    questions = techField(
      imp,
      "Eén vraag per regel, of een JSON-lijst",
      "",
      "textarea",
    );
  imp.append(
    action("Vragenlijst opslaan", async () => {
      const text = questions.value.trim();
      let items;
      try {
        items = text.startsWith("[")
          ? JSON.parse(text)
          : text
              .split("\n")
              .map((q) => q.trim())
              .filter(Boolean);
      } catch {
        throw Error("De JSON-lijst is ongeldig.");
      }
      await capacity("/datasets", { name: label.value, questions: items });
      await showTechnical();
    }),
    action(
      "Vaste HKH-lijst met 1.000 vragen toevoegen",
      async () => {
        await capacity("/datasets/bundled", {});
        await showTechnical();
      },
      "secondary",
    ),
  );
  datasets.append(imp);
  box.replaceChildren(existing, datasets);
  if (d.catalogueError) box.append(el("p", d.catalogueError));
  if (!d.datasets.length || !d.options.length) return;
  const panel = techBox("Nieuwe capaciteitstest");
  const name = techField(panel, "Naam van de test"),
    dataset = techSelect(
      panel,
      "Vragenlijst",
      d.datasets.map((s) => [s.id, s.name]),
    );
  const model = techSelect(
    panel,
    "AI-model",
    d.options.map((o, i) => [i, o.execution.label || o.execution.model]),
  );
  const parallel = techField(panel, "Gelijktijdige vragen", 1, "number"),
    max = techField(panel, "Maximaal aantal vragen", 1000, "number"),
    hours = techField(panel, "Maximale looptijd in uren", 168, "number");
  const cost = techField(
    panel,
    "Maximale kosten in USD (optioneel)",
    "",
    "number",
  );
  cost.step = "any";
  const repeat = techCheck(panel, "Vragen herhalen"),
    expand = techCheck(panel, "Antwoord uitwerken indien beschikbaar");
  const follow = techField(panel, "Vervolgvraag (optioneel)"),
    alias = techField(panel, "Accountnaam", "default"),
    version = techField(panel, "Versie van de collectie", "onbekend");
  panel.append(
    action("Capaciteitstest starten", async button => {
      if (!name.value.trim()) throw Error("Geef de test een naam.");
      if (
        !await askInline(button, "Capaciteitstest starten?", "De test gebruikt maximaal " + max.value + " vragen.", "Test starten")
      )
        return;
      const {
        vendorId,
        model: modelName,
        mode,
      } = d.options[model.value].execution;
      const newTest = await capacity("/campaigns", {
        name: name.value,
        datasetId: dataset.value,
        execution: { vendorId, model: modelName, mode },
        parallelism: Number(parallel.value),
        maxScenarios: Number(max.value),
        hours: Number(hours.value),
        repeatQuestions: repeat.checked,
        expandIfAvailable: expand.checked,
        followUpQuestion: follow.value.trim() || null,
        accountAlias: alias.value,
        datasetVersion: version.value,
        maxCostUsd: cost.value ? Number(cost.value) : null,
      });
      location.hash = "/ai-capaciteit/" + newTest.id;
    }),
  );
  box.append(panel);
}
