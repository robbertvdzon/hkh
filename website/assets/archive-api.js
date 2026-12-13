async function request(path, options) {
  const token = sessionStorage.getItem("archief-account");
  const headers = { ...options?.headers };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(apiUrl(path), {
    credentials: "include",
    ...options,
    headers,
  }).catch(() => {
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  });
  if (r.status === 429) throw Error("Het maximum voor deze aanvraag is bereikt. U kunt eerdere antwoorden blijven lezen.");
  if (r.status === 409) throw Error("Dit onderzoek is al gestart of de gekozen optie is niet meer beschikbaar.");
  if (!r.ok)
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  return r.status === 204 ? null : r.json();
}

function startArchiveQuestion(question) {
  return request("/api/ai-search/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, quickFirst: true, includeArticle: true }),
  });
}
