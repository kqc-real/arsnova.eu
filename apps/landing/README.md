# arsnova.eu – Landing

> **Produktion:** Die App liegt unter **https://arsnova.eu**. Die getrennte
> Marketing- und Informationsseite wird über GitHub Pages unter
> **https://info.arsnova.eu/** ausgeliefert.

Marketing- und Informationsseite für arsnova.eu. Astro 7 + Tailwind 4 (`@tailwindcss/postcss`), SEO-optimiert, für GitHub Pages oder beliebigen Static Host.

**Node.js:** Astro 7 selbst braucht **Node ≥ 22.12**; da Landing-Build und `dev:landing` aus dem Repo-Root laufen und `npm ci` dort mit `engine-strict` die Root-`engines` erzwingt, gilt praktisch **Node ≥ 22.22.1** (oder Node 24). CI und `.nvmrc` nutzen Node 24 LTS.

## Sprachen (i18n)

Die Landingpage ist fünfsprachig (`de`, `en`, `fr`, `it`, `es`), analog zur App:

| Locale            | URL                         |
| ----------------- | --------------------------- |
| Deutsch (Default) | https://info.arsnova.eu/de/ |
| English           | https://info.arsnova.eu/en/ |
| Français          | https://info.arsnova.eu/fr/ |
| Italiano          | https://info.arsnova.eu/it/ |
| Español           | https://info.arsnova.eu/es/ |

