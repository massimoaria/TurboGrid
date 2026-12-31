const it = {
  lap: 'GIRO',
  time: 'TEMPO',
  last: 'ULTIMO',
  best: 'MIGLIORE',
  speed: 'VELOCITÀ',
  boost: 'BOOST',
  helpDrive: 'W A S D  oppure  frecce: guida',
  helpBoost: 'Spazio o Invio: boost      R: torna al via      Esc: pausa',
  helpPadDrive: 'Controller: grilletti gas e freno, levetta sterzo',
  helpPadBoost: 'A / ✕: boost      Y / △: torna al via      Start: pausa',
  controller: 'CONTROLLER',
  paused: 'PAUSA',
  pausedHint: 'Esc o Start per continuare',
  tuningTitle: 'Regolazione guida (T)',
  tuningCopy: 'Copia valori',
  tuningCopied: 'Copiato',
  tuningReset: 'Ripristina',
};

export type TextKey = keyof typeof it;

const en: Record<TextKey, string> = {
  lap: 'LAP',
  time: 'TIME',
  last: 'LAST',
  best: 'BEST',
  speed: 'SPEED',
  boost: 'BOOST',
  helpDrive: 'W A S D  or  arrows: drive',
  helpBoost: 'Space or Enter: boost      R: back to start      Esc: pause',
  helpPadDrive: 'Controller: triggers for throttle and brake, stick to steer',
  helpPadBoost: 'A / ✕: boost      Y / △: back to start      Start: pause',
  controller: 'CONTROLLER',
  paused: 'PAUSED',
  pausedHint: 'Esc or Start to continue',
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
