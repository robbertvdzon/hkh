const strip = document.querySelector("[data-photos]");
const photos = [...new Set(JSON.parse(strip.dataset.photos))];
for (let n = photos.length - 1; n > 0; n--) {
  const i = Math.floor(Math.random() * (n + 1));
  [photos[i], photos[n]] = [photos[n], photos[i]];
}
strip.querySelectorAll("img").forEach((img, i) => {
  img.src = photos[i].src;
  img.alt = photos[i].alt;
  img.style.objectPosition = "center " + photos[i].focus;
});
