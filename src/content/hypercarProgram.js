// 12-week Hypercar programme (LMU). Weeks refer to the plan start set in
// "Piano 12 settimane". Goals are measured on the imported stints.

export const HYPERCAR_PROGRAM = [
  {
    from: 1, to: 3, title: 'Frenata',
    focus: 'Forte subito, poi rilascio progressivo prima di girare il volante.',
    sessions: [
      'Tecnica: 3 blocchi da 8 giri, si lavora solo sulla staccata dove blocchi di più',
      'Passo: 15 giri di fila, senza cercare il giro secco',
      'Gara online',
    ],
    goal: 'Meno di una staccata con bloccaggio al giro',
  },
  {
    from: 4, to: 6, title: 'Passo',
    focus: 'Stesso punto di frenata a ogni giro, batteria tra 25% e 75% senza pensarci.',
    sessions: [
      'Tecnica: 10 giri a carburante pieno e 10 a fine stint, confrontando i punti di frenata',
      'Passo: 25 giri di fila a ritmo gara',
      'Gara online',
    ],
    goal: 'Giro tipico entro 0,7 s dal migliore',
  },
  {
    from: 7, to: 9, title: 'Gara',
    focus: 'Doppiaggi, partenza e uscita dai box con gomme fredde.',
    sessions: [
      'Tecnica: 5 uscite dai box con gomme fredde, 4 giri ciascuna',
      'Passo: stint intero con una sosta, simulando la gara',
      'Gara online di almeno 60 minuti',
    ],
    goal: 'Gli stessi due obiettivi, ma misurati in gara',
  },
  {
    from: 10, to: 12, title: 'Trasferimento e verifica',
    focus: 'Portare il metodo su una pista nuova, poi tornare su quella di partenza.',
    sessions: [
      'Tecnica: pista nuova, primi 30 giri con la mappa dei bloccaggi come guida',
      'Passo: ripeti la gara della settimana 1, stesse condizioni',
      'Gara online',
    ],
    goal: 'Gli stessi traguardi anche sulla seconda pista',
  },
];

export const phaseForWeek = (week) =>
  HYPERCAR_PROGRAM.find((p) => week != null && week >= p.from && week <= p.to) || null;
