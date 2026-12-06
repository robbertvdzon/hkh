function agendaImageLoader(slug) {
  const draftImages = new Map();
  return function imageNode(url, alt) {
    const img = el("img");
    img.alt = alt || "";
    if (!url.startsWith("/uploads/") || !slug) {
      img.src = config.media?.[url] || url;
    } else {
      if (!draftImages.has(url)) {
        draftImages.set(url, fetch("/api/redactie/agenda/" + encodeURIComponent(slug) + "/foto/" + encodeURIComponent(url.split("/").pop()), {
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

// Store typed blocks. The editor and the public site never publish pasted HTML.
function articleEditor(parent, original, agenda) {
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
  function attach(block, type, label) {
    const node = el("span", label, "article-attachment");
    node.contentEditable = "false";
    const key = String(attachments.size);
    node.dataset.attachment = key;
    attachments.set(key, {block,type});
    return node;
  }
  function putText(node, text, runs) {
    if (!runs) { node.append(document.createTextNode(text)); return; }
    for (const run of runs)
      node.append(run.bold ? el("strong", run.text) : document.createTextNode(run.text));
  }
  function displayBlock(block, editing) {
    if (block.kind === "text" || block.kind === "heading") {
      const node = el(block.kind === "heading" ? "h2" : "p");
      putText(node, block.text, block.runs);
      if (block.links?.length) {
        const label = block.links.map(l => l.title || l.href).join(" · ");
        node.append(editing ? attach(block,"links","Link · " + label) : el("small", label));
      }
      return node;
    }
    if (agenda && block.kind === "list") {
      const list = el("ul");
      block.items.forEach((text,i) => {
        const li = el("li");
        putText(li,text,block.lines?.[i]);
        list.append(li);
      });
      return list;
    }
    if (agenda && block.kind === "image") {
      const node = editing ? attach(block,"block","") : el("figure");
      node.append(agenda.image(block.src,block.alt));
      if (block.caption) node.append(el("span",block.caption));
      return node;
    }
    const label = {image:"Afbeelding · " + (block.alt || block.caption || "Bestaande foto"),
      list:(block.items || []).map(text => "• " + text).join("\n"),
      document:"Document · " + block.text};
    const p = el("p");
    p.append(editing ? attach(block,"block",label[block.kind] || "Bestaand onderdeel") : label[block.kind] || "");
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
  function command(label, name, value) {
    const button = control(label, () => {
      paper.focus();
      document.execCommand(name,false,value);
    });
    if (name === "bold") button.style.fontWeight = "bold";
    if (name === "insertUnorderedList") {
      const bullets = el("span", "☷ ");
      bullets.setAttribute("aria-hidden", "true");
      button.prepend(bullets);
    }
  }
  command("Gewone tekst","formatBlock","p");
  command("Tussenkop","formatBlock","h2");
  if (agenda) {
    command("Vet","bold");
    command("Opsomming","insertUnorderedList");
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
  }
  paper.onpaste = event => {
    event.preventDefault();
    document.execCommand("insertText",false,event.clipboardData.getData("text/plain").replace(/\r\n?/g,"\n"));
  };
  paper.ondrop = event => event.preventDefault();
  paper.oninput = changed;
  parent.append(el("h2","Artikeltekst"), toolbar, paper);

  function read() {
    if (!dirty) return original;
    const blocks = [];
    let runs = [], links, kind = "text", list = null;
    function addText(text,bold) {
      if (!text) return;
      if (runs.length && runs.at(-1).bold === bold) runs.at(-1).text += text;
      else runs.push({text,bold});
    }
    function flush() {
      if (runs.length) {
        runs[0].text = runs[0].text.trimStart();
        runs.at(-1).text = runs.at(-1).text.trimEnd();
      }
      runs = runs.filter(r => r.text);
      const text = runs.map(r => r.text).join("");
      const styled = runs.some(r => r.bold) ? runs : null;
      if (list && !links && text) {
        list.items.push(text);
        list.lines.push(styled);
      } else if (text || links) {
        blocks.push({kind,text,...(styled ? {runs:styled} : {}),...(links ? {links} : {})});
      }
      runs = [];
      links = undefined;
    }
    function visit(node,bold = false) {
      if (node.nodeType === Node.TEXT_NODE) { addText(node.textContent,bold); return; }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const item = attachments.get(node.dataset.attachment);
      if (item) {
        if (item.type === "links") links = (links || []).concat(item.block.links);
        else { flush(); blocks.push(item.block); }
        return;
      }
      if (node.tagName === "BR") { addText("\n",bold); return; }
      if (agenda && node.tagName === "UL") {
        flush();
        const outer = list;
        list = {kind:"list", items:[], lines:[]};
        const block = list;
        blocks.push(block);
        node.childNodes.forEach(n => visit(n,bold));
        flush();
        if (!block.lines.some(Boolean)) delete block.lines;
        list = outer;
        return;
      }
      const boundary = ["DIV","P","H2","LI"].includes(node.tagName), previous = kind;
      if (boundary) { flush(); kind = node.tagName === "H2" ? "heading" : "text"; }
      const weight = node.style.fontWeight;
      const isBold = weight ? weight === "bold" || Number(weight) >= 600 : bold || ["STRONG","B"].includes(node.tagName);
      node.childNodes.forEach(n => visit(n,Boolean(agenda && isBold)));
      if (boundary) { flush(); kind = previous; }
    }
    paper.childNodes.forEach(n => visit(n));
    flush();
    return blocks.filter(b => b.kind !== "list" || b.items.length);
  }
  if (agenda) {
    parent.append(action("Voorbeeld bekijken", () => {
      const dialog = el("dialog", undefined, "article-preview");
      const close = action("Sluiten", () => dialog.close(), "secondary");
      const {title,meta,cover} = agenda.preview();
      const article = el("article",undefined,"reading");
      article.append(el("h1", title || "Nieuwe activiteit"), el("p", meta,"meta"));
      if (cover) article.append(agenda.image(cover,""));
      article.append(...read().map(b => displayBlock(b,false)));
      dialog.append(close,article);
      dialog.onclose = () => dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
    },"secondary"));
  }
  return async () => {
    const blocks = structuredClone(read());
    for (const b of blocks) {
      const item = pending.get(b.src);
      if (!item) continue;
      item.url ||= await fileUpload(item.photo,"agenda");
      b.src = item.url;
    }
    return blocks;
  };
}
