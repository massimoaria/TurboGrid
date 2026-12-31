import { DEFAULT_TUNING, type Tuning } from '../data/tuning';
import { t } from '../i18n';

/** Sliders shown in the panel: [min, max, step]. */
const RANGES: Partial<Record<keyof Tuning, [number, number, number]>> = {
  topSpeed: [300, 550, 5],
  acceleration: [120, 500, 5],
  braking: [250, 900, 10],
  coastDrag: [0, 250, 5],
  lateralGrip: [250, 800, 10],
  steerOverGrip: [0.8, 1.8, 0.01],
  brakeTurnIn: [1, 1.6, 0.01],
  minTurnRadius: [25, 90, 1],
  yawResponse: [3, 30, 0.5],
  selfAlign: [0, 5, 0.1],
  steerAttack: [3, 30, 0.5],
  steerRelease: [3, 30, 0.5],
  boostTopSpeed: [1, 1.5, 0.01],
  boostAcceleration: [1, 3, 0.1],
  boostDuration: [0.4, 5, 0.1],
};

const STYLE = `
.tuning { position: fixed; left: 31%; top: 61%; transform: translate(-50%, -50%); width: 380px;
  padding: 12px 16px; border-radius: 10px; background: #15161be6; color: #eee;
  font: 12px/1.5 'Helvetica Neue', Arial, sans-serif; }
.tuning h2 { margin: 0 0 6px; font-size: 13px; }
.tuning label { display: grid; grid-template-columns: 120px 1fr 44px; gap: 8px; align-items: center; }
.tuning input { width: 100%; accent-color: #ff8a1f; }
.tuning output { text-align: right; font-variant-numeric: tabular-nums; }
.tuning button { margin: 8px 8px 0 0; }
.tuning[hidden] { display: none; }
`;

/** Development tool: edits the live tuning object. Returns the show/hide function. */
export function createTuningPanel(tuning: Tuning, onChange: () => void): () => void {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const panel = document.createElement('section');
  panel.className = 'tuning';
  panel.hidden = true;
  const title = document.createElement('h2');
  title.textContent = t('tuningTitle');
  panel.append(title);

  const refreshers: (() => void)[] = [];
  for (const [name, range] of Object.entries(RANGES)) {
    const key = name as keyof Tuning;
    const row = document.createElement('label');
    const slider = document.createElement('input');
    const value = document.createElement('output');
    slider.type = 'range';
    [slider.min, slider.max, slider.step] = range.map(String) as [string, string, string];
    const refresh = (): void => {
      slider.value = String(tuning[key]);
      value.textContent = String(tuning[key]);
    };
    slider.addEventListener('input', () => {
      tuning[key] = Number(slider.value);
      onChange();
      refresh();
    });
    // Give the keyboard back to the car, or arrows would move the slider.
    slider.addEventListener('change', () => slider.blur());
    row.append(key, slider, value);
    panel.append(row);
    refreshers.push(refresh);
    refresh();
  }

  const button = (text: string, action: (b: HTMLButtonElement) => void): void => {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => {
      action(b);
      b.blur();
    });
    panel.append(b);
  };
  button(t('tuningCopy'), (b) => {
    void navigator.clipboard.writeText(JSON.stringify(tuning, null, 2)).then(() => {
      b.textContent = t('tuningCopied');
      setTimeout(() => (b.textContent = t('tuningCopy')), 1200);
    });
  });
  button(t('tuningReset'), () => {
    Object.assign(tuning, DEFAULT_TUNING);
    onChange();
    for (const refresh of refreshers) refresh();
  });

  document.body.append(panel);
  return () => {
    panel.hidden = !panel.hidden;
  };
}
