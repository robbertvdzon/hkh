const names = {
  agenda: "Agenda",
  nieuws: "Nieuws en nieuwsbrieven",
  ontdek: "Ontdek Heemskerk",
  geheugen: "Geheugen van Heemskerk",
  educatie: "Educatie",
  vereniging: "Vereniging",
  homepage: "Homepage en praktische informatie",
  inschrijvingen: "Inschrijvingen",
  contact: "Contactberichten",
  "lid-worden": "Lidmaatschappen",
  onderzoek: "Medewerker · toegang tot verdiepend archiefonderzoek",
  toegang: "Rollen en toegang",
  techniek: "Technisch beheer",
};
const roleNames = {
  agenda: "Agendabeheer", nieuws: "Nieuwsbeheer", ontdek: "Ontdek Heemskerk",
  geheugen: "Geheugen van Heemskerk", educatie: "Educatiebeheer", vereniging: "Verenigingsbeheer",
  homepage: "Homepagebeheer", inschrijvingen: "Alleen inschrijvingen", contact: "Contactberichten",
  "lid-worden": "Ledenadministratie", onderzoek: "Archiefmedewerker",
};
function roleSwitcher(account) {
  const wrapper = document.querySelector("#role-control");
  wrapper.hidden = !account.canSwitchRole;
  if (wrapper.hidden) return;
  const select = wrapper.querySelector("select");
  select.replaceChildren();
  for (const [value, label] of Object.entries({admin:"Administrator", ...roleNames, geen:"Geen rol"}))
    select.add(new Option(label, value));
  select.value = account.activeRole;
  select.onchange = async () => {
    if (editorChanged && !await askInline(select, "Van rol wisselen?", "Uw laatste wijzigingen zijn nog niet opgeslagen.", "Weggooien en wisselen", "Verder bewerken")) {
      select.value = account.activeRole;
      return;
    }
    select.disabled = true;
    try {
      await api("/api/auth/beheerrol", {role:select.value});
      editorChanged = false;
      location.replace("/admin/");
    } catch (error) {
      select.value = account.activeRole;
      select.disabled = false;
      statusLine.textContent = error.message;
    }
  };
}
const screen = document.querySelector("#screen"),
  statusLine = document.querySelector("#status"),
  trail = document.querySelector("#trail");
