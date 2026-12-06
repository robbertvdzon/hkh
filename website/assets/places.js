const availability = document.querySelector("[data-places]");
async function refreshPlaces() {
  const link = document.querySelector("[data-register]");
  const registration = document.querySelector('form[data-kind="inschrijving"]');
  try {
    const response = await fetch(apiUrl("/api/redactie/agenda/" + encodeURIComponent(availability.dataset.places) + "/plaatsen"), {cache:"no-store"});
    if (!response.ok) throw Error();
    const {open, remaining, registered} = await response.json();
    let message = registered + (registered === 1 ? " persoon ingeschreven. " : " personen ingeschreven. ");
    if (remaining === null) message += "Er is geen maximumaantal deelnemers.";
    else if (!remaining) message += "De activiteit is vol. U kunt zich aanmelden voor de wachtlijst.";
    else message += remaining === 1 ? "Nog 1 plaats vrij." : "Nog " + remaining + " plaatsen vrij.";
    availability.textContent = open ? message : "Inschrijven is gesloten.";
    if (link) {
      link.hidden = !open;
      link.textContent = remaining === 0 ? "Aanmelden voor de wachtlijst" : "Inschrijven";
    }
    if (registration && !registration.querySelector("output").textContent) {
      registration.hidden = !open;
      registration.querySelector("button").textContent = remaining === 0 ? "Aanmelden voor de wachtlijst" : "Inschrijving versturen";
    }
  } catch {
    availability.textContent = "Het actuele aantal vrije plaatsen is tijdelijk niet beschikbaar.";
  }
}
window.addEventListener("pageshow", refreshPlaces);
window.addEventListener("hkh-inschrijving", refreshPlaces);
