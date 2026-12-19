# Restyling Discord VSD: messaggi impaginati (bozze)

Stato: **BOZZA, non pubblicata**. Nessun messaggio è stato inviato o modificato su Discord.

## Come pubblicarli (gratis)

1. Le immagini dei banner sono in `public/discord/`: dopo il push vengono servite da
   `https://vsd-paddock.vercel.app/discord/<file>.png`.
2. Apri **https://discohook.org** (gratuito), incolla il JSON nella sezione "JSON Data Editor"
   e controlla l'anteprima.
3. Per pubblicare servono un webhook del canale (Impostazioni canale → Integrazioni → Webhook)
   oppure carl-bot: `!ce #canale` seguito dal JSON del solo embed.
4. Fissa (pin) il nuovo messaggio, poi togli il pin dal vecchio. Il vecchio messaggio resta
   finché non decidi di eliminarlo.

Colori della palette Paddock (decimale per il JSON): ciano `55807`, oro `16172115`,
rosso `16726862`, verde `4054148`, viola `10980346`, rosa `16020150`.

---

## 1. #📖regolamento: regole del server

Sostituisce il messaggio di benvenuto e regole del 06/12/2025 (testo originale mantenuto, riordinato).

```json
{
  "username": "VSD Paddock",
  "avatar_url": "https://vsd-paddock.vercel.app/icons/icon-192.png",
  "embeds": [
    {
      "color": 55807,
      "image": { "url": "https://vsd-paddock.vercel.app/discord/02_regolamento.png" }
    },
    {
      "color": 55807,
      "title": "Benvenuto/a in Virtual Sim Driver",
      "description": "Questa è la community di chi vive il sim racing con passione. Due principi, senza eccezioni: **correttezza** e **rispetto reciproco**.\n\nSe condividi queste linee guida, sei il benvenuto.",
      "fields": [
        { "name": "✅ Prima di iniziare", "value": "Imposta come nickname del server il tuo **nome e cognome**." },
        { "name": "1️⃣ Rispetto", "value": "Niente insulti, provocazioni o comportamenti fuori luogo." },
        { "name": "2️⃣ Discriminazioni", "value": "Tolleranza zero verso qualsiasi forma di discriminazione." },
        { "name": "3️⃣ Contenuti", "value": "Vietati contenuti offensivi, pericolosi, politici o illegali." },
        { "name": "4️⃣ Spam e pubblicità", "value": "Solo con autorizzazione dello staff." },
        { "name": "5️⃣ Fair play", "value": "Niente comportamenti antisportivi: dimostra di essere una persona rispettabile anche in pista." }
      ],
      "footer": { "text": "Lo staff VSD · reagisci con 👍 per confermare di aver letto", "icon_url": "https://vsd-paddock.vercel.app/icons/icon-192.png" }
    }
  ]
}
```

## 2. #📖regolamento: Privacy & Dati

```json
{
  "username": "VSD Paddock",
  "avatar_url": "https://vsd-paddock.vercel.app/icons/icon-192.png",
  "embeds": [
    {
      "color": 55807,
      "title": "🔒 Privacy & Dati: VSD Paddock",
      "url": "https://vsd-paddock.vercel.app/privacy",
      "description": "Entrando nel roster VSD, username Discord, tempi sul giro, risultati e statistiche vengono registrati sul **VSD Paddock** per classifiche interne e pagine pubbliche del team (roster, best lap, risultati).\n\nNelle pagine pubbliche il nome compare **abbreviato** (es. *Mario R.*) se non hai dato il consenso al nome completo.",
      "fields": [
        { "name": "📄 Dettagli", "value": "[Pagina Privacy del Paddock](https://vsd-paddock.vercel.app/privacy)", "inline": true },
        { "name": "✉️ Richieste", "value": "Correzioni o cancellazione: scrivi a un admin qui su Discord.", "inline": true },
        { "name": "📦 I tuoi dati", "value": "Puoi scaricarli dal tuo profilo sul Paddock (**Strumenti pilota → Esporta dati**).", "inline": false }
      ],
      "footer": { "text": "VSD Paddock", "icon_url": "https://vsd-paddock.vercel.app/icons/icon-192.png" }
    }
  ]
}
```

