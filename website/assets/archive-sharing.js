function shareControls(answerId) {
  const panel = element("details");
  panel.className = "article-sharing";
  const summary = element("summary", "Artikel delen");
  const controls = element("div");
  const status = element("p");
  status.setAttribute("role", "status");
  const path = "/api/ai-search/answers/" + encodeURIComponent(answerId) + "/share";
  panel.append(summary, controls, status);
  let loaded = false, busy = false;

  async function update(method) {
    if (busy) return;
    busy = true;
    controls.inert = true;
    try {
      const state = await request(path, {method, cache: "no-store"});
      controls.replaceChildren();
      status.textContent = method === "DELETE" ? "De deellink is ingetrokken." : "";
      if (state?.token) {
        const url = new URL(archiveBase, location.href);
        url.hash = "/gedeeld/" + state.token;
        const field = element("input");
        field.readOnly = true;
        field.value = url.href;
        field.setAttribute("aria-label", "Deellink naar het artikel");
        const copy = element("button", "Kopieer link");
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(url.href);
            status.textContent = "Link gekopieerd.";
          } catch {
            field.select();
            status.textContent = "Kopieer de geselecteerde link.";
          }
        };
        const reader = element("a", "Bekijk als ontvanger");
        reader.href = url.href;
        reader.target = "_blank";
        reader.rel = "noopener";
        const revoke = element("button", "Link intrekken");
        revoke.className = "secondary";
        revoke.onclick = () => update("DELETE");
        controls.append(element("p", "Iedereen met deze link kan het artikel en de bronnen lezen."), field, copy, reader, revoke);
      } else {
        const create = element("button", "Deellink maken");
        create.onclick = () => update("POST");
        controls.append(element("p", "Met een deellink kunnen anderen dit artikel zonder inloggen lezen."), create);
      }
      loaded = true;
    } catch {
      loaded = false;
      status.textContent = "Delen kon niet worden bijgewerkt. Sluit en open ‘Artikel delen’ om opnieuw te proberen.";
    } finally {
      controls.inert = false;
      busy = false;
    }
  }
  panel.ontoggle = () => { if (panel.open && !loaded) update("GET"); };
  return panel;
}

async function openSharedArticle(token, sequence) {
  showDetail("Gedeeld artikel ophalen…");
  try {
    const response = await fetch(apiUrl("/api/shared-answers/" + encodeURIComponent(token)), {
      credentials: "omit", cache: "no-store",
    });
    if (!response.ok) throw Error([400, 404, 410].includes(response.status)
      ? "Deze deellink is ongeldig of ingetrokken."
      : "Het gedeelde artikel is tijdelijk niet bereikbaar.");
    const answer = await response.json();
    if (sequence !== following) return;
    const article = element("article");
    results.replaceChildren(element("h1", answer.question), article);
    renderAnswer(article, answer, "Gedeeld artikel", true);
    const sources = createSourceList();
    sources.update(answer, "Bronnen bij het artikel", token);
    article.append(sources.panel);
  } catch (error) {
    if (sequence === following) results.textContent = error instanceof TypeError
      ? "Het gedeelde artikel is tijdelijk niet bereikbaar." : error.message;
  }
}
