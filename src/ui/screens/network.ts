import { WORLD_WIDTH } from '../../data/world';
import { t, type TextKey } from '../../i18n';
import { BUILD } from '../../net/build';
import type { Link } from '../../net/link';
import { readComputerName } from '../../net/messages';
import { centred } from '../../render/overlays';
import { COLOR, createPage, MenuList, type MenuRow, type Screen } from './common';

/** A question to the network, and how long an answer is good for (ms). */
const SEARCH_EVERY = 1500;
const FORGET_AFTER = 5000;
const MAX_ROOMS = 4;
const WIDTH = 900;

interface FoundRoom {
  name: string;
  build: string;
  players: number;
  seenAt: number;
}

/** A title, some text and the way back. */
export function createNotice(title: TextKey, lines: readonly TextKey[], back: () => void): Screen {
  const view = createPage(t(title));
  const list = new MenuList([{ label: t('back'), confirm: back }], 420);
  list.view.position.set(WORLD_WIDTH / 2 - 210, 620);
  view.addChild(...lines.map((line, i) => centred(t(line), 420 + i * 50, 30)), list.view);
  return { view, press: (_, action) => (action === 'back' ? back() : list.press(action)), update: () => list.update() };
}

/** What the host wants to play. The guests are already coming in. */
export function createModeScreen(go: { race: () => void; championship: () => void; resume: (() => void) | null; back: () => void }): Screen {
  const view = createPage(t('networkMode'));
  const rows: MenuRow[] = [
    { label: t('singleRace'), confirm: go.race },
    { label: t('championship'), confirm: go.championship },
    ...(go.resume ? [{ label: t('resumeChampionship'), confirm: go.resume }] : []),
    { label: t('back'), confirm: go.back },
  ];
  const list = new MenuList(rows, WIDTH);
  list.view.position.set(WORLD_WIDTH / 2 - WIDTH / 2, 300);
  view.addChild(list.view, centred(t('networkModeHelp'), 720, 24, COLOR.muted));
  return { view, press: (_, action) => (action === 'back' ? go.back() : list.press(action)), update: () => list.update() };
}

/** Host a game, or join one: from the list, or writing the address of the host. */
export function createNetworkScreen(link: Link, go: { host: () => Promise<void>; join: (address: string) => Promise<void>; back: () => void }): Screen {
  const view = createPage(t('network'));
  const status = centred('', 850, 26, COLOR.accent);
  view.addChild(
    status,
    centred(t('networkHelp'), 905, 22, COLOR.muted),
    centred(t('networkPermission'), 938, 22, COLOR.muted),
    centred(`Turbo Grid, ${t('networkVersion')} ${BUILD}`, 985, 18, COLOR.muted),
  );
  const rooms = new Map<string, FoundRoom>();
  let address = '';
  let busy = false;
  let problem: TextKey | null = null;
  let searchedAt = -Infinity;
  let shown = '';
  let list: MenuList | null = null;

  link.listen((event) => {
    if (event.type !== 'found' || typeof event.info !== 'object' || event.info === null) return;
    const { name, build, players } = event.info as Partial<Record<string, unknown>>;
    if (typeof build !== 'string' || typeof players !== 'number') return;
    // The same computer may answer from more than one address.
    const known = [...rooms].find(([, room]) => room.name === readComputerName(name))?.[0];
    if (rooms.size < MAX_ROOMS || known) rooms.set(known ?? event.address, { name: readComputerName(name) || event.address, build, players, seenAt: performance.now() });
  });

  /** One attempt at a time. When it works, this screen is no longer there. */
  const attempt = async (what: () => Promise<void>, failure: TextKey): Promise<void> => {
    if (busy) return;
    busy = true;
    problem = null;
    try {
      await what();
    } catch {
      problem = failure;
    }
    busy = false;
  };
  const join = (to: string): void => void attempt(() => go.join(to), 'networkNobody');

  const rows = (): MenuRow[] => [
    { label: t('networkHost'), confirm: () => void attempt(go.host, 'networkBusy') },
    ...[...rooms].map(([at, { name, build, players }]): MenuRow => ({
      label: name,
      info: () => (build === BUILD ? `${at}      ${players}/4` : `${t('networkVersion')} ${build}`),
      confirm: () => (build === BUILD ? join(at) : (problem = 'closedVersion')),
    })),
    { label: t('networkAddress'), info: () => (address === '' ? t('networkTyping') : `${address}_`), confirm: () => address !== '' && join(address) },
    { label: t('back'), confirm: go.back },
  ];
  /** The list is made again when a game appears or goes away. */
  const refresh = (): void => {
    const now = performance.now();
    if (now - searchedAt > SEARCH_EVERY) {
      searchedAt = now;
      if (!busy) link.search();
      for (const [at, room] of rooms) if (now - room.seenAt > FORGET_AFTER) rooms.delete(at);
    }
    const key = JSON.stringify([...rooms].map(([at, { name, build, players }]) => [at, name, build, players]));
    if (key !== shown || !list) {
      const fromEnd = list ? Math.max(0, list.count - list.selected) : 0;
      const next = rows();
      // The address and "back" stay selected even if the list above them grows.
      const selected = list && fromEnd <= 2 ? next.length - fromEnd : Math.min(list?.selected ?? 0, next.length - 1);
      list?.view.destroy({ children: true });
      list = new MenuList(next, WIDTH, 74, selected);
      list.view.position.set(WORLD_WIDTH / 2 - WIDTH / 2, 190);
      view.addChild(list.view);
      shown = key;
    }
    list.update();
    status.text = t(busy ? 'networkJoining' : (problem ?? (rooms.size > 0 ? 'networkFound' : 'networkSearching')));
  };
  refresh();

  return {
    view,
    press: (_, action) => {
      if (busy) return;
      if (action === 'back') go.back();
      else list?.press(action);
    },
    update: refresh,
    type: (key) => {
      if (busy || !(/^[\d.]$/.test(key) || (key === 'Backspace' && address !== ''))) return false;
      address = key === 'Backspace' ? address.slice(0, -1) : (address + key).slice(0, 15);
      problem = null;
      if (list) list.selected = list.count - 2;
      return true;
    },
  };
}
