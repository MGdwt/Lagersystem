This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## E-Mail bei Einkaufsfreigaben

Nach einer Freigabe versendet der Next.js-Server eine E-Mail über die
konfigurierten SMTP-Variablen (`PURCHASE_SMTP_*`). Dafür muss der SMTP-Server
und das IT-Bestellung-Absenderkonto in der Laufzeitumgebung des App-Containers
konfiguriert werden. Die App übernimmt InvenTrees SMTP-Einstellungen nicht
automatisch; `Dockerfile` enthält absichtlich keine Zugangsdaten.

Freigabepersonen können unter `/einkauf/einstellungen` die Empfänger der
Freigabe-Mail, optionale Benachrichtigungsempfänger für neue offene Einkäufe
und den Nachrichtentext je Organisation verwalten. Die frühere Co.-KG-
Organisation ist in Osnabrück und Ostenfeld aufgeteilt; bestehende Einkäufe
werden Ostenfeld zugeordnet und die bisherigen E-Mail-Einstellungen für beide
Standorte übernommen. Mehrere E-Mail-Adressen
werden durch Kommas getrennt. Anfangs ist für die Freigabe-Mail pro
Organisation M. Gilich voreingestellt; die Benachrichtigung für offene Einkäufe
ist zunächst deaktiviert, solange keine Empfänger eingetragen sind. Der Betreff
der Freigabe-Mail ist fest, der Nachrichtentext
unterstützt zusätzlich `{order_number}` für die automatisch erzeugte Bestellnummer
im Format `YYYYMM` plus sechsstellige Zufallszahl. Bestehende Einkäufe erhalten
bei der nächsten Datenbankinitialisierung ebenfalls eine Nummer.
Weitere Platzhalter sind `{titel}`, `{menge}`, `{lieferant}`, `{datum}`, `{organisation}`,
`{erfasst_von}`, `{freigegeben_von}`, `{notizen}` und `{kostenstelle}`. SMTP-Werte gehören in die
Server-/Compose-Umgebung, nicht in den Quellcode oder ins Image. Bei einem
Versandfehler bleibt die Entscheidung gespeichert; die Freigabeansicht meldet
den fehlgeschlagenen Versand ausdrücklich. Freigabepersonen können Einkäufe in
der Freigabeansicht nach Bestätigung endgültig löschen.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
