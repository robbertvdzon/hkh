// Set the HTTPS origin of the API here when copying the site to an external host.
const hkhApiOrigin = "";
function apiUrl(path) {
  return new URL(path, hkhApiOrigin || location.origin).href;
}
if (location.pathname === "/" && location.hash.startsWith("#/objecten/")) {
  location.replace("/archief/" + location.hash);
}

let accountCheck = 0;
async function updateAccountLink() {
  const check = ++accountCheck;
  const link = document.querySelector(".account-link");
  if (link)
    link.textContent = sessionStorage.getItem("archief-account")
      ? "Mijn account"
      : "Inloggen";
  const links = document.querySelectorAll("[data-staff-link]");
  for (const item of links) item.hidden = true;
  const token = sessionStorage.getItem("archief-account");
  if (!links.length || !token) return;
  try {
    const response = await fetch(apiUrl("/api/redactie/onderzoek/toegang"), {
      headers: {Authorization: "Bearer " + token}, cache: "no-store",
    });
    if (response.ok && (await response.json()).isStaff && check === accountCheck && token === sessionStorage.getItem("archief-account")) {
      for (const item of links) item.hidden = false;
    }
  } catch { /* The public archive also works when membership cannot be checked. */ }
}
window.addEventListener("pageshow", updateAccountLink);
document.addEventListener("visibilitychange", () => { if (!document.hidden) updateAccountLink(); });
