// Set the HTTPS origin of the API here when copying the site to an external host.
const hkhApiOrigin = "";
function apiUrl(path) {
  return new URL(path, hkhApiOrigin || location.origin).href;
}
if (location.pathname === "/" && /^#\/(objecten|gedeeld)\//.test(location.hash)) {
  location.replace("/archief/" + location.hash);
}

let accountCheck = 0;
async function updateAccountLink() {
  await sharedSessionReady;
  for (const link of document.querySelectorAll("[data-admin-link]")) link.href = apiUrl("/admin/");
  const check = ++accountCheck;
  const link = document.querySelector(".account-link");
  if (link)
    link.textContent = sessionStorage.getItem("archief-account")
      ? "Mijn account"
      : "Inloggen";
  const links = document.querySelectorAll("[data-staff-link],[data-editor-link]");
  for (const item of links) item.hidden = true;
  const token = sessionStorage.getItem("archief-account");
  if (!links.length || !token) return;
  try {
    const response = await fetch(apiUrl("/api/redactie/account"), {
      headers: {Authorization: "Bearer " + token}, cache: "no-store",
    });
    if (response.ok) {
      const account = await response.json();
      if (check !== accountCheck || token !== sessionStorage.getItem("archief-account")) return;
      for (const item of links) item.hidden = item.hasAttribute("data-staff-link") ? !account.isStaff : !account.sections.some(s => s !== "onderzoek");
    }
  } catch { /* The public archive also works when membership cannot be checked. */ }
}
window.addEventListener("hkh-account", updateAccountLink);
window.addEventListener("pageshow", updateAccountLink);
document.addEventListener("visibilitychange", () => { if (!document.hidden) updateAccountLink(); });
