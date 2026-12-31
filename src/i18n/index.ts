const it = {
  position: 'POS',
  lap: 'GIRO',
  time: 'TEMPO',
  best: 'MIGLIORE',
  boost: 'BOOST',
  helpDrive: 'W A S D  oppure  frecce: guida',
  helpBoost: 'Spazio o Invio: boost      R: nuova gara      Esc: pausa',
  helpPadDrive: 'Controller: grilletti gas e freno, levetta sterzo',
  helpPadBoost: 'A / ✕: boost      Y / △: nuova gara      Start: pausa',
  paused: 'PAUSA',
  helpDifficulty: 'Tasti 1-5: nuova gara con difficoltà',
  aidsOn: 'Aiuti alla guida: ATTIVI (tasto H per toglierli)',
  aidsOff: 'Aiuti alla guida: spenti (tasto H per attivarli)',
  aidsNone: 'Aiuti alla guida: solo a Base e Intermedio',
  retired: 'Ritirato',
  retiredShort: 'RIT',
  go: 'VIA!',
  wrongWay: 'CONTROMANO',
  finished: 'ARRIVO!',
  results: 'RISULTATI',
  resultsHint: 'R oppure Y / △: nuova gara',
  total: 'TEMPO',
  base: 'Base',
  intermediate: 'Intermedio',
  advanced: 'Avanzato',
  pro: 'Pro',
  superPro: 'Super Pro',
  tuningTitle: 'Regolazione guida (T)',
  tuningCopy: 'Copia valori',
  tuningCopied: 'Copiato',
  tuningReset: 'Ripristina',
};

export type TextKey = keyof typeof it;

const en: Record<TextKey, string> = {
  position: 'POS',
  lap: 'LAP',
  time: 'TIME',
  best: 'BEST',
  boost: 'BOOST',
  helpDrive: 'W A S D  or  arrows: drive',
  helpBoost: 'Space or Enter: boost      R: new race      Esc: pause',
  helpPadDrive: 'Controller: triggers for throttle and brake, stick to steer',
  helpPadBoost: 'A / ✕: boost      Y / △: new race      Start: pause',
  paused: 'PAUSED',
  helpDifficulty: 'Keys 1-5: new race with difficulty',
  aidsOn: 'Driving aids: ON (press H to turn off)',
  aidsOff: 'Driving aids: off (press H to turn on)',
  aidsNone: 'Driving aids: only at Base and Intermediate',
  retired: 'Retired',
  retiredShort: 'OUT',
  go: 'GO!',
  wrongWay: 'WRONG WAY',
  finished: 'FINISH!',
  results: 'RESULTS',
  resultsHint: 'R or Y / △: new race',
  total: 'TIME',
  base: 'Base',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  pro: 'Pro',
  superPro: 'Super Pro',
  tuningTitle: 'Driving tuning (T)',
  tuningCopy: 'Copy values',
  tuningCopied: 'Copied',
  tuningReset: 'Reset',
};

const languages = { it, en };
let current: Record<TextKey, string> = it;

export function setLanguage(language: keyof typeof languages): void {
  current = languages[language];
}

export function t(key: TextKey): string {
  return current[key];
}
