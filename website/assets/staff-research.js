// Shared by the public archive and the editorial dashboard. Tokens stay on their own origin.
async function mountStaffResearch(panel, api, publicOrigin) {
  const base = "/api/redactie/onderzoek";
  const labels = {
    active: "In uitvoering",
    stopping: "Wordt gestopt",
    stopped: "Gestopt",
    paused: "Onderbroken",
    done: "Afgerond",
  };
  const number = (n) => n.toLocaleString("nl-NL");
  function node(tag, text) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function button(label, fn) {
    const b = node("button", label);
    b.type = "button";
    b.className = "secondary";
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  const notice = node("p");
  notice.setAttribute("role", "status");
  const inner = node("div");
  panel.replaceChildren(notice, inner);
  let generation = 0;
  async function home() {
    const turn = ++generation;
    const jobs = await api(base);
    if (turn !== generation || !panel.isConnected) return;
    notice.textContent = "";
    const intro = node(
      "p",
      "Stel een vraag aan de hele collectie. De AI leest van elk archiefstuk de beschikbare tekst. Als een vondst een nieuwe naam of plaats oplevert, kan de AI de collectie opnieuw doorlopen.",
    );
    const form = node("form");
    form.className = "sheet";
    const label = node("label", "Wat wilt u onderzoeken?");
    const question = node("textarea");
    question.required = true;
    question.minLength = 3;
    question.maxLength = 1000;
    question.rows = 3;
    label.append(question);
    const start = node("button", "Start onderzoek");
    form.append(
      label,
      node(
        "p",
        "Het volledige onderzoek kan uren tot dagen duren. Zodra er vondsten zijn, kunt u alvast een artikel laten schrijven. U kunt de pagina sluiten en later hier terugkomen.",
      ),
      start,
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      start.disabled = true;
      notice.textContent = "De collectie wordt klaargezet…";
      try {
        const job = await api(base, { question: question.value.trim() });
        await open(job.id);
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        start.disabled = false;
      }
    };
    inner.replaceChildren(intro);
    if (!jobs.some((job) => job.state === "active")) inner.append(form);
    inner.append(node("h2", "Mijn onderzoeken"));
    if (!jobs.length)
      inner.append(
        node("p", "Hier verschijnen uw lopende en afgeronde onderzoeken."),
      );
    for (const job of jobs) {
      const row = button(job.question, () => open(job.id));
      row.classList.add("staff-job");
      row.append(
        node(
          "small",
          labels[job.state] +
            " · " +
            new Date(job.created).toLocaleDateString("nl-NL"),
        ),
      );
      inner.append(row);
    }
  }
  async function open(id, offset = 0) {
    const turn = ++generation;
    const detail = node("section");
    const back = button("← Mijn onderzoeken", home);
    const heading = node("h2");
    const card = node("div");
    card.className = "research-card";
    const status = node("strong");
    status.setAttribute("role", "status");
    const progress = node("progress");
    progress.setAttribute(
      "aria-label",
      "Beoordeelde archiefstukken in deze ronde",
    );
    const hints = node("p");
    const controls = node("div");
    const hitsTitle = node("h3");
    const findings = node("div");
    const pages = node("div");
    pages.className = "toolbar";
    card.append(status, progress, hints, controls);
    const article = node("section");
    let lastArticle = "";
    detail.append(back, heading, card, article, hitsTitle, findings, pages);
    inner.replaceChildren(detail);
    notice.textContent = "Onderzoek ophalen…";
    let last = "",
      lastState = "";
    async function refresh() {
      if (turn !== generation || !detail.isConnected) return;
      let poll = true;
      try {
        const job = await api(base + "/" + id + "?offset=" + offset);
        if (turn !== generation || !detail.isConnected) return;
        notice.textContent = "";
        heading.textContent = job.question;
        const summary =
          labels[job.state] +
          " · Ronde " +
          job.round_no +
          " · " +
          number(job.reviewed) +
          " van " +
          number(job.total) +
          " archiefstukken beoordeeld";
        if (status.textContent !== summary) status.textContent = summary;
        progress.max = job.total || 1;
        progress.value = job.reviewed;
        hints.textContent = [
          job.message,
          job.state === "active" && job.remaining_seconds > 0
            ? "Geschatte resterende tijd voor deze ronde: ongeveer " + (job.remaining_seconds >= 7200 ? Math.ceil(job.remaining_seconds / 3600) + " uur." : Math.ceil(job.remaining_seconds / 60) + " minuten.")
            : "",
          job.round_leads.length
            ? "Aanwijzingen voor deze ronde: " + job.round_leads.join(", ")
            : "",
          job.state === "active"
            ? "Nieuwe vondsten verschijnen hieronder zodra een groep teksten is beoordeeld. U kunt deze pagina sluiten."
            : "",
        ]
          .filter(Boolean)
          .join(" ");
        if (lastState !== job.state) {
          controls.replaceChildren();
          const action =
            job.state === "active"
              ? "stop"
              : ["paused", "stopped"].includes(job.state)
                ? "resume"
                : "";
          if (action)
            controls.append(
              button(
                action === "stop" ? "Onderzoek stoppen" : "Onderzoek hervatten",
                async () => {
                  await api(base + "/" + id + "/" + action, {});
                  await open(id, offset);
                },
              ),
            );
          lastState = job.state;
        }
        hitsTitle.textContent = "Vondsten (" + number(job.hits) + ")";
        const version = JSON.stringify([job.hits, job.findings]);
        if (version !== last) {
          findings.replaceChildren();
          pages.replaceChildren();
          if (!job.hits)
            findings.append(
              node("p", "Er zijn nog geen relevante stukken gevonden."),
            );
          for (const hit of job.findings) {
            const item = node("article");
            const title = node(
              "a",
              hit.title || hit.collection + " " + hit.ident,
            );
            title.href = new URL(
              "/archief/#/objecten/" +
                encodeURIComponent(hit.collection) +
                "/" +
                encodeURIComponent(hit.ident),
              publicOrigin,
            );
            enableSourcePreview(title, new URL("/archief/", publicOrigin));
            item.append(
              title,
              node(
                "small",
                hit.collection + " · " + hit.ident + " · ronde " + hit.round_no,
              ),
              node("blockquote", hit.quote),
              node("p", hit.reason),
            );
            findings.append(item);
          }
          if (offset > 0)
            pages.append(
              button("Vorige vondsten", () => open(id, offset - 30)),
            );
          if (offset + job.findings.length < job.hits)
            pages.append(
              button("Volgende vondsten", () => open(id, offset + 30)),
            );
          last = version;
        }
        const writing = ["queued","writing"].includes(job.report_state);
        const articleVersion = JSON.stringify([job.state,job.report_state,job.report,Boolean(job.hits)]);
        if (lastArticle !== articleVersion) {
          lastArticle = articleVersion;
          article.replaceChildren();
          if (job.report) {
            const report = job.report;
            article.append(node("h3",report.preliminary ? "Voorlopig artikel" : "Artikel"),node("h2",report.titel));
            const sources = new Map(report.sources.map((s,i) => [s.nr,{...s,label:i+1}]));
            for (const paragraph of report.alineas) {
              const p = node("p",paragraph.tekst);
              for (const n of new Set(paragraph.bronnen)) {
                const source = sources.get(n);
                if (!source) continue;
                const a = node("a"," [" + source.label + "]");
                a.href = new URL("/archief/#/objecten/"+encodeURIComponent(source.collection)+"/"+encodeURIComponent(source.ident),publicOrigin);
                a.title = source.title;
                enableSourcePreview(a, new URL("/archief/", publicOrigin));
                p.append(a);
              }
              article.append(p);
            }
            article.append(node("small",sources.size + (sources.size === 1 ? " bron gebruikt" : " bronnen gebruikt")));
          }
          if (writing) article.append(node("p","De AI schrijft het artikel met de gevonden bronnen…"));
          if (job.report_state === "failed") article.append(node("p","Het schrijven is onderbroken. Uw vondsten zijn bewaard."));
          if (!writing && job.hits && (!job.report || job.report.preliminary)) article.append(button(job.report ? "Artikel bijwerken met de huidige vondsten" : "Schrijf een artikel met de huidige vondsten", async () => {
            await api(base+"/"+id+"/article",{});
            await open(id,offset);
          }));
        }
        poll = writing || ["active", "stopping"].includes(job.state);
      } catch (error) {
        if (turn === generation && detail.isConnected)
          notice.textContent =
            error.message + " We proberen de voortgang opnieuw op te halen.";
      }
      if (poll && turn === generation && detail.isConnected)
        setTimeout(refresh, 4500);
    }
    await refresh();
  }
  try {
    await home();
  } catch (error) {
    notice.textContent = error.message;
  }
}
