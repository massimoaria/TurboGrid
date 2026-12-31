import { Container, Graphics, type Text } from 'pixi.js';
import type { DeviceId, MenuAction } from '../../core/lobby';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../data/world';
import { t } from '../../i18n';
import { centred } from '../../render/overlays';
import { createText } from '../../render/text';
import type { Track, TrackSample } from '../../sim/track';

export const COLOR = { panel: 0x22242c, accent: 0xffd84d, muted: 0xb9bdc9, text: 0xffffff, ready: 0x5fe07a };

/** One page of the menus. Any device can use it, unless the screen says otherwise. */
export interface Screen {
  view: Container;
  press(device: DeviceId, action: MenuAction): void;
  /** Called every frame. */
  update?(): void;
  /** Takes the next key for itself, if it is waiting for one. */
  capture?(code: string): boolean;
  /** A character typed on the keyboard; true if the screen has used it. */
  type?(key: string): boolean;
}

/** Dark veil over the track, title and key hints. `veil` is how much the track behind is darkened. */
export function createPage(title: string, hint = t('menuHint'), veil = 0.86): Container {
  const page = new Container();
  const heading = centred(title, 92, 60);
  heading.style.fontWeight = '800';
  page.addChild(
    new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill({ color: 0x101116, alpha: veil }),
    heading,
    centred(hint, 1035, 21, COLOR.muted),
  );
  return page;
}

export interface MenuRow {
  label: string;
  /** Current value, for the rows that can be changed with left and right. */
  value?: () => string;
  change?: (step: number) => void;
  /** Plain text on the right, for the rows that cannot be changed. */
  info?: () => string;
  confirm?: () => void;
}

/** Vertical list of choices, driven by keys or controller. */
export class MenuList {
  readonly view = new Container();
  private readonly entries: { frame: Graphics; label: Text; value: Text | null }[];
  private drawn = -1;

  constructor(
    private readonly rows: readonly MenuRow[],
    private readonly width: number,
    private readonly rowHeight = 74,
    public selected = 0,
  ) {
    this.entries = rows.map((row, i) => {
      const y = i * (rowHeight + 12);
      const frame = new Graphics();
      frame.position.set(0, y);
      const label = createText(row.label, 28, y + rowHeight / 2, 28);
      const right = row.value ?? row.info;
      label.anchor.set(right ? 0 : 0.5, 0.5);
      if (!right) label.x = width / 2;
      const value = right ? createText('', width - 28, y + rowHeight / 2, row.value ? 28 : 22, COLOR.accent) : null;
      value?.anchor.set(1, 0.5);
      this.view.addChild(frame, label);
      if (value) this.view.addChild(value);
      return { frame, label, value };
    });
    this.update();
  }

  get count(): number {
    return this.rows.length;
  }

  press(action: MenuAction): void {
    const row = this.rows[this.selected];
    if (action === 'up' || action === 'down') {
      this.selected = (this.selected + (action === 'down' ? 1 : -1) + this.rows.length) % this.rows.length;
    }
    if (action === 'left') row?.change?.(-1);
    if (action === 'right') row?.change?.(1);
    if (action === 'confirm') row?.confirm?.();
  }

  update(): void {
    this.entries.forEach(({ value }, i) => {
      const row = this.rows[i];
      if (value) value.text = row?.value ? `◀  ${row.value()}  ▶` : (row?.info?.() ?? '');
    });
    if (this.drawn === this.selected) return;
    this.drawn = this.selected;
    this.entries.forEach(({ frame, label }, i) => {
      const active = i === this.selected;
      frame.clear().roundRect(0, 0, this.width, this.rowHeight, 12).fill({ color: active ? 0x3a3d49 : COLOR.panel, alpha: 0.95 });
      if (active) frame.stroke({ color: COLOR.accent, width: 3 });
      label.alpha = active ? 1 : 0.8;
    });
  }
}

/** Small map of a track, with the start line. */
export function drawMap(g: Graphics, track: Track, scale: number, color = 0xffffff): void {
  g.clear();
  const at = (s: TrackSample, lateral = 0): [number, number] => [(s.x - s.ty * lateral) * scale, (s.y + s.tx * lateral) * scale];
  const stroke = (samples: readonly TrackSample[], width: number, paint: number, close: boolean): void => {
    samples.forEach((s, i) => (i === 0 ? g.moveTo(...at(s)) : g.lineTo(...at(s))));
    if (close) g.closePath();
    g.stroke({ color: paint, width: width * scale, join: 'round', cap: 'butt' });
  };
  stroke(track.samples, 150, 0x101116, true);
  stroke(track.samples, 108, color, true);
  const deck = track.samples.filter((s) => s.level > 0);
  if (deck.length > 0) {
    stroke(deck, 150, 0x101116, false);
    stroke(deck, 108, color, false);
  }
  const start = track.samples[0] as TrackSample;
  g.moveTo(...at(start, -80)).lineTo(...at(start, 80)).stroke({ color: 0xff3b30, width: 34 * scale });
}
