# 3. De hosting

Op de hosting komen zes subdomeinen bij, elk met een eigen map: drie voor de site en drie voor het
beheer.

| Adres | Map | Inhoud | Wie schrijft erin |
|---|---|---|---|
| `www` | hoofdmap | nu WordPress en ZCBS | niemand van ons, tot de wissel |
| `new` | eigen map | de nieuwe site, met de echte inhoud | hkh-server productie |
| `new-admin` | eigen map | het beheer van productie | hkh-server productie |
| `test` | eigen map | de testsite | hkh-server test |
| `test-admin` | eigen map | het beheer van test | hkh-server test |
| `dev` | eigen map | proefinhoud tijdens het bouwen | de ontwikkelaar, vanaf de eigen computer |
| `dev-admin` | eigen map | het beheer tijdens het bouwen | de ontwikkelaar, vanaf de eigen computer |

Een subdomein en geen submap, omdat alle links in de site bij de hoofdmap beginnen (`/assets/…`,
`/nieuws/…`). `test` krijgt een wachtwoord via de hosting. Alle subdomeinen zeggen tegen
zoekmachines dat ze niet geïndexeerd mogen worden; voor de site geldt dat tot de wissel, voor het
beheer altijd.

Bij de wissel wordt `new` de site op `www`, en krijgt `new-admin` de naam `admin`.

## Het beheer op een eigen adres

Het beheer staat los van de site, op een eigen subdomein. Dat heeft drie voordelen:

- **De site en het beheer zitten voor de browser in aparte hokjes.** De inlog van een redacteur
  wordt bewaard bij het adres van het beheer. Een fout in een pagina van de site kan daar niet bij.
- **Een extra slot is eenvoudig.** De hosting kan op het hele subdomein van het beheer een
  wachtwoord zetten, vóór het eigen inlogscherm. Dat is een goedkope tweede drempel.
- **Los bij te werken.** Een wijziging aan het beheer raakt de bestanden van de site niet, en
  omgekeerd.

Het beheer heeft twee delen, op hetzelfde adres:

| Deel | Voor wie | Wat |
|---|---|---|
| Functioneel | redacteuren | agenda, nieuws, pagina's, foto's, inschrijvingen en wachtlijsten, publiceren |
| Technisch | de technisch beheerder | het logboek, de containers bijwerken, de site opnieuw naar de hosting sturen, back-up, het archief inlezen, en alles van hkh-workflow: doorlopen, logregels, opdrachten op afstand, bestanden opvragen |

Wie alleen redacteur is, ziet het technische deel niet. Het deel voor hkh-workflow krijgt geen eigen
adres: het is één onderdeel van het technische beheer, voor dezelfde persoon, en een vierde reeks
subdomeinen zou meer beheer geven dan het oplevert.

## Drie ftp-accounts, elk met een eigen map

Elke omgeving krijgt een eigen ftp-account dat alleen in zijn eigen map kan:

| Account | Kan alleen in | Wie gebruikt het |
|---|---|---|
| `new` | de map van productie: `new` en `new-admin` | hkh-server productie |
| `test` | de map van test: `test` en `test-admin` | hkh-server test |
| `dev` | de map van ontwikkelen: `dev` en `dev-admin` | de ontwikkelaar, vanaf de eigen computer |

Zo kan geen omgeving een andere raken. Een fout op test of tijdens het bouwen kan de echte site
niet overschrijven, en geen van de drie accounts kan bij `www` of bij ZCBS.

De hosting zet een ftp-account vast op één map. Omdat elke omgeving twee subdomeinen heeft (de site
en het beheer), krijgt elke omgeving daarom één map met twee mappen erin:

```
new/
  site/      → subdomein new
  admin/     → subdomein new-admin
test/
  site/      → subdomein test
  admin/     → subdomein test-admin
dev/
  site/      → subdomein dev
  admin/     → subdomein dev-admin
```

Nog na te gaan bij de hosting: of een subdomein naar een zelfgekozen map kan wijzen. Kan dat niet,
dan worden het zes accounts, één per subdomein. Voor de opzet maakt dat geen verschil.

**De bestanden van ZCBS** vallen buiten deze drie accounts. Om het archief in te lezen moet
`hkh-server` productie die bestanden kunnen ophalen. Daarvoor gebruikt het een tweede account: het
bestaande account voor ZCBS, waarmee het alleen leest. Een alleen-lezen account kan de hosting niet
maken; dat het bij lezen blijft, zit dus in het programma. Test en ontwikkelen krijgen dit account
niet: zij werken met een kopie van de ingelezen gegevens.

## Een eigen map voor het ontwikkelen

Tijdens het bouwen wordt meteen de echte hosting van de HKH gebruikt, zodat er niets is dat pas bij
de overgang voor het eerst wordt geprobeerd. Daarvoor komt er een derde plek bij, naast `new` en
`test`: een subdomein `dev` met een eigen map.

- **Niemand ziet het zomaar.** Er is geen link naartoe en zoekmachines krijgen te horen dat ze het
  niet mogen opnemen. Een wachtwoord is niet nodig: er staat alleen proefinhoud, en wie het adres
  niet kent, komt er niet.
- **Het eigen ftp-account `dev`,** dat alleen in de map van ontwikkelen kan. De computer van de
  ontwikkelaar krijgt alleen dat account. Een fout tijdens het bouwen
  kan dan `www`, `new`, `test` en ZCBS niet raken.
- **Het archief inlezen** gebeurt uit de bestanden van ZCBS, en daar kan dit account niet bij. Voor
  het ontwikkelen wordt daarom één keer een kopie van die bestanden in de eigen map gezet, of
  lokaal bewaard.

Het wachtwoord van dit account staat alleen in een instellingenbestand op de computer van de
ontwikkelaar, niet in de repository.

## De wissel van `www`

De nieuwe site is geen los startbestand maar honderden bestanden in mappen. De wissel gaat daarom
met een regel in de serverinstelling van de hoofdmap (`.htaccess`):

- alles wat van ZCBS is (cgi-bin en zijn eigen mappen) blijft uit de hoofdmap komen;
- al het andere komt voortaan uit de map van de nieuwe site;
- oude adressen van WordPress worden doorgestuurd naar de nieuwe pagina (de tabel oud → nieuw
  staat al in `docs/website-vernieuwing/03-voorstel-nieuwe-structuur.md`).

Terugdraaien is de oude `.htaccess` terugzetten. WordPress en zijn database blijven onaangeroerd
staan.

**Vooraf uit te zoeken:** de nieuwe site heeft een onderdeel `/archief/`. Als ZCBS op de hosting een
map met dezelfde naam gebruikt, moet het onderdeel van de nieuwe site anders gaan heten. Hiervoor is
een maplijst van de hosting nodig.

---

[Terug naar het overzicht](README.md)
