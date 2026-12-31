export const NAME_LENGTH = 10;
/** Letters offered to those who write with a controller. */
export const NAME_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 '];

const ALLOWED = /^[\p{L}\p{N} '-]$/u;

/** Adds a typed character, if it is one a name can have. */
export function addToName(name: string, key: string): string {
  if (!ALLOWED.test(key) || (key === ' ' && name === '')) return name;
  const longer = [...name, ...key.toUpperCase()];
  return longer.length > NAME_LENGTH ? name : longer.join('');
}

export const removeLast = (name: string): string => [...name].slice(0, -1).join('');

/** Cleans up a saved name; anything else than text gives an empty one. */
export function readName(value: unknown): string {
  return typeof value === 'string' ? [...value].reduce(addToName, '').trim() : '';
}