- `/` leitet auf `/de/` weiter und behält dabei Legacy-Hashes (`/#schaetzfrage` → `/de/#schaetzfrage`).
- Texte liegen in typisierten Dictionaries unter `src/i18n/` (`de.ts` … `es.ts`); fehlende Keys werfen beim Import einen Build-Fehler.
- Abschnitte nutzen **kanonische Anker** (`#workflow`, `#features`, `#leaderboard`, `#host-pairing`, `#numeric-estimate`, `#confidence`, `#qa-wall`, `#moderation-compass`, …). Alte deutsche Hashes (`#schaetzfrage`, `#ablauf`, `#rangliste`, `#moderationskompass`, …) bleiben als Alias-IDs gültig.
- **Kopfnavigation** (Desktop und Mobil, Issue #198): Ablauf → Funktionen → Barrierefreiheit → Vertrauen → Vergleich → FAQ, plus CTA „Jetzt ausprobieren“ (`#start`). Schätzfrage, Selbsteinschätzung, Q&A und Moderationskompass bleiben als Spotlight-Abschnitte mit Deep Links erreichbar, stehen aber nicht in der Hauptnavigation.
- **Abschnittsreihenfolge:** Hero → Workflow → Features → Leaderboard-Spotlight (Preset Spielerisch) → Host-Pairing-Spotlight → strukturierte Fragetypen → Estimate-/Confidence-/Q&A-/Kompass-Spotlights → Accessibility → Trust → Comparison → FAQ → CTA.
- **Zwei getrennte Mobil-Claims:** **Zuerst fürs Smartphone** umfasst Quiz-Erstellung in allen Frageformaten und die Host-Ansicht (ADR-0014 / Story 2.8): Hero (Karte 1 und Lead), Ablauf-Schritt 01, erstes Feature, strukturierte Fragetypen, Vergleichspunkt zur mobilen Moderation, eigene FAQ und Meta/JSON-LD. **Host-Pairing** (`#host-pairing`) bleibt der Zwei-Geräte-Claim (Beamer am Laptop, Steuerung vom Handy) und wird damit nicht vermischt.
- **Markenversprechen:** Der lokalisierte Hero trägt »Verstehen, was deine Gruppe bewegt.« als H1. Kurze Seitentitel, Meta- und JSON-LD-Beschreibungen, Q&A-Spotlight, FAQ und Vergleich erläutern dieselbe Positionierung: sprachliche und semantische Textanalyse mit Originalbelegen sowie Moderationskompass. Die Aussage zur Textanalyse auf eigener Infrastruktur betrifft die selbst betreibbaren Analysedienste, nicht externe KI-Workflows beim Quiz-Import.
- App-CTAs verlinken immer locale-sicher auf `https://arsnova.eu/{locale}/` (`appHomeUrl`).
- **Impressum** und **Datenschutz** liegen auf Deutsch unter `/impressum/` und `/datenschutz/`. Alle vier übersetzten Homepages verlinken auf ihre eigenen Fassungen unter `/{locale}/impressum/` und `/{locale}/datenschutz/` für `en`, `fr`, `es` und `it`. Die Landing-Rechtstexte beschreiben das GitHub-Pages-Hosting und bleiben von den Rechtstexten der Live-App getrennt.

Prüfungen:

```bash
npm run build -w @arsnova/landing
npm run test:i18n -w @arsnova/landing
```

## Entwicklung

```bash
# Aus Repo-Root
npm run dev:landing
```

Öffnen: [http://localhost:4321](http://localhost:4321) (Root leitet nach `/de/`)

## Build

```bash
PUBLIC_SITE_URL=https://info.arsnova.eu/ \
PUBLIC_APP_URL_V3=https://arsnova.eu \
BASE_PATH=/ \
npm run build:landing
```

Output: `apps/landing/dist/` mit `/de/`, `/en/`, `/fr/`, `/it/`, `/es/`.

Der Build übernimmt das HTTPS-Ziel der App-Links und die Textmarke aus
`PUBLIC_FRONTEND_URL`. Für GitHub Pages kann der Wert als gleichnamige
Repository-Variable gesetzt werden. `PUBLIC_APP_URL_V3` hat Vorrang, falls für
die Landingpage ein abweichendes App-Ziel gewünscht ist. `PUBLIC_SITE_URL`
gibt die Adresse der Landingpage selbst an.

## GitHub Pages

1. **Repo-Einstellung:** Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. **Vor einem Root-Build oder Merge:** GitHub-Domain-Verifikation,
   DNS-CNAME, Custom Domain, Zertifikat und **Enforce HTTPS** vollständig
   aktivieren und die Weiterleitung der bisherigen Projekt-URL prüfen.
3. Erst danach die Konfiguration mit `PUBLIC_SITE_URL=https://info.arsnova.eu/`
   und `BASE_PATH=/` nach `main` mergen. Beim Push baut und deployt
   `.github/workflows/deploy-landing.yml` die Landing; ein Preflight bricht
   ab, falls die Cutover-Voraussetzungen nicht mehr erfüllt sind.

Der Cutover ist seit dem 27. Juli 2026 vollständig aktiv:
`info.arsnova.eu` ist als Pages-Custom-Domain verifiziert, CNAME und
HTTPS-Zertifikat sind aktiv, HTTPS wird erzwungen und
`https://kqc-real.github.io/arsnova.eu/` leitet mit `301` auf die Custom Domain
weiter.

**Hinweis:** Du brauchst Schreibrechte auf das Repo und die Berechtigung, Pages auf „GitHub Actions“ umzustellen. Der Workflow selbst liegt im Repo; nach dem Push und nach Aktivierung von Pages läuft alles automatisch.

Die vollständige Aktivierungs-, DNS-, HTTPS- und Rollback-Reihenfolge steht im
[GitHub-Pages-Runbook](../../docs/operations/LANDING-GITHUB-PAGES-RUNBOOK.md).

Da über einen eigenen GitHub-Actions-Workflow veröffentlicht wird, ist keine
`CNAME`-Datei im Artifact oder Repository erforderlich; GitHub ignoriert eine
solche Datei bei diesem Veröffentlichungsweg. Die Domain-Zuordnung erfolgt in
den Pages-Einstellungen.

## SEO

- Lokalisiertes `<html lang>`, Title/Description, Open Graph, Twitter Cards
- `hreflang` auf lokalisierten Homepages für alle fünf Locales plus `x-default` → `/de/` (nicht auf Legal-Seiten)
- Canonical pro Sprachfassung (nicht alle auf DE)
- JSON-LD `WebSite` / `WebApplication` mit `inLanguage`
- Sitemap unter `/sitemap.xml` enthält alle Locale-Homes und die Rechtstexte in allen fünf Sprachen
- `robots.txt` unter `/robots.txt`

Für Builds auf GitHub Pages setzt der Workflow `PUBLIC_SITE_URL=https://info.arsnova.eu/` und `BASE_PATH=/`. Dadurch verweisen Canonical, Open Graph, Sitemap und `robots.txt` auf die Landing-Domain. App-CTAs und das JSON-LD-Objekt `WebApplication` verwenden dagegen weiterhin `https://arsnova.eu/{locale}/`.

## Impressum & Datenschutz (DSGVO)

Die Seiten `/impressum/` und `/datenschutz/` sowie ihre englischen, französischen, spanischen und italienischen Fassungen unter `/en/`, `/fr/`, `/es/` und `/it/` beziehen sich auf die getrennte Landing. Anbieter, Anschrift, E-Mail und Hosting-Angaben werden in **`src/config/legal.ts`** gepflegt. Inhaltliche Änderungen in allen fünf Sprachfassungen nachführen; die Übersetzungen ergänzen keine eigenen Zusagen oder Fristen. Die App-Rechtstexte liegen separat unter `apps/frontend/src/assets/legal/` und beschreiben den Betrieb der Live-Anwendung.

## OG-Bild

Für Social-Sharing wird `/og.png` erwartet. Bild (z. B. 1200×630 px) nach `apps/landing/public/og.png` legen. Ohne Datei zeigen Soziale Netzwerke ggf. kein Vorschaubild.
