// Set the HTTPS origin of the API here when copying the site to an external host.
const hkhApiOrigin = "";
function apiUrl(path) {
  return new URL(path, hkhApiOrigin || location.origin).href;
}
if (location.pathname === "/" && location.hash.startsWith("#/objecten/")) {
  location.replace("/archief/" + location.hash);
}

function updateAccountLink() {
  const link = document.querySelector(".account-link");
  if (link)
    link.textContent = sessionStorage.getItem("archief-account")
      ? "Mijn account"
      : "Inloggen";
}
window.addEventListener("pageshow", updateAccountLink);
