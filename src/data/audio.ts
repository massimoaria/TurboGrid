/** Mix levels (0..1). */
export const AUDIO = {
  master: 0.8,
  /** Levels at the default volume (8 out of 10). */
  effects: 0.75,
  music: 0.3,
  /** Music level during a pause, relative to normal. */
  pausedMusic: 0.35,
  playerEngine: 0.12,
  /** Engines of the opponents, at zero distance. */
  otherEngine: 0.07,
  /** Opponents heard at the same time: the nearest to a player. */
  otherVoices: 3,
  /** Distance at which another car is half as loud (u). */
  halfDistance: 170,

  /** Tyre squeal of a player's car in a full slide. */
  skid: 0.75,
  /** Sideways speed at which the squeal starts and at which it is loudest (u/s). */
  skidFrom: 5,
  skidFull: 45,
  /** Wheels on sand, grass or gravel. */
  rumble: 0.35,
  /** Hits involving a player, and hits between opponents at zero distance. */
  playerImpact: 1.3,
  otherImpact: 0.6,
  /** Public in the stands: always, and when it cheers. */
  crowd: 0.3,
  cheer: 0.3,
  /** The heaviest rain. */
  rain: 0.11,
  /** Clicks of the menus. */
  menu: 0.16,
  /** Impact speed, above the lightest contact, that gives the loudest hit (u/s). */
  loudImpact: 170,
};
