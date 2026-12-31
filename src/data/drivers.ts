export interface Personality {
  /** 0..1: how readily the driver attacks and how close they follow. */
  aggression: number;
  /** 0..1: fewer mistakes and steadier pace. */
  consistency: number;
  /** 0..1: saves boost (0) or spends it early (1). */
  boostEagerness: number;
}

export interface DriverDef {
  name: string;
  code: string;
  number: number;
  color: number;
  accent: number;
  personality: Personality;
}

const p = (aggression: number, consistency: number, boostEagerness: number): Personality => ({
  aggression,
  consistency,
  boostEagerness,
});

/** Fictional AI drivers. */
export const DRIVERS: readonly DriverDef[] = [
  { name: 'Nico Baldera', code: 'BAL', number: 7, color: 0x1f6fe5, accent: 0xffffff, personality: p(0.8, 0.5, 0.8) },
  { name: 'Mara Ventosa', code: 'VEN', number: 12, color: 0xffc21a, accent: 0x202020, personality: p(0.5, 0.9, 0.3) },
  { name: 'Otto Krain', code: 'KRA', number: 23, color: 0x2fae4e, accent: 0xffffff, personality: p(0.3, 0.8, 0.5) },
  { name: 'Yuki Arano', code: 'ARA', number: 31, color: 0xf57ac0, accent: 0x40102c, personality: p(0.7, 0.7, 0.6) },
  { name: 'Lea Fontane', code: 'FON', number: 44, color: 0x8a4de0, accent: 0xffffff, personality: p(0.6, 0.6, 0.2) },
  { name: 'Ruben Salto', code: 'SAL', number: 58, color: 0xff7a1a, accent: 0x202020, personality: p(0.95, 0.3, 0.9) },
  { name: 'Ines Corvo', code: 'COR', number: 66, color: 0x25272e, accent: 0xffd84d, personality: p(0.4, 0.95, 0.4) },
  { name: 'Tom Ashby', code: 'ASH', number: 77, color: 0xf2f2f2, accent: 0x1f6fe5, personality: p(0.5, 0.5, 0.5) },
  { name: 'Dalia Renn', code: 'REN', number: 81, color: 0x17b8c4, accent: 0x0b2a30, personality: p(0.65, 0.75, 0.7) },
  { name: 'Iago Mestre', code: 'MES', number: 95, color: 0x9c6b3f, accent: 0xffffff, personality: p(0.2, 0.6, 0.6) },
  { name: 'Vera Lindholm', code: 'LIN', number: 3, color: 0xe5252a, accent: 0xf7f7f7, personality: p(0.7, 0.8, 0.5) },
  { name: 'Pavel Drosk', code: 'DRO', number: 18, color: 0xb4dc22, accent: 0x24300a, personality: p(0.85, 0.45, 0.35) },
];

export type Livery = Pick<DriverDef, 'code' | 'number' | 'color' | 'accent'>;

/**
 * Human players' cars. Each colour belongs to one AI driver, who stays home when that
 * player races: colours never repeat on track.
 */
export const PLAYER_LIVERIES: readonly Livery[] = [
  { code: 'P1', number: 1, color: 0xe5252a, accent: 0xf7f7f7 },
  { code: 'P2', number: 2, color: 0x1f6fe5, accent: 0xffffff },
  { code: 'P3', number: 4, color: 0xffc21a, accent: 0x202020 },
  { code: 'P4', number: 5, color: 0x2fae4e, accent: 0xffffff },
];
