# Bijlage D. De keuze voor de verbinding naar buiten

[Hoofdstuk 9](09-verbinding-naar-buiten.md) beschrijft de gekozen opzet: een tunnel van Cloudflare, met een eigen domein voor de
tunnel. Deze bijlage geeft de afweging.

## D1. Cloudflare: waarom, en waar op te letten

Waar rekening mee te houden is:

- **Cloudflare is een Amerikaans bedrijf.** Alle aanroepen van de API lopen erdoorheen. De site zelf
  (de bestanden op de hosting) niet.
- **Het nieuwe domein moet elk jaar verlengd worden.** Verloopt het, dan werkt `api` niet meer. Het
  staat daarom op naam van de HKH, niet van de ontwikkelaar.
- **Nog niet geprobeerd.** Volgens de documentatie van Cloudflare zit het aannemen van een adres van
  een ander domein in het gratis pakket, tot honderd adressen, en kan er een tunnel achter hangen.
  Of het samen zo werkt, moet een proef uitwijzen.

Waarom Cloudflare: de tunnel is daar een product dat al jaren door veel sites wordt gebruikt, het
is gratis en het vraagt geen onderhoud. Europese diensten die hetzelfde doen, zijn er nauwelijks.

## D2. Een Europese optie: NetBird

NetBird is een Duits bedrijf met een dienst die hetzelfde doet. Er is geen extra domein voor nodig:
alleen de verwijzing voor `api`.

De functie is nog in beta. Hij bestaat sinds februari 2026, en er zijn nog weinig ervaringen van
anderen te vinden. Daarom is het nu niet de keuze. Het blijft een optie om later te proberen:
overstappen is de regel `api` aanpassen en een andere tunnel starten, zonder dat de site of
`hkh-server` verandert.

## D3. Andere Europese diensten

Er is gezocht naar andere Europese diensten die hetzelfde doen. Een volwassen dienst is niet
gevonden. Wat er is, is gemaakt voor ontwikkelaars die tijdelijk iets willen laten zien, niet voor
een site die dag en nacht bereikbaar moet zijn. De reden: weinig organisaties hebben een tunnel
nodig, en Cloudflare geeft hem gratis weg. Wie het zonder Amerikaans bedrijf wil, huurt meestal zelf
een kleine server in Europa als doorgeefluik; dat is hier afgevallen vanwege het onderhoud.

## D4. Afgevallen

| Mogelijkheid | Waarom niet |
|---|---|
| De hele domeinnaam bij Cloudflare onderbrengen | de HKH houdt het beheer van de domeinnaam liever waar het is |
| De API op een heel ander domein | bezoekers zouden een vreemd adres zien, en cookies gaan dan niet mee |
| Een domein van de ontwikkelaar onder de tunnel | de HKH moet niet van de ontwikkelaar afhangen |
| Een huurserver als doorgeefluik | een tweede server om te onderhouden en te beveiligen |
| Een poort openzetten bij de HKH | het netwerk van de HKH komt dan aan internet te hangen |
| Alles onder `www`, met `/api` naar de server | al het verkeer van de site zou dan via Cloudflare moeten |

---

[Terug naar het overzicht](README.md)
