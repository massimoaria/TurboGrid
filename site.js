const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);

// Language: the visitor's choice, or the browser's.
const languageButton = $('#language');
let remembered = null;
try { remembered = localStorage.getItem('site-language'); } catch { /* storage may be off */ }
function speak(language) {
  root.lang = language;
  languageButton.textContent = language === 'it' ? 'English' : 'Italiano';
  languageButton.lang = language;
  document.title = language === 'it' ? 'Turbo Grid: corse arcade viste dall’alto' : 'Turbo Grid: arcade racing seen from above';
  describe();
}
languageButton.addEventListener('click', () => {
  const next = root.lang === 'it' ? 'en' : 'it';
  speak(next);
  try { localStorage.setItem('site-language', next); } catch { /* storage may be off */ }
});

// Circuits
const choices = [...document.querySelectorAll('.picker button')];
function describe() {
  const chosen = choices.find((button) => button.getAttribute('aria-pressed') === 'true');
  const name = chosen.querySelector(`[lang='${root.lang}']`)?.textContent ?? chosen.querySelector('.name').textContent;
  $('#view').alt = root.lang === 'it' ? `Gara a ${name}` : `Race at ${name}`;
  for (const language of ['it', 'en']) $(`#about-${language}`).textContent = chosen.dataset[language];
}
for (const button of choices) {
  button.addEventListener('click', () => {
    for (const other of choices) other.setAttribute('aria-pressed', String(other === button));
    $('#view').src = `img/${button.dataset.track}.webp`;
    describe();
  });
}
speak(remembered ?? (navigator.language.startsWith('it') ? 'it' : 'en'));

// Direct links to the newest installers. Without them the links open the Releases page.
fetch('https://api.github.com/repos/massimoaria/TurboGrid/releases/latest')
  .then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status)))
  .then(({ tag_name: tag, assets }) => {
    for (const [id, ending] of [['#mac', '.dmg'], ['#windows', '.exe']]) {
      const file = assets.find(({ name }) => name.endsWith(ending));
      if (file) $(id).href = file.browser_download_url;
    }
    $('#version').textContent = ` ${tag.replace(/^v/, '')}`;
  })
  .catch(() => {});

// Twelve cars on the real line of the first circuit, slower in the corners as in the game.
const road = $('#road');
const length = road.getTotalLength();
const STEPS = 400;
const points = Array.from({ length: STEPS }, (_, i) => road.getPointAtLength((i / STEPS) * length));
const at = (i) => points[((i % STEPS) + STEPS) % STEPS];
const heading = (i) => Math.atan2(at(i + 2).y - at(i - 2).y, at(i + 2).x - at(i - 2).x);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pace = points.map((_, i) => {
  let bend = 0;
  for (let k = -14; k <= 14; k++) bend += Math.abs(turn(heading(i + k - 1), heading(i + k + 1))) / 29;
  return 1 / (1 + bend * 14);
});
const reach = [0];
for (const speed of pace) reach.push(reach[reach.length - 1] + 1 / speed);
const lapTime = reach[STEPS];
const LAP = 15;
function place(lap) {
  const wanted = (lap - Math.floor(lap)) * lapTime;
  let low = 0, high = STEPS;
  while (high - low > 1) { const middle = (low + high) >> 1; if (reach[middle] <= wanted) low = middle; else high = middle; }
  const share = (wanted - reach[low]) / (reach[high] - reach[low]);
  const a = at(low), b = at(low + 1), angle = heading(low) + turn(heading(low), heading(low + 1)) * share;
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, angle };
}
const cars = [...document.querySelectorAll('#field image')];
function draw(seconds) {
  cars.forEach((car, i) => {
    const lap = 0.33 + seconds / LAP - i * 0.021 + 0.004 * Math.sin(seconds * 0.5 + i * 2.1);
    const { x, y, angle } = place(lap);
    const side = (i % 2 ? 1 : -1) * (19 + 9 * Math.sin(seconds * 0.37 + i * 1.7));
    car.setAttribute('transform', `translate(${(x - Math.sin(angle) * side).toFixed(1)} ${(y + Math.cos(angle) * side).toFixed(1)}) rotate(${((angle * 180) / Math.PI).toFixed(1)})`);
  });
}
const still = matchMedia('(prefers-reduced-motion: reduce)');
let visible = true, frame = 0, clock = 0, last = 0;
function tick(now) {
  clock += Math.min(0.05, (now - last) / 1000);
  last = now;
  draw(clock);
  frame = requestAnimationFrame(tick);
}
function run() {
  cancelAnimationFrame(frame);
  if (visible && !still.matches) { last = performance.now(); frame = requestAnimationFrame(tick); }
}
draw(0);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe($('.hero'));
still.addEventListener('change', run);
