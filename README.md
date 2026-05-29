# Mauzo Smart

Mauzo Smart ni web app ya biashara iliyojengwa kwa HTML, CSS na JavaScript. Inatumia IndexedDB kama local database ya browser.

## Vipengele

- Products na stock item
- Kurekodi bei uliyonunulia na bei uliyouza
- Kurekodi taarifa za mteja: majina, simu na sehemu anayotoka
- Kurekodi mauzo na kupunguza stock automatic
- Kurekodi orders
- Kurekodi bills/expenses
- Kuhifadhi lipa namba za mitandao ya simu
- Dashboard ya report ya mauzo ya mwezi, faida, stock value na bills
- Actual profit ya mwezi: faida ya mauzo baada ya kutoa bills zilizolipwa
- Alerts za low stock na bills zisizolipwa
- Recommendations kuhusu bidhaa zinazotoka sana na maeneo ya wateja
- Mark bill paid/unpaid ili expenses zisome kwenye report
- Mark order paid ili order ijigeuze sale, stock ipungue na profit isome automatic

## Jinsi ya kutumia

Fungua `index.html` kwenye browser. Unaweza pia kutumia VS Code Live Server kwa development.

## Profit inavyohesabiwa

- `Faida mwezi huu` = bei ya kuuza minus bei ya kununulia kwa mauzo ya mwezi.
- `Actual profit` = faida ya mwezi minus bills zilizowekwa `Paid` mwezi huo.
- Bills zilizo `Unpaid` zinaonekana kwenye dashboard lakini hazipunguzwi kwenye actual profit mpaka uzimark `Paid`.

## Muhimu kuhusu malipo

Sehemu ya `Lipa Namba` kwa sasa inahifadhi taarifa za payment accounts na kurekodi payment method kwenye mauzo. Ili mteja alipe moja kwa moja kupitia M-Pesa, Tigo Pesa, Airtel Money au provider mwingine, utahitaji backend na API rasmi ya payment provider.

## Files

- `index.html` - Muundo wa app
- `styles.css` - Mwonekano
- `app.js` - Logic na local database
