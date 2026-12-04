// The stored article remains a sequence of typed blocks. Volunteers edit it as one document.
function articleEditor(parent, original) {
  const toolbar = el("div", undefined, "article-toolbar");
  const paper = el("div", undefined, "article-paper");
  paper.contentEditable = "true";
  paper.spellcheck = true;
  paper.setAttribute("role", "textbox");
  paper.setAttribute("aria-multiline", "true");
  paper.setAttribute("aria-label", "Artikeltekst");
  const attachments = new Map();
  function attachment(block, type, label) {
    const node = el("span", label, "article-attachment");
    node.contentEditable = "false";
    const key = String(attachments.size);
    node.dataset.attachment = key;
    attachments.set(key, { block, type });
    return node;
  }
  for (const block of original) {
    if (block.kind === "text" || block.kind === "heading") {
      const paragraph = el(block.kind === "heading" ? "h2" : "p", block.text);
      if (block.links?.length)
        paragraph.append(
          attachment(
            block,
            "links",
            block.links
              .map((link) => "Link · " + (link.title || link.href))
              .join("   "),
          ),
        );
      paper.append(paragraph);
    } else {
      const paragraph = el("p");
      const label = {
        image:
          "Afbeelding · " + (block.alt || block.caption || "Bestaande foto"),
        list: (block.items || []).map((text) => "• " + text).join("\n"),
        document: "Document · " + block.text,
      };
      paragraph.append(
        attachment(block, "block", label[block.kind] || "Bestaand onderdeel"),
      );
      paper.append(paragraph);
    }
  }
  if (
    !paper.lastChild ||
    paper.lastChild.lastChild?.contentEditable === "false"
  ) {
    const line = el("p");
    line.append(el("br"));
    paper.append(line);
  }
  for (const [label, tag] of [
    ["Gewone tekst", "p"],
    ["Tussenkop", "h2"],
  ]) {
    const control = el("button", label, "secondary");
    control.type = "button";
    control.onmousedown = (event) => event.preventDefault();
    control.onclick = () => {
      paper.focus();
      document.execCommand("formatBlock", false, tag);
    };
    toolbar.append(control);
  }
  const insertText = (event, text) => {
    event.preventDefault();
    if (text)
      document.execCommand("insertText", false, text.replace(/\r\n?/g, "\n"));
  };
  paper.onpaste = (event) =>
    insertText(event, event.clipboardData?.getData("text/plain"));
  paper.ondrop = (event) => event.preventDefault();
  parent.append(
    el("h2", "Artikeltekst"),
    el(
      "p",
      "Schrijf of plak hier de hele tekst. Met Enter begint u een nieuwe alinea.",
      "hint",
    ),
    toolbar,
    paper,
  );
  let dirty = false;
  paper.oninput = () => {
    dirty = true;
  };
  return () => {
    if (!dirty) return original;
    const blocks = [];
    let text = "",
      kind = "text",
      links;
    const flush = () => {
      if (text.trim() || links)
        blocks.push({ kind, text: text.trim(), ...(links ? { links } : {}) });
      text = "";
      links = undefined;
    };
    const visit = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const item = attachments.get(node.dataset.attachment);
      if (item) {
        if (item.type === "links")
          links = (links || []).concat(item.block.links);
        else {
          flush();
          blocks.push(item.block);
        }
        return;
      }
      if (node.tagName === "BR") {
        text += "\n";
        return;
      }
      const boundary = ["DIV", "P", "H2", "LI"].includes(node.tagName);
      const previous = kind;
      if (boundary) {
        flush();
        kind = node.tagName === "H2" ? "heading" : "text";
      }
      node.childNodes.forEach(visit);
      if (boundary) {
        flush();
        kind = previous;
      }
    };
    paper.childNodes.forEach(visit);
    flush();
    return blocks;
  };
}
