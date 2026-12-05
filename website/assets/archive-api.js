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

const answerChoice = document.querySelector("#answer-choice");
const saveChoice = document.querySelector(".save-choice");
const choiceStatus = document.querySelector(".choice-status");
const preferenceKey = "hkh-antwoordkeuze";

function preferredAnswer() {
  try {
    const value = localStorage.getItem(preferenceKey);
    if (value === "short" || value === "article") return value;
  } catch {}
  return "ask";
}

function rememberAnswer(choice) {
  try {
    if (choice === "ask") localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey, choice);
    return true;
  } catch { return false; }
}

function resetAnswerChoice() {
  answerChoice.value = preferredAnswer();
  saveChoice.hidden = true;
  choiceStatus.textContent = "";
}
resetAnswerChoice();
window.addEventListener("pageshow", resetAnswerChoice);
answerChoice.onchange = () => {
  saveChoice.hidden = answerChoice.value === preferredAnswer();
  choiceStatus.textContent = "";
};
saveChoice.onclick = () => {
  const saved = rememberAnswer(answerChoice.value);
  saveChoice.hidden = saved;
  choiceStatus.textContent = saved ? "Standaardkeuze opgeslagen op dit apparaat." : "Opslaan op dit apparaat is niet gelukt.";
};

function startArchiveQuestion(question, choice) {
  return request("/api/ai-search/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, quickFirst: true, includeArticle: choice === "article" }),
  });
}
