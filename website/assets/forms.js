const receipt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
  b.toString(16).padStart(2, "0"),
).join("");
const form = document.querySelector("form[data-kind]");
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button"),
    status = form.querySelector("output");
  button.disabled = true;
  status.textContent = "Uw formulier wordt verstuurd…";
  const data = Object.fromEntries(new FormData(form));
  Object.assign(data, {
    receipt,
    kind: form.dataset.kind,
    slug: form.dataset.slug,
  });
  if (data.kind === "afmelden") data.token = location.hash.slice(1);
  try {
    const response = await fetch(apiUrl("/api/redactie/formulieren"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Versturen is niet gelukt.");
    status.textContent = result.message;
    if (data.kind === "inschrijving") window.dispatchEvent(new Event("hkh-inschrijving"));
    if (result.cancel) {
      const link = document.createElement("a");
      link.href = "/afmelden/#" + result.cancel;
      link.textContent = "Bewaar deze persoonlijke afmeldlink";
      status.append(" ", link);
    }
    form
      .querySelectorAll("input,textarea")
      .forEach((input) => (input.disabled = true));
  } catch (error) {
    status.textContent =
      error instanceof SyntaxError || error instanceof TypeError
        ? "Versturen lukt nu niet. Probeer het later opnieuw."
        : error.message;
    button.disabled = false;
  }
});
