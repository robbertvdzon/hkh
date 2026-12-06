function articleImageLoader(section, slug) {
  const draftImages = new Map();
  return function imageNode(url, alt) {
    const img = el("img");
    img.alt = alt || "";
    if (!url.startsWith("/uploads/") || !slug) {
      img.src = config.media?.[url] || url;
    } else {
      if (!draftImages.has(url)) {
        draftImages.set(url, fetch("/api/redactie/" + encodeURIComponent(section) + "/" + encodeURIComponent(slug) + "/foto/" + encodeURIComponent(url.split("/").pop()), {
          headers:{Authorization:"Bearer " + sessionStorage.getItem(sessionKey)},
        }).then(async r => {
          if (!r.ok) return url;
          return localImage(await r.blob());
        }).catch(() => url));
      }
      draftImages.get(url).then(src => { img.src = src; });
    }
    return img;
  };
}

function articleLinkTools(paper, control, changed) {
  const panel = el("form", undefined, "article-link-panel");
  panel.hidden = true;
  const heading = el("strong");
  const [textLabel, label] = input("Linktekst", "");
  const [urlLabel, address] = input("Linkadres", "");
  label.required = address.required = true;
  address.placeholder = "https://…";
  const message = el("p", "");
  message.setAttribute("role", "status");
  const apply = el("button", "Link invoegen");
  apply.type = "submit";
  let range, anchor;
  function selectRange() {
    paper.focus();
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  function close() {
    panel.hidden = true;
    selectRange();
  }
  const cancel = action("Annuleren", close, "secondary");
  const remove = action("Link verwijderen", () => {
    range.selectNodeContents(anchor);
    selectRange();
    document.execCommand("unlink");
    range = getSelection().getRangeAt(0).cloneRange();
    changed();
    close();
  }, "secondary");
  const actions = el("div", undefined, "toolbar");
  actions.append(apply, cancel, remove);
  panel.append(heading, textLabel, urlLabel, message, actions);

  function open(clicked) {
    const selection = getSelection();
    const selected = selection.rangeCount && selection.getRangeAt(0);
    if (selected && paper.contains(selected.commonAncestorContainer)) {
      range = selected.cloneRange();
    } else {
      range = document.createRange();
      range.selectNodeContents(paper);
      range.collapse(false);
    }
    const container = range.commonAncestorContainer;
    const element = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement;
    anchor = clicked || element.closest("a");
    if (anchor) range.selectNodeContents(anchor);
    const fragment = range.cloneContents();
    const crossesBlocks = fragment.querySelector("p,div,h2,li,[data-attachment]");
    panel.hidden = false;
    heading.textContent = anchor ? "Link bewerken" : "Link toevoegen";
    label.value = range.toString();
    address.value = anchor?.getAttribute("href") || "";
    address.setCustomValidity("");
    remove.hidden = !anchor;
    apply.disabled = Boolean(crossesBlocks);
    apply.textContent = anchor ? "Wijziging toepassen" : "Link invoegen";
    message.textContent = crossesBlocks ? "Selecteer tekst binnen één alinea." : "";
    (crossesBlocks ? cancel : label.value ? address : label).focus();
  }
  control("Link", () => open());
  paper.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (link) { event.preventDefault(); open(link); }
  });
  paper.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      open();
    }
  });
  panel.onkeydown = event => {
    if (event.key === "Escape") { event.preventDefault(); close(); }
  };
  for (const type of ["input", "change"]) panel.addEventListener(type, event => event.stopPropagation());
  address.oninput = () => address.setCustomValidity("");
  panel.onsubmit = event => {
    event.preventDefault();
    let href = address.value.trim();
    if (/^www\./i.test(href)) href = "https://" + href;
    let valid = false;
    try {
      const url = new URL(href, location.origin);
      valid = !/[\s\\\x00-\x1f\x7f]/.test(href) && href.length <= 4096 &&
        (/^https?:\/\//i.test(href) || /^\/(?!\/)/.test(href) ||
          (/^(mailto|tel):[^/]/i.test(href) && Boolean(url.pathname)));
    } catch { /* The field below explains how to correct the address. */ }
    if (!valid) {
      address.setCustomValidity("Gebruik een webadres, een pad vanaf /, mailto: of tel:.");
      address.reportValidity();
      return;
    }
    const title = label.value.trim();
    if (!title) { label.value = ""; label.reportValidity(); return; }
    selectRange();
    if (anchor) {
      anchor.setAttribute("href", href);
      if (title !== anchor.textContent) anchor.textContent = title;
      range.setStartAfter(anchor);
    } else if (!range.collapsed && title === range.toString()) {
      document.execCommand("createLink", false, href);
      range = getSelection().getRangeAt(0).cloneRange();
    } else {
      const link = el("a", title);
      link.setAttribute("href", href);
      range.deleteContents();
      range.insertNode(link);
      range.setStartAfter(link);
    }
    range.collapse(false);
    changed();
    close();
  };
  return panel;
}

