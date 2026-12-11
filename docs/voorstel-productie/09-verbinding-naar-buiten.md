# 9. Verbinding naar buiten

De API op de Windows-server moet van buiten te bereiken zijn, voor bezoekers en voor de redactie
thuis. Het adres wordt `api.historischekringheemskerk.nl`.

## Gekozen: een tunnel van Cloudflare

Op de server draait de tunnel als container. Die belt zelf naar Cloudflare; er gaat bij de HKH geen
poort open. Cloudflare neemt de aanroepen van buiten aan en geeft ze door de tunnel door.

De domeinnaam van de HKH blijft waar hij is. Zo wordt het ingericht:

1. **Een nieuw domein: `historischekringheemskerk-api.nl`.** De HKH vraagt dit aan en zet het bij
   Cloudflare. De tunnel hangt aan dit domein. Het kost ongeveer tien euro per jaar.
2. **`api.historischekringheemskerk.nl` verwijst daarnaartoe.** In het beheer van de domeinnaam van
   de HKH (DirectAdmin) komt een verwijzing voor `api` bij, met een controleregel waarmee wordt
   aangetoond dat het domein van de HKH is.
3. **Cloudflare neemt het adres `api.historischekringheemskerk.nl` aan** en stuurt het verkeer door
   de tunnel naar `hkh-server`.

De site en het beheer gebruiken alleen `api.historischekringheemskerk.nl`. Het nieuwe domein is de
kapstok waar de tunnel aan hangt; bezoekers krijgen het niet te zien. De website, de mail en alle
bestaande regels van de domeinnaam blijven zoals ze zijn.

Waarom Cloudflare, waar rekening mee te houden is, en welke andere mogelijkheden zijn bekeken
(waaronder het Duitse NetBird), staat in [bijlage D](bijlage-d-verbinding.md).

## Wat dit voor de site betekent

De site (`www`) en de API (`api`) zijn voor de browser twee adressen. De server moet daarom
toestaan dat pagina's van de site hem aanroepen (CORS). Dat is één instelling, en de site is er al
op gebouwd: `assets/api-config.js` zegt waar de API staat, en de server heeft een instelling voor
de adressen die hem mogen aanroepen. Inloggen gaat met een code die bij elke aanroep meegaat.

Omdat beide adressen onder hetzelfde domein vallen, stuurt de browser ook cookies mee. Het herkennen
van een bezoeker die niet is ingelogd, blijft daardoor werken.

---

[Terug naar het overzicht](README.md)
