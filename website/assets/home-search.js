const homeSearch = document.querySelector("#home-search");
const questionField = document.querySelector("#home-question");
const submitQuestion = homeSearch.querySelector("button[type=submit]");
const homeStatus = homeSearch.querySelector("output");

homeSearch.onsubmit = async (event) => {
  event.preventDefault();
  if (submitQuestion.disabled) return;
  const question = questionField.value.trim();
  if (question.length < 3) {
    questionField.setCustomValidity("Schrijf een vraag van ten minste drie tekens.");
    questionField.reportValidity();
    return;
  }
  submitQuestion.disabled = true;
  homeStatus.textContent = "Uw archiefonderzoek wordt gestart…";
  try {
    const choice = answerChoice.value;
    const session = await startArchiveQuestion(question, choice);
    location.assign("/archief/#onderzoek=" + encodeURIComponent(session.id) + (choice === "ask" ? "&artikelkeuze" : ""));
  } catch (error) {
    homeStatus.textContent = error.message;
    submitQuestion.disabled = false;
  }
};
questionField.oninput = () => questionField.setCustomValidity("");
window.addEventListener("pageshow", () => {
  submitQuestion.disabled = false;
  homeStatus.textContent = "";
});
