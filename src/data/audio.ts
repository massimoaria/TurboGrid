/** Mix levels (0..1). */
export const AUDIO = {
  master: 0.8,
  effects: 0.75,
  music: 0.3,
  /** Music level while the game is paused, relative to normal. */
  pausedMusic: 0.35,
  playerEngine: 0.12,
  /** Engines of the opponents, at zero distance. */
  otherEngine: 0.07,
  /** Opponents heard at the same time: the nearest to the player. */
  otherVoices: 3,
  /** Distance at which an opponent's engine is half as loud (u). */
  halfDistance: 170,
  skid: 0.14,
  /** Impact speed that gives the loudest hit (u/s). */
  loudImpact: 260,
};

export const AUDIO_MODES = ['all', 'effects', 'music', 'off'] as const;
export type AudioMode = (typeof AUDIO_MODES)[number];