## 3. #🔗link-social-vsd (post del forum) o #📖regolamento: VSD Ovunque

```json
{
  "username": "VSD Paddock",
  "avatar_url": "https://vsd-paddock.vercel.app/icons/icon-192.png",
  "embeds": [
    {
      "color": 4054148,
      "image": { "url": "https://vsd-paddock.vercel.app/discord/12_link_social.png" }
    },
    {
      "color": 4054148,
      "title": "📡 VSD Ovunque: i nostri canali ufficiali",
      "description": "Un solo posto dove trovarci, sempre aggiornato.",
      "fields": [
        { "name": "🌐 VSD Paddock", "value": "Roster, calendario, classifiche, Best Lap e campionati\n[vsd-paddock.vercel.app](https://vsd-paddock.vercel.app)" },
        { "name": "📸 Instagram", "value": "Foto, highlight e onboard\n[@virtualsim_driver](https://www.instagram.com/virtualsim_driver/)", "inline": true },
        { "name": "📘 Facebook", "value": "Annunci e risultati\n[Pagina VSD](https://www.facebook.com/profile.php?id=61590467705317)", "inline": true },
        { "name": "☕ Supporta VSD", "value": "[paypal.me/virtualsimdriver](https://paypal.me/virtualsimdriver)", "inline": true },
        { "name": "💬 Discord", "value": "Sei già qui! 🏁" }
      ],
      "footer": { "text": "VSD Paddock", "icon_url": "https://vsd-paddock.vercel.app/icons/icon-192.png" }
    }
  ]
}
```

## 4. #🎁donazioni

```json
{
  "username": "VSD Paddock",
  "avatar_url": "https://vsd-paddock.vercel.app/icons/icon-192.png",
  "embeds": [
    {
      "color": 16020150,
      "image": { "url": "https://vsd-paddock.vercel.app/discord/13_donazioni.png" }
    },
    {
      "color": 16020150,
      "title": "☕ Supporta Virtual Sim Driver",
      "url": "https://paypal.me/virtualsimdriver",
      "description": "VSD è un team amatoriale: iscrizioni ai campionati, server e strumenti hanno un costo.\nSe vuoi darci una mano, ogni contributo, anche piccolo, va interamente al team.",
      "fields": [
        { "name": "💳 PayPal", "value": "[paypal.me/virtualsimdriver](https://paypal.me/virtualsimdriver)", "inline": true },
        { "name": "🙏 Trasparenza", "value": "Le spese del team sono registrate in tesoreria sul Paddock.", "inline": true }
      ],
      "footer": { "text": "Grazie di cuore · VSD Paddock", "icon_url": "https://vsd-paddock.vercel.app/icons/icon-192.png" }
    }
  ]
}
```

## 5. Banner da fissare in cima agli altri canali

Basta un messaggio con la sola immagine (embed con `image`) oppure l'upload del PNG:

| Canale | File |
|---|---|
| #👥nuovi-utenti | `01_benvenuto.png` |
| #annunci | `03_annunci.png` |
| #🗓calendario-gare | `04_calendario.png` |
| #🏅risultati | `05_risultati.png` |
| #🏁-race-report | `06_race_report.png` |
| #📢vsd-annunci | `07_vsd_annunci.png` |
| #🔧tecnica | `08_tecnica.png` |
| #🏁forum-campionati | `09_forum_campionati.png` (anche come immagine dei post) |
| #📸scatti | `10_scatti.png` |
| #vsd-paddock-hub | `11_paddock_hub.png` |
| #🍻bar-sport | `14_bar_sport.png` |
