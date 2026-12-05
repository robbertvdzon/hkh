# HKH-website

De publieke site bestaat uit gewone HTML-bestanden, CSS, JavaScript en lokale media. De webserver heeft alleen leestoegang tot de publicatiemap. De redactie-API gebruikt de database van de betreffende omgeving en de Kotlin-API voor de bestaande Google-sessies. Het archief en de AI gebruiken dezelfde Kotlin-API als de bestaande HKH-app.

De branch `feature/html-website` bouwt de twee containers en werkt uitsluitend de imageversies in `deploy/overlays/html-acceptance` bij. De ArgoCD-Application voor acceptatie staat in de infrastructuurrepository. Op `main` bouwt de reguliere releaseworkflow de website en de redactie-API bij wijzigingen onder `website/`. Argo CD publiceert de vastgelegde images uit `deploy/overlays/openshift` op productie.

## Publiceren

Een concept staat alleen in de database. Bij publiceren worden HTML en media in een nieuwe map geschreven. Daarna wisselt de webserver in één stap naar die editie. De redactie kan een item weer terugzetten naar concept. In de eerste minuut na middernacht wordt de agenda opnieuw opgebouwd. Tijdzone: Europe/Amsterdam.

Een hoofdbeheerder kan in het beheer de gepubliceerde website als ZIP downloaden. Pak het ZIP-bestand uit aan de wortel van de webserver. Voor externe hosting moeten het HTTPS-adres in `assets/api-config.js`, de toegestane website-origin voor de Kotlin-API en het publieke formulierendpoint, en de Google-loginorigin worden ingesteld. Voor de demo staat alles op OpenShift.

## Inhoud opnieuw ophalen

Vanuit de repositoryroot:

1. `dart website/tools/export_existing.dart > website/content/archive.json` migreert de eerder overgenomen teksten.
2. `python website/tools/import_current.py` haalt nieuws en agenda op via de publieke WordPress-API’s (vereist beautifulsoup4).
3. `python website/tools/media.py` kopieert foto's en documenten en optimaliseert foto's.
4. Met de pakketten uit `website/requirements.txt` genereert `python website/render.py /tmp/hkh-public` een lokale versie. Open deze via een gewone webserver.

De eerste beheerwijziging verhoogt de versie van een item. De migratie werkt vervolgens alleen de oorspronkelijke, ongewijzigde importitems bij. Accounts, aanvragen, concepten en persoonlijke AI-vragen komen niet in de website-export.

Op dit cluster vereist een nieuw local-path-volume een SELinux-label op uitsluitend de nieuw aangemaakte volumemap: type `container_file_t`, met het MCS-level van de namespace. De bestaande claim `website-publicaties` is hiervoor ingericht. De website en de redactie draaien als de standaard onbevoorrechte OpenShift-gebruiker.

## Testen

`website/test_editorial.py` test met een wegwerp-PostgreSQL op localhost de scheiding van rollen, versieconflicten, publiceren, wachtlijsten en afmelden. Stel de drie `HKH_DATABASE_*`-variabelen en een tijdelijke `HKH_WEB_DATA` in en voer eerst `python website/cms.py` uit om de testdatabase te initialiseren.
