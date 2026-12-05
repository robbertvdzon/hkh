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
  if (!r.ok)
    throw Error(
      "Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
    );
  return await r.json();
}

function startArchiveQuestion(question) {
  return request("/api/ai-search/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, quickFirst: true }),
  });
}
