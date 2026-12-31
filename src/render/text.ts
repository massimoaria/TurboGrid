import { Text, type TextStyleFontWeight } from 'pixi.js';

export const FONT = 'Helvetica Neue, Arial, sans-serif';

export function createText(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color = 0xffffff,
  fontWeight: TextStyleFontWeight = '600',
): Text {
  const node = new Text({ text, style: { fontFamily: FONT, fontSize, fontWeight, fill: color }, resolution: 2 });
  node.position.set(x, y);
  return node;
}

export function formatTime(seconds: number | null): string {
  if (seconds === null) return '-:--.--';
  const hundredths = Math.floor(seconds * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const rest = hundredths % 6000;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${minutes}:${pad(Math.floor(rest / 100))}.${pad(rest % 100)}`;
}