// Store typed blocks. The editor and the public site never publish pasted HTML.
function articleEditor(parent, original, options) {
  const toolbar = el("div", undefined, "article-toolbar");
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", "Tekstopmaak");
  const paper = el("div", undefined, "article-paper");
  paper.contentEditable = "true";
  paper.spellcheck = true;
  paper.setAttribute("role", "textbox");
  paper.setAttribute("aria-multiline", "true");
  paper.setAttribute("aria-label", "Artikeltekst");
  const attachments = new Map(), pending = new Map();
  let dirty = false;
  function changed() { dirty = true; editorChanged = true; }
  function attach(block, label) {
    const node = el("span", label, "article-attachment");
    node.contentEditable = "false";
    const key = String(attachments.size);
    node.dataset.attachment = key;
    attachments.set(key, block);
    return node;
  }
  function putText(node, text, runs) {
    if (!runs) { node.append(document.createTextNode(text)); return; }
    let link;
    for (const run of runs) {
      let content = document.createTextNode(run.text);
      for (const tag of [run.italic && "em", run.bold && "strong"].filter(Boolean)) {
        const wrapper = el(tag);
        wrapper.append(content);
        content = wrapper;
      }
      if (run.href) {
        if (!link || link.getAttribute("href") !== run.href) {
          link = el("a");
          link.setAttribute("href", run.href);
          node.append(link);
        }
        link.append(content);
      } else {
        link = null;
        node.append(content);
      }
    }
  }
  function displayBlock(block, editing) {
    if (block.kind === "text" || block.kind === "heading") {
      const node = el(block.kind === "heading" ? "h2" : "p");
      putText(node, block.text, block.runs);
      return node;
    }
    if (block.kind === "list") {
      const list = el(block.ordered ? "ol" : "ul");
      block.items.forEach((text,i) => {
        const li = el("li");
        putText(li,text,block.lines?.[i]);
        list.append(li);
      });
      return list;
    }
    if (block.kind === "image") {
      const node = editing ? attach(block,"") : el("figure");
      node.classList.add("inline-photo");
      if (block.size) node.dataset.photoSize = block.size;
      node.append(options.image(block.src,block.alt));
      if (block.caption) node.append(el("span",block.caption));
      if (editing) {
        const label = el("label", "Fotoformaat");
        const select = el("select");
        for (const [value,name] of [["","Oorspronkelijk"],["small","Klein"],["medium","Middel"],["large","Groot"]])
          select.add(new Option(name,value));
        select.value = block.size || "";
        select.onchange = () => {
          if (select.value) {
            block.size = select.value;
            node.dataset.photoSize = select.value;
          } else {
            delete block.size;
            delete node.dataset.photoSize;
          }
          changed();
        };
        label.append(select);
        node.append(label);
      }
      return node;
    }
    const label = block.kind === "document" ? "Document · " + block.text : "Bestaand onderdeel";
    const p = el("p");
    p.append(editing ? attach(block,label) : label);
    return p;
  }
  for (const block of original) paper.append(displayBlock(block,true));
  if (!paper.lastChild || paper.lastChild.contentEditable === "false" || paper.lastChild.lastChild?.contentEditable === "false") {
    const line = el("p");
    line.append(el("br"));
    paper.append(line);
  }
  function control(label, fn) {
    const btn = el("button",label,"secondary");
    btn.type = "button";
    btn.onmousedown = e => e.preventDefault();
    btn.onclick = fn;
    toolbar.append(btn);
    return btn;
  }
  function command(label, name, value, icon) {
    const button = control(icon || label, () => {
      paper.focus();
      document.execCommand(name,false,value);
      syncToolbar();
    });
    button.title = label;
    button.setAttribute("aria-label",label);
    if (icon) {
      button.classList.add("format-icon");
      button.dataset.command = name;
      button.setAttribute("aria-pressed","false");
    }
  }
  function syncToolbar() {
    for (const button of toolbar.querySelectorAll("[data-command]"))
      button.setAttribute("aria-pressed", String(document.queryCommandState(button.dataset.command)));
  }
  paper.addEventListener("keyup", syncToolbar);
  paper.addEventListener("mouseup", syncToolbar);
  command("Gewone tekst","formatBlock","p");
  command("Tussenkop","formatBlock","h2");
  command("Vet","bold",null,"B");
  command("Cursief","italic",null,"I");
  command("Opsomming","insertUnorderedList",null,"☷");
  command("Genummerde lijst","insertOrderedList",null,"1.");
  const linkPanel = articleLinkTools(paper, control, changed);
  const file = el("input");
  file.type = "file";
  file.accept = "image/*";
  file.hidden = true;
  toolbar.append(file);
  let insertAt;
  control("Foto invoegen", () => {
    const selection = getSelection();
    insertAt = selection.rangeCount && paper.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : document.createRange();
    if (!paper.contains(insertAt.commonAncestorContainer)) insertAt.selectNodeContents(paper);
    insertAt.collapse(false);
    file.click();
  });
  file.onchange = () => {
    const photo = file.files[0];
    if (!photo) return;
    const src = localImage(photo);
    pending.set(src, {photo});
    const node = displayBlock({kind:"image", src, alt:""},true);
    insertAt.insertNode(node);
    insertAt.setStartAfter(node);
    insertAt.collapse(true);
    paper.focus();
    getSelection().removeAllRanges();
    getSelection().addRange(insertAt);
    file.value = "";
    changed();
  };
  paper.onpaste = event => {
    event.preventDefault();
    document.execCommand("insertText",false,event.clipboardData.getData("text/plain").replace(/\r\n?/g,"\n"));
  };
  paper.ondrop = event => event.preventDefault();
  paper.oninput = changed;
  parent.append(el("h2","Artikeltekst"), toolbar, linkPanel, paper);

  function read() {
    if (!dirty) return original;
    const blocks = [];
    let runs = [], kind = "text", list = null;
    function addText(text,bold,italic,href) {
      if (!text) return;
      if (runs.length && runs.at(-1).bold === bold && Boolean(runs.at(-1).italic) === italic && runs.at(-1).href === href) runs.at(-1).text += text;
      else runs.push({text,bold,...(italic ? {italic:true} : {}),...(href ? {href} : {})});
    }
    function flush() {
      if (runs.length) {
        runs[0].text = runs[0].text.trimStart();
        runs.at(-1).text = runs.at(-1).text.trimEnd();
      }
      runs = runs.filter(r => r.text);
      const text = runs.map(r => r.text).join("");
      const styled = runs.some(r => r.bold || r.italic || r.href) ? runs : null;
      if (list && text) {
        list.items.push(text);
        list.lines.push(styled);
      } else if (text) {
        blocks.push({kind,text,...(styled ? {runs:styled} : {})});
      }
      runs = [];
    }
    function visit(node,bold = false,italic = false,href) {
      if (node.nodeType === Node.TEXT_NODE) { addText(node.textContent,bold,italic,href); return; }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const item = attachments.get(node.dataset.attachment);
      if (item) {
        flush();
        blocks.push(item);
        return;
      }
      if (node.tagName === "BR") { addText("\n",bold,italic,href); return; }
      if (["UL","OL"].includes(node.tagName)) {
        flush();
        const outer = list;
        list = {kind:"list", items:[], lines:[]};
        if (node.tagName === "OL") list.ordered = true;
        const block = list;
        blocks.push(block);
        node.childNodes.forEach(n => visit(n,bold,italic));
        flush();
        if (!block.lines.some(Boolean)) delete block.lines;
        list = outer;
        return;
      }
      const boundary = ["DIV","P","H2","LI"].includes(node.tagName), previous = kind;
      if (boundary) { flush(); kind = node.tagName === "H2" ? "heading" : "text"; }
      const weight = node.style.fontWeight;
      const isBold = weight ? weight === "bold" || Number(weight) >= 600 : bold || ["STRONG","B"].includes(node.tagName);
      const isItalic = node.style.fontStyle ? node.style.fontStyle === "italic" : italic || ["EM","I"].includes(node.tagName);
      const address = node.tagName === "A" ? node.getAttribute("href") : href;
      node.childNodes.forEach(n => visit(n,isBold,isItalic,address));
      if (boundary) { flush(); kind = previous; }
    }
    paper.childNodes.forEach(n => visit(n));
    flush();
    return blocks.filter(b => b.kind !== "list" || b.items.length);
  }
  parent.append(action("Voorbeeld bekijken", () => {
    const dialog = el("dialog", undefined, "article-preview");
    const close = action("Sluiten", () => dialog.close(), "secondary");
    const {title,meta,cover} = options.preview();
    const article = el("article",undefined,"reading");
    article.append(el("h1", title || "Voorbeeld"), el("p", meta,"meta"));
    const blocks = read();
    if (cover && !blocks.some(b => b.kind === "image" && b.src === cover && b.size))
      article.append(options.image(cover,""));
    for (const b of blocks)
      if (b.kind !== "image" || b.src !== cover || b.size) article.append(displayBlock(b,false));
    for (const link of article.querySelectorAll("a[href]")) {
      const href = link.getAttribute("href");
      link.href = new URL(config.media?.[href] || href, config.publicOrigin);
      link.target = "_blank";
      link.rel = "noopener";
    }
    dialog.append(close,article);
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  },"secondary"));
  return async () => {
    const blocks = structuredClone(read());
    for (const b of blocks) {
      const item = pending.get(b.src);
      if (!item) continue;
      item.url ||= await fileUpload(item.photo,options.section);
      b.src = item.url;
    }
    return blocks;
  };
}
