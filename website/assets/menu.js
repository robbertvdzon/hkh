const menuToggle = document.querySelector(".menu-toggle");
const siteHeader = menuToggle.closest("header");
menuToggle.hidden = false;
function toggleMenu(open) {
  menuToggle.setAttribute("aria-expanded", String(open));
  siteHeader.classList.toggle("menu-open", open);
}
menuToggle.addEventListener("click", () => toggleMenu(menuToggle.getAttribute("aria-expanded") !== "true"));
siteHeader.addEventListener("keydown", event => {
  if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
    toggleMenu(false);
    menuToggle.focus();
  }
});
siteHeader.classList.add("collapsible");