let editorChanged = false;
window.addEventListener("beforeunload", e => { if (editorChanged) { e.preventDefault(); e.returnValue = ""; } });
let config, permissions;
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
let dismissConfirmation;
function askInline(trigger, question, detail, proceed, keep = "Annuleren") {
  dismissConfirmation?.();
  const panel = el("section", undefined, "inline-confirm");
  const heading = el("strong", question);
  heading.id = "confirm-heading";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading);
  if (detail) panel.append(el("p", detail));
  const buttons = el("div", undefined, "row-actions");
  panel.append(buttons);
  const row = trigger.closest("tr");
  let host = panel;
  if (row) {
    host = el("tr", undefined, "confirm-row");
    const cell = host.insertCell();
    cell.colSpan = row.cells.length;
    cell.append(panel);
    row.after(host);
  } else {
    const group = trigger.closest(".toolbar, #trail, .account-tools") || trigger;
    group.after(panel);
  }
  return new Promise(resolve => {
    function finish(answer, restoreFocus = false) {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("keydown", escape, true);
      dismissConfirmation = null;
      host.remove();
      resolve(answer);
      if (restoreFocus) requestAnimationFrame(() => trigger.focus());
    }
    function outside(e) { if (!panel.contains(e.target)) finish(false); }
    function escape(e) {
      if (e.key === "Escape") { e.preventDefault(); finish(false, true); }
    }
    dismissConfirmation = () => finish(false);
    const cancel = action(keep, () => finish(false, true), "secondary");
    buttons.append(cancel, action(proceed, () => finish(true)));
    cancel.focus();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("keydown", escape, true);
  });
}
function action(text, fn, cls) {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try {
      await fn(b);
    } catch (e) {
      statusLine.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
let localImages = [];
function localImage(blob) {
  const url = URL.createObjectURL(blob);
  localImages.push(url);
  return url;
}
async function leaveEditor(back, trigger) {
  if (editorChanged && !await askInline(trigger, "Bewerken afsluiten?", "Uw laatste wijzigingen zijn nog niet opgeslagen.", "Wijzigingen weggooien", "Verder bewerken")) return;
  editorChanged = false;
  return back();
}
function view(title, back) {
  dismissConfirmation?.();
  localImages.forEach(url => URL.revokeObjectURL(url));
  localImages = [];
  document.querySelector("#title").textContent = title;
  screen.replaceChildren();
  trail.replaceChildren();
  statusLine.textContent = "";
  if (back) trail.append(action("← Terug", button => leaveEditor(back, button), "plain"));
}
async function api(path, body, method) {
  const token = sessionStorage.getItem(sessionKey);
  const headers = token ? { Authorization: "Bearer " + token } : {};
  const options = { headers, method: method || (body ? "POST" : "GET") };
  if (body instanceof FormData) {
    options.body = body;
  } else if (body) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let r;
  try {
    r = await fetch(path, options);
  } catch {
    throw Error("De verbinding is verbroken. Probeer het opnieuw.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) sessionStorage.removeItem(sessionKey);
    throw Error(
      data.message || data.error || (r.status === 403 ? "U heeft hiervoor geen toegang." : "De aanvraag is niet gelukt. Probeer het opnieuw."),
    );
  }
  return data;
}
async function presentationControl(parent) {
  const panel = el("label", undefined, "presentation-control");
  const toggle = el("input");
  toggle.type = "checkbox";
  toggle.setAttribute("role", "switch");
  toggle.disabled = true;
  panel.append(toggle, document.createTextNode("Mock request gebruiken"));
  parent.append(panel, el("small", "Publieke archiefvragen met ADO krijgen na 10 seconden het korte antwoord en na 60 seconden het volledige artikel."));
  const path = "/api/admin/ai-search/mock-request";
  try {
    toggle.checked = (await api(path)).enabled;
    toggle.disabled = false;
  } catch (error) {
    statusLine.textContent = error.message;
  }
  toggle.onchange = async () => {
    toggle.disabled = true;
    try {
      toggle.checked = (await api(path, {enabled: toggle.checked}, "PUT")).enabled;
    } catch (error) {
      toggle.checked = !toggle.checked;
      statusLine.textContent = error.message;
    } finally { toggle.disabled = false; }
  };
}
async function dashboard() {
  const data = await api("/api/redactie/account");
  permissions = data.sections;
  roleSwitcher(data);
  view("Wat wilt u doen?");
  document.querySelector("#logout").hidden = false;
  if (location.pathname.startsWith("/techniek/")) {
    if (permissions.includes("techniek")) return showTechnical();
    view("Technisch beheer", () => location.assign("/admin/"));
    screen.textContent = "Alleen de websitebeheerder heeft hier toegang.";
    return;
  }
  if (!permissions.length) {
    view("U bent ingelogd");
    statusLine.textContent = "Er zijn nog geen beheerrollen aan uw account toegewezen.";
    return;
  }
  const agendaOnly = permissions.every(s => ["agenda", "inschrijvingen"].includes(s));
  if (agendaOnly) return agendaOverview(true);
  const quick = el("div", undefined, "toolbar");
  for (const [section, label] of [
    ["agenda", "Agenda-item toevoegen"],
    ["nieuws", "Nieuwsbericht schrijven"],
  ]) {
    if (permissions.includes(section))
      quick.append(
        action(label, () =>
          edit(section, { draft: { title: "", blocks: [] }, version: 0 }, dashboard),
        ),
      );
  }
  screen.append(quick);
  const research = action("Verdiepend archiefonderzoek", () => {
    view("Verdiepend archiefonderzoek", dashboard);
    const panel = el("div", undefined, "staff-research");
    screen.append(panel);
    mountStaffResearch(panel, (path, body) => api(path, body), config.publicOrigin);
  }, "secondary");
  if (data.isStaff) quick.append(research);
  if (data.activeRole === "admin") {
    const demo = el("div", undefined, "presentation-setting");
    screen.append(demo);
    presentationControl(demo);
  }
  if (permissions.includes("inschrijvingen")) {
    screen.append(el("h2", "Agenda"));
    await agendaList(dashboard);
  }
  const groups = [
    [
      "Website bijwerken",
      [
        "nieuws",
        "homepage",
        "ontdek",
        "geheugen",
        "educatie",
        "vereniging",
      ],
    ],
    ["Aanmeldingen en berichten", ["contact", "lid-worden"]],
    ["Beheer", ["toegang", "techniek"]],
  ];
  for (const [heading, sections] of groups) {
    const allowed = sections.filter((s) => permissions.includes(s));
    if (!allowed.length) continue;
    const grid = el("div", undefined, "tiles");
    for (const s of allowed)
      grid.append(action(names[s], () => openSection(s)));
    screen.append(el("h2", heading), grid);
  }
  if (permissions.includes("techniek")) {
    const bar = el("div", undefined, "toolbar");
    bar.append(
      action(
        "Website als ZIP downloaden",
        async () => {
          const r = await fetch("/api/redactie/website.zip", {
            headers: {
              Authorization: "Bearer " + sessionStorage.getItem(sessionKey),
            },
          });
          if (!r.ok) throw Error("Het downloaden is niet gelukt.");
          const url = URL.createObjectURL(await r.blob()),
            link = el("a");
          link.href = url;
          link.download = "hkh-website.zip";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        },
        "secondary",
      ),
    );
    screen.append(bar);
  }
}
function input(label, value = "", type = "text") {
  const wrap = el("label", label);
  const field = el(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") field.type = type;
  else field.rows = 4;
  field.value = value || "";
  wrap.append(field);
  return [wrap, field];
}
function filePicker(label, multiple = false) {
  const box = el("div", undefined, "file-picker");
  const field = el("input");
  field.type = "file";
  field.hidden = true;
  field.multiple = multiple;
  const selection = el("span", "", "hint");
  selection.setAttribute("aria-live", "polite");
  field.addEventListener("change", () => {
    selection.textContent = Array.from(field.files, file => file.name).join(", ");
  });
  box.append(action(label, () => field.click(), "secondary"), field, selection);
  return [box, field];
}
async function openSection(s) {
  if (s === "toegang") return access();
  if (s === "techniek") {
    location.assign(config.technicalAdmin);
    return;
  }
  if (s === "agenda" || s === "inschrijvingen") return agendaOverview();
  if (["contact", "lid-worden"].includes(s)) return inbox(s);
  const rows = await api("/api/redactie/items/" + s);
  if (s === "homepage") return photos(rows[0]);
  view(names[s], dashboard);
  const bar = el("div", undefined, "toolbar");
  bar.append(
    action(
      "Nieuw item toevoegen",
      () => edit(s, { draft: { title: "", blocks: [] }, version: 0 }),
    ),
  );
  if (s === "educatie")
    bar.append(action("Aanvragen bekijken", () => inbox(s), "secondary"));
  screen.append(bar);
  const [label, filter] = input("Zoek op titel");
  screen.append(label);
  const list = el("div");
  screen.append(list);
  function show() {
    list.replaceChildren();
    for (const row of rows.filter((r) =>
      r.draft.title
        .toLocaleLowerCase()
        .includes(filter.value.toLocaleLowerCase()),
    )) {
      const line = el("div", undefined, "row");
      const text = el("div");
      text.append(
        el("strong", row.draft.title),
        el(
          "div",
          row.gewijzigd ? "Concept" : row.online ? "Gepubliceerd" : "Nieuw",
          "hint",
        ),
      );
      line.append(
        text,
        action("Bewerken", () => edit(s, row), "secondary"),
      );
      list.append(line);
    }
    if (!list.childElementCount) list.append(el("p", filter.value ? "Geen titels gevonden. Probeer een ander zoekwoord." : "Hier staan nog geen items."));
  }
  filter.oninput = show;
  show();
}
async function fileUpload(file, s) {
  const body = new FormData();
  body.append("file", file);
  return (await api("/api/redactie/upload/" + s, body)).url;
}
function edit(s, row, back = () => openSection(s)) {
  const p = structuredClone(row.draft);
  view(p.title || (s === "agenda" ? "Agenda-item toevoegen" : "Nieuw item"), back);
  const form = el("div", undefined, "editor");
  form.addEventListener("input", () => { editorChanged = true; });
  form.addEventListener("change", () => { editorChanged = true; });
  screen.append(form);
  const [titleLabel, title] = input("Titel", p.title);
  form.append(titleLabel);
  const fields = {};
  if (["agenda", "nieuws"].includes(s)) {
    const metadata = el("div", undefined, s === "agenda" ? "agenda-metadata" : "");
    form.append(metadata);
    for (const [key, text] of s === "agenda"
      ? [
          ["date", "Begint op"],
          ["end", "Eindigt op"],
          ["location", "Locatie"],
          ["capacity", "Aantal plaatsen (0 is onbeperkt)"],
        ]
      : [["date", "Publicatiedatum"]]) {
      const type = ["date", "end"].includes(key)
        ? (p[key]?.length === 10 ? "date" : "datetime-local")
        : key === "capacity"
          ? "number"
          : "text";
      const [label, f] = input(
        text,
        type === "datetime-local" ? p[key]?.slice(0, 16) : p[key],
        type,
      );
      fields[key] = f;
      if (key === "capacity") f.min = 0;
      metadata.append(label);
    }
  }
  if (s === "agenda" || s === "educatie") {
    const lesson = s === "educatie";
    const choices = el("fieldset", undefined, "registration-choice");
    choices.append(el("legend", lesson ? "Kunnen scholen dit lesprogramma aanvragen?" : "Kunnen bezoekers zich inschrijven?"));
    for (const [enabled, text] of [[true, lesson ? "Ja, aanvragen mogelijk" : "Ja, inschrijven mogelijk"], [false, "Nee, alleen informatie"]]) {
      const [label, field] = input(text, "", "radio");
      field.name = "registration";
      field.checked = enabled === (p.registration !== false);
      if (enabled) fields.registration = field;
      label.prepend(field);
      choices.append(label);
    }
    form.append(choices);
  }
  const [photoLabel, photo] = filePicker(p.image ? "Hoofdfoto vervangen" : "Hoofdfoto kiezen");
  photo.accept = "image/*";
  form.append(photoLabel);
  const image = articleImageLoader(s, p.slug);
  let cover = p.image;
  const preview = el("div", undefined, "cover-preview");
  const showCover = () => preview.replaceChildren(...(cover ? [image(cover,"Huidige hoofdfoto")] : []));
  photo.onchange = () => {
    cover = photo.files[0] ? localImage(photo.files[0]) : p.image;
    showCover();
  };
  showCover();
  form.append(preview);
  const readArticle = articleEditor(form, p.blocks || [], {
    section:s, image,
    preview:() => ({
      title:title.value,
      meta:[eventDate({date:fields.date?.value}), fields.location?.value, p.narrator].filter(Boolean).join(" · "),
      cover,
    }),
  });
  const [pdfLabel, pdf] = filePicker("PDF toevoegen (optioneel)");
  pdf.accept = "application/pdf";
  form.append(pdfLabel);
  const foot = el("div", undefined, "toolbar");
  let publishChoice;
  const group = el("fieldset", undefined, "publication-choice");
  group.append(el("legend", "Publicatiestatus"));
  const help = el("p", "", "draft-help");
  const explain = () => {
    help.textContent = publishChoice.checked ? "Na opslaan is deze pagina zichtbaar op de website."
      : row.online ? "Na opslaan verdwijnt deze pagina van de website. U kunt de pagina later weer publiceren."
      : "Dit concept is alleen in het beheer te zien. U kunt er later aan verder werken.";
  };
  for (const [publish, text] of [[false, "Concept"], [true, "Gepubliceerd"]]) {
    const [label, field] = input(text, "", "radio");
    field.name = "publication";
    field.checked = publish === Boolean(row.online);
    field.onchange = explain;
    if (publish) publishChoice = field;
    label.prepend(field);
    group.append(label);
  }
  explain();
  form.append(group,help);
  form.append(foot);
  async function save(publish, withdraw = false) {
    if (!title.value.trim()) {
      title.focus();
      throw Error("Vul eerst een titel in.");
    }
    statusLine.textContent = publish ? "De website wordt gepubliceerd…" : "Uw wijziging wordt opgeslagen…";
    const slug =
      p.slug ||
      title.value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 150) +
        "-" +
        crypto.randomUUID().slice(0, 6);
    const data = {
      slug,
      title: title.value,
      blocks: await readArticle(),
      version: row.version,
      publish,
      withdraw,
    };
    for (const [k, f] of Object.entries(fields))
      data[k] = k === "capacity" ? Number(f.value) : k === "registration" ? f.checked : f.value;
    if (pdf.files.length) {
      const file = pdf.files[0];
      data.blocks.push({
        kind: "document",
        src: await fileUpload(file, s),
        text: file.name,
      });
    }
    if (photo.files.length) data.image = await fileUpload(photo.files[0], s);
    await api("/api/redactie/items/" + s, data);
    editorChanged = false;
    await back();
    statusLine.textContent = withdraw
      ? "De pagina is teruggezet naar concept."
      : publish
        ? "Gepubliceerd. Uw wijziging staat op de website."
        : "Concept opgeslagen. U kunt later verder werken.";
  }
  foot.append(action("Opslaan", async button => {
    const publish = publishChoice.checked;
    const withdraw = row.online && !publish;
    if (withdraw && !await askInline(button, "Terugzetten naar concept?", s === "agenda" ? "Het item verdwijnt van de website. De inschrijflijst blijft bewaard." : "De pagina verdwijnt van de website. De inhoud blijft als concept bewaard.", "Terugzetten naar concept", "Verder bewerken")) return;
    form.inert = true;
    trail.inert = true;
    try { await save(publish, withdraw); }
    finally { form.inert = false; trail.inert = false; }
  }));
  foot.append(action("Annuleren", button => leaveEditor(back, button), "plain"));
  if (s === "agenda" && row.version > 0) {
    const removal = el("div", undefined, "agenda-removal");
    removal.append(action("Agenda-item verwijderen", async button => {
      const confirmed = await askInline(button, "‘" + p.title + "’ verwijderen?",
        "Dit item verdwijnt uit de agenda en van de website. De deelnemerslijst blijft bij Verwijderde activiteiten.",
        "Verwijderen", "Behouden");
      if (!confirmed) return;
      form.inert = true;
      trail.inert = true;
      try {
        await api("/api/redactie/items/agenda/" + encodeURIComponent(p.slug), {version:row.version}, "DELETE");
        editorChanged = false;
        await back();
        statusLine.textContent = "Agenda-item verwijderd.";
      } finally {
        form.inert = false;
        trail.inert = false;
      }
    }, "secondary"));
    form.append(removal);
  }
}
async function photos(row) {
  view(names.homepage, dashboard);
  const selected = [...row.draft.photos];
  const pending = new Map();
  const info = structuredClone(row.draft.photoInfo || {});
  const inputs = {},
    settings = { ...config.home, ...row.draft.settings };
  const form = el("div", undefined, "editor");
  form.addEventListener("input", () => { editorChanged = true; });
  form.addEventListener("change", () => { editorChanged = true; });
  screen.append(form);
  for (const [key, text] of Object.entries({
    heading: "Titel van de homepage",
    intro: "Inleiding",
    address: "Adres",
    opening: "Openingstijden",
    phone: "Telefoonnummer",
    fee: "Contributie",
  })) {
    const [label, field] = input(text, settings[key]);
    form.append(label);
    inputs[key] = field;
  }
  form.append(el("h2", "Homepagefoto’s"));
  const list = el("div");
  form.append(list);
  function refresh() {
    list.replaceChildren();
    selected.forEach((url, i) => {
      const line = el("div", undefined, "row"),
        img = el("img");
      img.className = "photo";
      img.src = config.media?.[url] || url;
      img.alt = "Homepagefoto " + (i + 1);
      line.append(
        img,
        action(
          "Uit selectie halen",
          () => {
            editorChanged = true;
            selected.splice(i, 1);
            refresh();
          },
          "secondary",
        ),
      );
      const edit = el("details"),
        fields = el("div", undefined, "editor");
      const item = (info[url] ??= { alt: "", focus: "center" });
      const [label, alt] = input("Beschrijving van de foto", item.alt);
      alt.oninput = () => (item.alt = alt.value);
      const focus = el("select"),
        selectLabel = el("label", "Laat vooral dit deel zien");
      for (const [value, title] of [
        ["top", "Bovenkant"],
        ["center", "Midden"],
        ["bottom", "Onderkant"],
      ]) {
        const opt = el("option", title);
        opt.value = value;
        opt.selected = item.focus === value;
        focus.append(opt);
      }
      focus.onchange = () => (item.focus = focus.value);
      selectLabel.append(focus);
      fields.append(label, selectLabel);
      edit.append(el("summary", "Beschrijving en uitsnede"), fields);
      line.append(edit);
      list.append(line);
    });
  }
  refresh();
  const [label, file] = filePicker("Foto’s toevoegen", true);
  file.onchange = () => {
    for (const photo of file.files) {
      const url = localImage(photo);
      selected.push(url);
      pending.set(url, {photo});
    }
    editorChanged = true;
    refresh();
    file.value = "";
  };
  file.accept = "image/*";
  screen.append(label);
  screen.append(
    action("Wijzigingen publiceren", async () => {
      statusLine.textContent = "Uw homepage wordt gepubliceerd…";
      const photos = [], photoInfo = {};
      for (const url of selected) {
        const item = pending.get(url);
        if (item) item.upload ||= await fileUpload(item.photo, "homepage");
        const savedUrl = item?.upload || url;
        photos.push(savedUrl);
        photoInfo[savedUrl] = info[url];
      }
      await api("/api/redactie/items/homepage", {
        slug: "fotos",
        settings: Object.fromEntries(
          Object.entries(inputs).map(([k, f]) => [k, f.value]),
        ),
        photos, photoInfo,
        version: row.version,
        publish: true,
      });
      editorChanged = false;
      await openSection("homepage");
      statusLine.textContent = "De homepage is gepubliceerd.";
    }),
    action("Annuleren", button => leaveEditor(dashboard, button), "plain"),
  );
}
function eventDate(event) {
  return event.date ? new Date(event.date).toLocaleString("nl-NL", {dateStyle:"long", timeStyle:"short", timeZone:"Europe/Amsterdam"}) : "";
}
const agendaFilter = { period: "upcoming", query: "" };

async function agendaOverview(home = false) {
  const back = () => agendaOverview(home);
  view(permissions.includes("agenda") ? "Agenda" : "Inschrijflijsten", home ? null : dashboard);
  if (permissions.includes("agenda")) {
    screen.append(action("Agenda-item toevoegen", () => edit("agenda", {draft:{blocks:[]}, version:0}, back)));
  }
  await agendaList(back);
}

function labelledTable(labels, rows, empty) {
  const wrap = techTable(labels, rows, empty);
  wrap.classList.add("register-list");
  for (const tr of wrap.querySelectorAll("tbody tr"))
    Array.from(tr.cells).forEach((td,i) => { td.dataset.label = labels[i]; });
  return wrap;
}

async function agendaList(back) {
  const events = await api("/api/redactie/agenda/inschrijflijsten");
  const controls = el("div", undefined, "agenda-filters");
  const periodLabel = el("label", "Periode");
  const period = el("select");
  for (const [value,name] of [["upcoming","Komende en lopende activiteiten"],["ongoing","Lopende activiteiten"],
                              ["past","Eerdere activiteiten"],["all","Alle activiteiten"],["deleted","Verwijderde activiteiten"]])
    period.add(new Option(name,value));
  period.value = agendaFilter.period;
  periodLabel.append(period);
  const [label, filter] = input("Zoek op titel", agendaFilter.query, "search");
  controls.append(periodLabel,label);
  const list = el("div");
  screen.append(controls,list);
  function show() {
    Object.assign(agendaFilter, {period:period.value, query:filter.value});
    const visible = events.filter(e => (e.deleted ? period.value === "deleted" :
      period.value === "all" || period.value === e.phase || (period.value === "upcoming" && e.phase === "ongoing")) && e.title.toLocaleLowerCase().includes(filter.value.trim().toLocaleLowerCase()));
    visible.sort((a,b) => (a.date || "").localeCompare(b.date || "") * (period.value === "past" ? -1 : 1) || a.title.localeCompare(b.title,"nl"));
    const rows = visible.map(event => {
      const title = el("div");
      title.append(el("strong", event.title));
      if (event.phase === "ongoing") {
        const until = event.end ? new Intl.DateTimeFormat("nl-NL", {dateStyle:"long", timeZone:"Europe/Amsterdam"}).format(new Date(event.end)) : "";
        title.append(el("small", until ? "Loopt t/m " + until : "Vandaag bezig", "draft-label"));
      }
      if (!event.deleted && (event.unpublished || event.changed))
        title.append(el("small",event.unpublished ? "Concept" : "Gewijzigd concept","draft-label"));
      const tools = el("div", undefined, "agenda-actions");
      tools.append(action("Deelnemerslijst", () => showRegister(event, back), "secondary"));
      if (permissions.includes("agenda") && !event.deleted) {
        tools.append(action("Bewerken", async () => {
          const row = await api("/api/redactie/items/agenda/" + encodeURIComponent(event.slug));
          edit("agenda", row, back);
        }, "plain"));
      }
      return [eventDate(event),title,event.registered,event.waiting,tools];
    });
    list.replaceChildren(labelledTable(["Datum","Titel","Ingeschreven","Wachtlijst","Acties"], rows,
      filter.value ? "Geen activiteiten met deze titel gevonden." : "Geen activiteiten in deze selectie."));
  }
  period.onchange = filter.oninput = show;
  show();
}

async function showRegister(event, back) {
  const rows = await api("/api/redactie/aanvragen/inschrijvingen?activiteit=" + encodeURIComponent(event.slug));
  const refresh = () => showRegister(event, back);
  view(event.title, back);
  const total = status => rows.filter(r => r.status === status).reduce((n,r) => n + r.details.count, 0);
  const registered = total("ingeschreven");
  const free = Math.max(0,event.capacity - registered);
  screen.append(el("p", eventDate(event), "meta"), el("h2","Deelnemerslijst"),
    el("p", registered + (registered === 1 ? " persoon ingeschreven · " : " personen ingeschreven · ") +
      (event.capacity ? free + (free === 1 ? " plaats vrij" : " plaatsen vrij") : "Geen maximumaantal plaatsen") +
      " · " + total("wachtlijst") + " op de wachtlijst"));
  function rowActions(row) {
    if (event.deleted) return "—";
    const tools = el("div", undefined, "row-actions");
    tools.append(action("Bewerken", () => editRegistration(row, event, refresh), "secondary"));
    if (row.status !== "afgemeld") {
      tools.append(action("Verwijderen", async button => {
        const {name, count} = row.details;
        const people = count === 1 ? "1 persoon" : count + " personen";
        const detail = "De inschrijving voor " + people + " komt onder Afgemelde inschrijvingen te staan.";
        if (!await askInline(button, "Inschrijving van " + name + " verwijderen?", detail, "Verwijderen", "Behouden")) return;
        await updateRegistration(row, {status:"afgemeld"});
        await refresh();
        statusLine.textContent = "De inschrijving van " + name + " is afgemeld.";
      }, "plain"));
    }
    return tools;
  }
  function table(entries, empty) {
    const body = entries.map(r => [r.details.name, r.details.email, r.details.count, r.status, r.details.message || "—", rowActions(r)]);
    return labelledTable(["Naam","E-mailadres","Personen","Status","Toelichting","Acties"], body, empty);
  }
  const confirmed = rows.filter(r => r.status === "ingeschreven");
  const waiting = rows.filter(r => r.status === "wachtlijst").sort((a,b) => a.id - b.id);
  screen.append(table([...confirmed, ...waiting], "Er zijn nog geen inschrijvingen voor deze activiteit."));
  const cancelled = rows.filter(r => r.status === "afgemeld");
  if (cancelled.length) {
    const details = el("details");
    details.append(el("summary", "Afgemelde inschrijvingen (" + cancelled.length + ")"), table(cancelled));
    screen.append(details);
  }
}

function updateRegistration(row, changes) {
  return api("/api/redactie/aanvragen/inschrijvingen/" + row.id, {
    ...row.details, status:row.status, ...changes,
    previous:{details:row.details,status:row.status},
  }, "PUT");
}

function editRegistration(row, event, back) {
  view("Inschrijving bewerken", back);
  screen.append(el("p", event.title + " · " + eventDate(event), "meta"));
  const form = el("form", undefined, "editor");
  const fields = {};
  for (const [key,label,type] of [["name","Naam","text"],["email","E-mailadres","email"],["count","Aantal personen","number"],["message","Toelichting","textarea"]]) {
    const [wrap,field] = input(label, row.details[key], type);
    fields[key] = field;
    field.required = key !== "message";
    if (key === "count") { field.min = 1; field.max = 100000; }
    form.append(wrap);
  }
  const label = el("label", "Status");
  const status = el("select");
  for (const value of ["ingeschreven","wachtlijst","afgemeld"])
    status.add(new Option(value[0].toUpperCase()+value.slice(1),value));
  status.value = row.status;
  label.append(status);
  const save = el("button", "Wijzigingen opslaan");
  const controls = el("div", undefined, "toolbar");
  controls.append(save,action("Annuleren", () => trail.querySelector("button").click(), "secondary"));
  const feedback = el("p");
  feedback.setAttribute("role","alert");
  form.append(label,controls,feedback);
  screen.append(form);
  form.oninput = () => { editorChanged = true; };
  form.onsubmit = async e => {
    e.preventDefault();
    save.disabled = true;
    try {
      await updateRegistration(row, {
        name:fields.name.value, email:fields.email.value, count:fields.count.valueAsNumber, message:fields.message.value,
        status:status.value,
      });
      editorChanged = false;
      await back();
      statusLine.textContent = "Inschrijving bijgewerkt.";
    } catch (error) {
      feedback.textContent = error.message;
    } finally { save.disabled = false; }
  };
}
async function inbox(s) {
  const rows = await api("/api/redactie/aanvragen/" + s);
  view(names[s], dashboard);
  if (!rows.length) screen.append(el("p", "Er zijn nog geen aanvragen."));
  for (const row of rows) {
    const d = row.details;
    const card = el("article", undefined, "line");
    card.append(
      el("h2", d.name),
      el(
        "p",
        [
          row.title || row.slug,
          row.status,
          d.email,
          d.school,
          d.address,
          d.postcode,
          d.city,
          d.count && d.count + (d.count === 1 ? " persoon" : " personen"),
        ]
          .filter(Boolean)
          .join(" · "),
      ),
      el("p", d.message),
    );
    if (row.status !== "afgemeld") {
      const registration = row.kind === "inschrijving";
      const next = registration
        ? "afgemeld"
        : row.status === "afgehandeld"
          ? "ontvangen"
          : "afgehandeld";
      card.append(
        action(
          registration
            ? "Inschrijving afmelden"
            : next === "ontvangen"
              ? "Opnieuw openen"
              : "Markeren als afgehandeld",
          async button => {
            if (registration && !await askInline(button, "Deze inschrijving afmelden?", "", "Afmelden", "Behouden"))
              return;
            await api("/api/redactie/aanvragen/" + s + "/" + row.id, {
              status: next,
            });
            await inbox(s);
            statusLine.textContent = "De status is bijgewerkt.";
          },
          "secondary",
        ),
      );
    }
    screen.append(card);
  }
}
async function access() {
  const people = await api("/api/redactie/toegang");
  view("Rollen en toegang", dashboard);
  screen.append(el("p","Iedereen kan met Google inloggen. Kies welke onderdelen deze persoon mag beheren. Agendabeheer omvat ook de inschrijflijsten."));
  const [label, email] = input("Google-e-mailadres", "", "email");
  screen.append(label);
  const checks = {};
  for (const s of permissions.filter(
    (s) => !["toegang", "techniek"].includes(s),
  )) {
    const label = el("label", undefined, "check"),
      box = el("input");
    box.type = "checkbox";
    checks[s] = box;
    label.append(box, " " + roleNames[s]);
    screen.append(label);
  }
  screen.append(
    action("Toegang opslaan", async () => {
      await api("/api/redactie/toegang", {
        email: email.value,
        sections: Object.keys(checks).filter((s) => checks[s].checked),
      });
      await access();
      statusLine.textContent = "De toegang is opgeslagen.";
    }),
  );
  screen.append(el("h2", "Personen met toegang"));
  for (const p of people.filter(person => person.sections.length))
    screen.append(
      action(
        p.email + " · " + p.sections.map(s => roleNames[s] || s).join(", "),
        () => {
          email.value = p.email;
          for (const [s, b] of Object.entries(checks))
            b.checked = p.sections.includes(s);
          email.focus();
        },
        "secondary",
      ),
    );
}
async function start() {
  await sharedSessionReady;
  config = await (await fetch(document.documentElement.dataset.config || "/admin/config.json")).json();
  const publicSite = new URL(location.origin);
  publicSite.hostname = publicSite.hostname.replace(/^hkh-admin(?=[.-])/, "hkh");
  config.publicOrigin ||= publicSite.origin;
  if (sessionStorage.getItem(sessionKey)) {
    try {
      await dashboard();
      return;
    } catch (e) {
      statusLine.textContent = e.message;
    }
  }
  const googleScript = document.createElement("script");
  googleScript.src = "https://accounts.google.com/gsi/client";
  googleScript.onload = () => {
    google.accounts.id.initialize({
      client_id: config.googleClientId,
      callback: async (info) => {
        try {
          const data = await api("/api/auth/google", {
            idToken: info.credential,
          });
          sessionStorage.setItem(sessionKey, data.token);
          await dashboard();
        } catch (e) {
          statusLine.textContent = e.message;
        }
      },
    });
    google.accounts.id.renderButton(document.querySelector("#google"), {
      theme: "outline",
      size: "large",
      locale: "nl",
    });
  };
  googleScript.onerror = () => {
    statusLine.textContent = "Google-login kan nu niet worden geladen.";
  };
  document.head.append(googleScript);
}
document.querySelector("#logout").onclick = async () => {
  if (editorChanged && !await askInline(document.querySelector("#logout"), "Uitloggen zonder opslaan?", "Uw laatste wijzigingen gaan verloren.", "Uitloggen", "Verder bewerken")) return;
  editorChanged = false;
  try {
    await api("/api/auth/logout", {});
  } finally {
    endSession();
    location.reload();
  }
};
start().catch((e) => {
  statusLine.textContent = e.message;
});
