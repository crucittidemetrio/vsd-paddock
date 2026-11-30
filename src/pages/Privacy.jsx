import './Page.css';
import './Privacy.css';

const CONTACT = 'https://discord.gg/gs5rR3DQay';
const LAST_UPDATE = '30 Novembre 2026';

export default function Privacy() {
  return (
    <div className="page privacy-page">
      <div className="page-header">
        <div className="page-eyebrow">TRASPARENZA DATI</div>
        <h1 className="page-title">Privacy &amp; Trattamento Dati</h1>
        <p className="page-sub">
          Come VSD-Paddock raccoglie, usa e conserva i dati dei membri del team.
        </p>
      </div>

      <section className="privacy-section">
        <h2>Cosa raccogliamo</h2>
        <ul>
          <li>Nome e cognome, nickname e nome pilota usato in gara</li>
          <li>Discord ID e username, per l'accesso e l'associazione ai risultati</li>
          <li>Tempi sul giro, risultati gara, statistiche di performance</li>
          <li>Dati di telemetria sincronizzati da Garage61, quando collegato</li>
        </ul>
      </section>

      <section className="privacy-section">
        <h2>Perché li raccogliamo</h2>
        <p>
          Per gestire il roster del team, generare classifiche e report di gara,
          pianificare gli stint nelle endurance e confrontare le performance tra
          piloti. Sono trattamenti funzionali all'attività sportiva del team, non
          usiamo i dati per finalità commerciali o pubblicitarie.
        </p>
      </section>

      <section className="privacy-section">
        <h2>Chi può vedere cosa</h2>
        <ul>
          <li>
            <strong>Pubblico</strong> (senza login): roster, calendario, risultati
            gara, classifiche best laps. I piloti VSD compaiono in forma abbreviata; in
            classifiche, risultati di gara, best lap, roster e profilo pilota compaiono nome e
            cognome solo se il pilota attiva l&apos;opzione nel{' '}
            <a href="/consenso">modulo di consenso</a>. I nomi dei piloti esterni compaiono come
            riportati nei risultati di gara importati.
          </li>
          <li>
            <strong>Piloti autenticati</strong>: report di gara dettagliati, training,
            academy.
          </li>
          <li>
            <strong>Staff/Admin</strong>: strumenti di gestione, import risultati,
            pianificazione stint, dashboard team.
          </li>
        </ul>
      </section>

      <section className="privacy-section">
        <h2>Dove sono conservati</h2>
        <p>
          Il database dell&apos;app è ospitato su Supabase. Il sito è ospitato su Vercel, che
          conserva anche i file multimediali caricati. L&apos;accesso con Discord passa ancora da
          un servizio Google Apps Script, che cerca il pilota in un elenco su Google Sheets; nello
          stesso archivio possono restare dati del sistema precedente. Le funzioni riservate sono
          protette dall&apos;accesso con Discord e da un sistema di ruoli (pilota / staff / admin).
        </p>
      </section>

      <section className="privacy-section">
        <h2>Conservazione e cancellazione</h2>
        <p>
          I dati dei piloti in stato "trial" o "inactive" vengono conservati solo
          per la durata utile a scopi statistici/storici del team. Puoi chiedere
          in qualsiasi momento la correzione o la cancellazione dei tuoi dati
          personali scrivendo su {' '}
          <a href={CONTACT} target="_blank" rel="noopener noreferrer">
            Discord
          </a>{' '}
          al Team Principal.
        </p>
      </section>

      <p className="privacy-updated">Ultimo aggiornamento: {LAST_UPDATE}</p>
    </div>
  );
}
