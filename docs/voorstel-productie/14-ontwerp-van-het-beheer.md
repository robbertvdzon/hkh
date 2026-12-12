# 14. Ontwerp van het beheer

Dit is het ontwerp van de schermen van het beheer: wat een redacteur en de technisch beheerder te
zien krijgen. Het gaat niet over de website zelf.

Het ontwerp is nieuw opgezet. De onderdelen komen uit wat het proefmodel kan, maar de indeling, de
navigatie en de werkwijze zijn opnieuw bedacht. Het is een klikbaar voorbeeld, geen werkend
beheer: alle gegevens zijn verzonnen en de knoppen doen niets.

**Openen:** [ux/beheer.html](ux/beheer.html) in een browser. Links staat het menu; bovenaan een
balk waarmee te wisselen is tussen productie en test, en tussen redacteur en technisch beheerder.

## De opzet

- **Eén beheer, twee delen.** Het menu heeft een functioneel en een technisch deel. Een redacteur
  ziet alleen het functionele deel, en daarvan alleen de onderdelen waar hij rechten voor heeft.
- **Altijd zichtbaar in welke omgeving je zit.** Productie heeft een groene rand en het woord
  "Productie"; test een gele rand en het woord "Test".
- **Opslaan is niet publiceren.** Wat een redacteur opslaat, is een concept. Op de site komt het
  pas via het scherm Publiceren, waar alles wat klaarstaat bij elkaar staat.
- **Gemaakt voor mensen die het af en toe doen.** Grote letters, grote knoppen, gewone woorden, en
  bij elke handeling staat wat er gaat gebeuren.

## De schermen van het functionele deel

| Scherm | Wat je er doet |
|---|---|
| Start | zien wat er open staat: niet-gepubliceerde wijzigingen, nieuwe inschrijvingen, berichten |
| Homepage | de tekst, de hoofdfoto en de praktische informatie van de voorpagina |
| Nieuws | de lijst met berichten; een bericht schrijven of aanpassen |
| Agenda | de lijst met activiteiten; een activiteit maken, met of zonder inschrijven |
| Inschrijvingen | per activiteit de deelnemers, de wachtlijst en wie zich heeft afgemeld |
| Pagina's | de vaste pagina's van de site |
| Foto's en documenten | uploaden, en zien waar een foto wordt gebruikt |
| Berichten | wat via de formulieren binnenkomt: contact en aanmeldingen als lid |
| Publiceren | alles wat klaarstaat met één knop op de site zetten; wat eerder is gepubliceerd |
| Redacteuren | wie mag inloggen en wat ieder mag |

## De schermen van het technische deel

| Scherm | Wat je er doet |
|---|---|
| Status | alles wat draait in één oogopslag, en wat aandacht vraagt |
| Bijwerken | per container de versie; bijwerken of terugzetten ([hoofdstuk 4](04-windows-server.md)) |
| Naar de hosting | de site opnieuw sturen; een grote update met onderhoudsmelding en inplannen ([hoofdstuk 6](06-08-publiceren-en-omgevingen.md)) |
| Archief | het inlezen uit de bestanden van ZCBS, en de stukken die nog niet gepubliceerd zijn ([hoofdstuk 5](05-hkh-server.md)) |
| Zoeken met AI | de inlog en de limiet van het abonnement, gestelde vragen, instellingen ([hoofdstuk 10](10-zoeken-met-ai.md)) |
| hkh-workflow | doorlopen, inlogpogingen, logregels, opdrachten op afstand, bestanden opvragen |
| Logboek | gebeurtenissen, aanroepen van de server en handelingen in het beheer |
| Back-up | de laatste back-ups, de kopie buiten het gebouw, terugzetten |
| Test vullen | test vullen met een kopie van productie; alleen in het beheer van test ([hoofdstuk 7](06-08-publiceren-en-omgevingen.md)) |

## Een paar schermen

Start:

![Het startscherm van het beheer, met wat er open staat](ux/scherm-start.png)

Een activiteit bewerken, met de instellingen voor inschrijven ernaast:

![Het scherm om een activiteit te bewerken](ux/scherm-agenda-bewerken.png)

Publiceren:

![Het scherm Publiceren, met wat klaarstaat](ux/scherm-publiceren.png)

Bijwerken van de containers:

![Het scherm Bijwerken, met per container de versie](ux/scherm-bijwerken.png)

De site naar de hosting sturen:

![Het scherm Naar de hosting, met de grote update](ux/scherm-hosting.png)

hkh-workflow volgen:

![Het scherm hkh-workflow, met de doorlopen](ux/scherm-workflow.png)

## Wat nog niet is uitgewerkt

- het inlogscherm, en wat iemand ziet die geen rechten heeft;
- de schermen op een telefoon; het ontwerp past zich aan, maar is alleen op een breed scherm bekeken;
- foutmeldingen, bijvoorbeeld als de server niet bereikbaar is;
- de editor voor de tekst van een bericht: hier staat alleen een eenvoudige knoppenbalk;
- of de indeling klopt met hoe de redactie werkt. Dat moet met de redactie worden doorgenomen.

---

[Terug naar het overzicht](README.md)
