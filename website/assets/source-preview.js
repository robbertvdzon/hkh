// Keep a real record link for opening in another tab or copying its address.
function enableSourcePreview(link, archivePage) {
  const url = new URL(link.href);
  const match = /^#\/(?:zoeken\/)?objecten\/(archief|beeldbank|artikelen|library|bidprent|objecten|transcripties)\/([^/?#]+)(?:\?.*)?$/.exec(url.hash);
  if (!match) return;
  let ident;
  try { ident = decodeURIComponent(match[2]); } catch { return; }
  if (!ident || ident === "." || ident === ".." || /[/\\%?#]/.test(ident)) return;
  const collection = match[1];
  link.href = new URL(archivePage, location.href).href.split("#")[0] +
    "#/objecten/" + collection + "/" + encodeURIComponent(ident);
  link.removeAttribute("target");
  link.setAttribute("aria-haspopup", "dialog");
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openSourcePreview(link, collection, ident);
  });
}

function openSourcePreview(link, collection, ident) {
  const dialog = document.createElement("dialog");
  dialog.className = "source-preview";
  dialog.setAttribute("aria-label", "Bron bekijken");
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const top = make("div");
  top.className = "source-bar";
  const close = make("button", "Sluiten");
  close.className = "secondary";
  close.autofocus = true;
  close.onclick = () => dialog.close();
  top.append(make("strong", "Bron bekijken"), close);
  const body = make("div");
  body.className = "source-body";
  const footer = make("div");
  footer.className = "source-footer";
  function newTab(label, url) {
    const a = make("a", label);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  footer.append(newTab("Open de archiefpagina in een nieuw tabblad", link.href));
  dialog.append(top, body, footer);
  const abort = new AbortController();
  dialog.addEventListener("close", () => {
    abort.abort();
    dialog.remove();
    if (link.isConnected) link.focus({preventScroll:true});
  }, {once:true});
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
      dialog.close();
  };
  document.body.append(dialog);
  dialog.showModal();

  const api = path => typeof apiUrl === "function" ? apiUrl(path) : new URL(path, location.origin).href;
  function media(value) {
    if (!value) return null;
    const u = new URL(value, api("/"));
    if (!["https:", "http:"].includes(u.protocol)) return null;
    if (u.origin === "https://hkh.vdzonsoftware.nl" && /^\/api\/collection-(media|thumbnail)\//.test(u.pathname))
      return api(u.pathname + u.search);
    return u.href;
  }
  async function load() {
    const status = make("p", "Bron wordt geladen…");
    status.setAttribute("role", "status");
    body.replaceChildren(status);
    try {
      const response = await fetch(api("/api/collections/" + collection + "/" + encodeURIComponent(ident)), {signal:abort.signal});
      if (!response.ok) throw Error();
      const p = await response.json();
      if (!dialog.open) return;
      const types = {archief:"Document", beeldbank:"Foto", artikelen:"Artikel", library:"Bibliotheek", bidprent:"Bidprentje", objecten:"Object", transcripties:"Transcriptie"};
      const label = [types[collection], "nr. " + ident, p.year].filter(Boolean).join(" · ");
      const title = p.title?.trim() || label;
      body.replaceChildren(make("small", label), make("h2", title));
      const image = media(p.imageUrl), thumb = media(p.thumbnailUrl), pdf = media(p.pdfUrl);
      if (image || thumb) {
        const preview = make("img");
        preview.className = "source-image";
        preview.alt = "Voorbeeld van " + title;
        const photo = newTab("", image || pdf || thumb);
        photo.setAttribute("aria-label", image ? "Open de volledige afbeelding in een nieuw tabblad" : "Open het documentvoorbeeld in een nieuw tabblad");
        preview.onerror = () => {
          if (thumb && preview.src !== thumb) { preview.src = thumb; return; }
          photo.replaceWith(make("p", "Het afbeeldingsvoorbeeld kon niet worden geladen."));
        };
        preview.src = image || thumb;
        photo.append(preview);
        body.append(photo);
      }
      if (p.description) body.append(make("p", p.description));
      if (pdf) body.append(newTab("Open het document (PDF)", pdf));
      if (p.documentText?.trim()) {
        const text = make("details");
        text.append(make("summary", "Documenttekst lezen"), make("p", p.documentText));
        body.append(text);
      }
      if (p.originalUrl) body.append(newTab("Bekijk het origineel in ZCBS ↗", p.originalUrl));
      const fields = make("dl");
      for (const [key, value] of Object.entries(p.fields || {})) {
        if (value && ![p.title, p.description, p.documentText].includes(value))
          fields.append(make("dt", key), make("dd", value));
      }
      if (fields.childElementCount) {
        const details = make("details");
        details.append(make("summary", "Meer over deze bron"), fields);
        body.append(details);
      }
    } catch {
      if (!dialog.open) return;
      status.textContent = "Deze bron kon niet worden geladen.";
      const retry = make("button", "Opnieuw proberen");
      retry.className = "secondary";
      retry.onclick = load;
      body.append(retry);
    }
  }
  load();
}
