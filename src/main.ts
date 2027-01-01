import { Application, Container, Graphics } from 'pixi.js';
import { createRace, drawLuck, type RaceSetup } from './ai/raceSetup';
import { buildRacingLines, type RacingLine } from './ai/racingLine';
import { AudioPlayer } from './audio/player';
import { isKeyboard, Lobby, nextOf, type DeviceId, type MenuAction } from './core/lobby';
import { FixedStepper } from './core/loop';
import { ENGINE_IDS } from './data/engines';
import { TRACKS } from './data/tracks';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { resolveWeather, underWeather } from './data/weather';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { setLanguage, t, type TextKey } from './i18n';
import { anyCommand, deviceCommand, onMenuKeys, padIndex, padMenuAction } from './input/controls';
import { Gamepads, type PadAction } from './input/gamepad';
import { KEY_SET_IDS } from './data/keys';
import { Keyboard } from './input/keyboard';
import { BUILD } from './net/build';
import { GuestSession, type Goodbye } from './net/guest';
import { HostSession } from './net/host';
import { HOST } from './net/link';
import type { RoomChampionship, RoomRace, Seat } from './net/messages';
import { fixCanvasBlending } from './render/canvasFallback';
import { Demo } from './render/demo';
import { RaceView, type RaceRole } from './render/raceView';
import { createTrackView, type TrackView } from './render/trackView';
import { IDLE, type Command } from './sim/car';
import { createChampionship, gridOf, gridOrder, isFinished, nextTrack, nextWeather, pointsFor, recordRace, ROUNDS, type Championship, type HumanSetup } from './sim/championship';
import type { Controller, Race, RaceEvent } from './sim/race';
import { buildTrack, type Track } from './sim/track';
import { Records } from './storage/records';
import { Saves } from './storage/saves';
import { adoptPlayers, loadSettings, MAX_VOLUME, saveSettings, type PlayerSetup } from './storage/settings';
import { createAwards, createChampionshipSetup, createLoadScreen, createPaddock, createSaveScreen } from './ui/screens/championship';
import type { Screen } from './ui/screens/common';
import { createKeysScreen } from './ui/screens/keys';
import { createGarageScreen } from './ui/screens/garage';
import { createOptionsScreen, createRecordsScreen, createSetupScreen, createTitleScreen } from './ui/screens/menus';
import { createModeScreen, createNetworkScreen, createNotice } from './ui/screens/network';
import { createWorkshop } from './ui/screens/workshop';

const FAREWELL = { lost: 'closedLost', version: 'closedVersion', full: 'closedFull' } as const satisfies Record<Goodbye, string>;

/** Results and finish messages stay at least this long (s). */
const READING_TIME = 1.2;

async function start(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: 0x14100d,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    preference: 'webgl',
  });
  fixCanvasBlending(app);
  document.body.append(app.canvas);

  const tuning: Tuning = { ...DEFAULT_TUNING };
  const settings = loadSettings(localStorage, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  setLanguage(settings.language);
  const save = (): void => saveSettings(localStorage, settings);
  const records = new Records(localStorage);
  const saves = new Saves(localStorage);
  const audio = new AudioPlayer(settings, settings.engine, settings.impact);
  const lobby = new Lobby(settings);
  const tracks = new Map(TRACKS.map((def) => [def.id, buildTrack(def)]));
  const racingLines = new Map<string, RacingLine[]>();

  const scene = new Container();
  app.stage.addChild(scene);
  /** Covers a change of screen, then clears. */
  const curtain = new Graphics().rect(-WORLD_WIDTH, -WORLD_HEIGHT, WORLD_WIDTH * 3, WORLD_HEIGHT * 3).fill(0x0b0c10);
  app.stage.addChild(curtain);
  // The whole world is always visible: scale to fit, keeping 16:9.
  const fit = (shift = { x: 0, y: 0 }): void => {
    const { width, height } = app.screen;
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    for (const node of [scene, curtain]) {
      node.scale.set(scale);
      node.position.set((width - WORLD_WIDTH * scale) / 2 + shift.x * scale, (height - WORLD_HEIGHT * scale) / 2 + shift.y * scale);
    }
  };
  app.renderer.on('resize', () => fit());
  fit();

  let paused = false;
  /** `mine`: for each player here, their place from P1 = 0. The same number, unless others play elsewhere. `players`: all of them, P1 first. */
  let current: { race: Race; view: RaceView; mine: readonly number[]; players: readonly HumanSetup[] } | null = null;
  /** Connections with other computers, in the desktop app only. */
  const link = window.turboGridLan ?? null;
  /** A game with other computers: this one decides (`host`) or follows (`guest`). */
  let host: { session: HostSession; addresses: string[] } | null = null;
  let guest: GuestSession | null = null;
  /** What the host has chosen, for its guests. */
  let away: RoomRace | null = null;
  const clock = (): number => performance.now() / 1000;
  let screen: Screen | null = null;
  /** The championship being played, or null for single races. */
  let championship: Championship | null = null;
  /** Seed of a championship about to begin with other computers: all of them see the first race already. */
  let season: number | null = null;
  /** The championship of the host, at a guest between two races. */
  let visited: Championship | null = null;
  /** With other computers, between two races: the players here can start. */
  let settled = false;
  let inPaddock = false;
  /** How long the results have been on screen (s). */
  let overFor = 0;
  let inGarage = false;
  /** The chosen track, drawn behind races and menus. */
  let scenery: { id: string; view: TrackView } | null = null;
  /** Luck of the next single race, for the weather by surprise: what the menus show is what will be raced. */
  let luck = Math.random();
  /** The race going on behind the main menus. */
  let demo: Demo | null = null;
  /** Player (from 0) whose controller went missing during the race. */
  let lost: number | null = null;

  const keyboard = new Keyboard(window);
  const gamepads = new Gamepads(() => navigator.getGamepads(), onPad, onPadLost);

  /** The next race of a championship. */
  function roundOf(running: Pick<Championship, 'difficulty' | 'laps' | 'weather' | 'seed' | 'results'>): RoomRace {
    const { difficulty, laps } = running;
    return { track: nextTrack(running), weather: nextWeather(running), difficulty, laps };
  }
  const humansOf = ({ competitors }: Championship): HumanSetup[] => competitors.flatMap(({ human }) => human ?? []);

  /** The race to come, as chosen here or by the host. */
  function chosenRace(): RoomRace {
    if (away) return away;
    if (championship) return roundOf(championship);
    if (season !== null) return roundOf({ ...settings, seed: season, results: [] });
    const { track, difficulty, laps, weather } = settings;
    return { track, weather: resolveWeather(weather, (tracks.get(track) as Track).theme, luck), difficulty, laps };
  }

  function showTrack(): TrackView {
    const { track: id, weather } = chosenRace();
    const track = tracks.get(id) as Track;
    if (scenery?.id === id && scenery.view.weather === weather) return scenery.view;
    stopDemo();
    scenery?.view.destroy();
    const view = createTrackView(track, weather);
    scenery = { id, view };
    scene.addChildAt(view.ground, 0);
    return view;
  }

  const linesOf = (track: Track): RacingLine[] => {
    const lines = racingLines.get(track.id) ?? buildRacingLines(track);
    racingLines.set(track.id, lines);
    return lines;
  };
  function stopDemo(): void {
    demo?.destroy();
    demo = null;
  }
  /** Another track or weather: the surprise changes too. */
  const raceChanged = (): void => {
    luck = Math.random();
    startDemo();
  };
  function startDemo(): void {
    const view = showTrack();
    if (demo || !settings.fullDetail) return;
    const track = tracks.get(chosenRace().track) as Track;
    demo = new Demo(track, linesOf(track), view, app.renderer, true);
    scene.addChildAt(demo.view, 1);
  }

  /** Screens are built when opened: they always show the current language and data. */
  function open(create: () => Screen, withDemo = false): void {
    current?.view.destroy();
    current = null;
    paused = false;
    lost = null;
    inGarage = false;
    inPaddock = false;
    settled = false;
    screen?.view.destroy({ children: true });
    curtain.alpha = 1;
    if (withDemo) startDemo();
    else {
      stopDemo();
      showTrack();
    }
    screen = create();
    scene.addChild(screen.view);
  }
  const openTitle = (): void => {
    disconnect();
    championship = null;
    open(() =>
      createTitleScreen({
        race: openSetup,
        championship: openChampionshipSetup,
        load: saves.isEmpty ? null : openLoad,
        network: openNetwork,
        records: openRecords,
        options: openOptions,
      }),
      true,
    );
  };
  const openRecords = (): void => open(() => createRecordsScreen(tracks, records, openTitle));
  const openSetup = (): void =>
    open(() => createSetupScreen(settings, tracks, records, { next: openGarage, back: host ? openMode : openTitle, trackChanged: raceChanged }), true);
  const garage = (start: () => void, back: () => void): void => {
    open(() => createGarageScreen(lobby, settings, (index) => gamepads.name(index), { start, back }));
    inGarage = true;
  };
  const isPresent = (device: DeviceId): boolean => isKeyboard(device) || gamepads.isConnected(padIndex(device) ?? -1);
  const openGarage = (): void => {
    const running = host && championship;
    lobby.roster = running ? humansOf(running) : (guest?.room?.championship?.roster ?? null);
    lobby.reopen();
    lobby.keepConnected(isPresent);
    if (host || guest) openSharedGarage();
    else garage(startRace, openSetup);
  };

  function disconnect(): void {
    host?.session.close();
    guest?.close();
    host = null;
    guest = null;
    away = null;
    visited = null;
    season = null;
    lobby.elsewhere = [];
    lobby.roster = null;
  }
  function openNetwork(): void {
    disconnect();
    championship = null;
    if (!link) {
      open(() => createNotice('network', ['networkOnlyApp'], openTitle));
      return;
    }
    open(() =>
      createNetworkScreen(link, {
        host: async () => {
          const addresses = await link.host({ name: link.computerName, build: BUILD, players: 0 });
          const on = {
            pause: (paused: boolean, by: string) => setPaused(paused, by),
            left: (name: string) => current?.view.tell(`${name} ${t('playerLeft')}`),
            shopped: () => autosave(),
          };
          host = { session: new HostSession(link, BUILD, on, clock), addresses };
          openMode();
        },
        join: async (address) => {
          await link.join(address);
          guest = follow(new GuestSession(link, BUILD, guestEvents, clock));
        },
        back: openTitle,
      }),
    );
  }
  /** The host decides what to play. Coming back here from the choices that follow, they are forgotten. */
  function openMode(): void {
    championship = null;
    season = null;
    open(() => createModeScreen({ race: openSetup, championship: openChampionshipSetup, resume: saves.isEmpty ? null : openLoad, back: openNetwork }));
  }
  const follow = (session: GuestSession): GuestSession => {
    lobby.reopen();
    lobby.players.length = 0;
    return session;
  };
  const guestEvents: ConstructorParameters<typeof GuestSession>[2] = {
    room: ({ race, championship: its }) => {
      const entered = away === null;
      const changed = !entered && JSON.stringify(away) !== JSON.stringify(race);
      away = race;
      // Another kind of game: everybody chooses again.
      const other = driversIn(its?.roster ?? null) !== driversIn(lobby.roster);
      if (entered || (other && !current && !visited)) openGarage();
      else if (changed && !current) showTrack();
    },
    race: (setup, mine) => {
      away = setup;
      beginRace(setup, mine, () => setup.players.map(() => () => IDLE), 'guest');
      if (current) guest?.show(current.race);
      findMissing();
    },
    events: (list) => {
      for (const event of list) if (current) onRaceEvent(event, current);
    },
    pause: (by) => {
      if (!current) return;
      paused = by !== null && current.race.phase !== 'over';
      current.view.pausedBy = by ?? '';
      if (!paused) lost = null;
    },
    garage: () => openGarage(),
    paddock: (running, mine) => {
      visited = running;
      away = roundOf(running);
      lobby.players.forEach((player, slot) => (player.pick = mine[slot] ?? null));
      if (isFinished(running)) openAwards(running);
      else openPaddock();
    },
    closed: (why) => {
      const celebrating = visited !== null && isFinished(visited) && !current;
      disconnect();
      // The prize-giving goes on, whatever the host does.
      if (celebrating) return;
      open(() => createNotice('networkClosed', [FAREWELL[why]], openNetwork));
    },
  };
  /** To compare two lists of drivers. The aids may change at any time. */
  const driversIn = (roster: readonly HumanSetup[] | null): string => JSON.stringify(roster?.map(({ name, car, color }) => [name, car, color]) ?? null);
  /** Whoever cannot drive in the shared race, because their controller is off, stops it: there is no other moment to notice. */
  function findMissing(): void {
    const slot = lobby.players.findIndex((p) => !isPresent(p.device));
    if (slot >= 0) stopFor(slot);
  }
  function stopFor(slot: number): void {
    if (guest) guest.askPause(true);
    else setPaused(true);
    lost = slot;
  }
  function openSharedGarage(): void {
    const back = !host ? openNetwork : championship ? openLoad : season !== null ? openChampionshipSetup : openSetup;
    open(() =>
      createGarageScreen(lobby, settings, (index) => gamepads.name(index), { start: () => undefined, back }, {
        you: () => guest?.room?.you ?? HOST,
        others: () => guest?.others ?? host?.session.remoteSeats ?? [],
        nameOf: (owner) => (guest ?? host?.session)?.nameOf(owner) ?? '',
        difficulty: () => chosenRace().difficulty,
        note: () => {
          if (host) {
            const { undecided } = host.session;
            if (undecided.length > 0) return `${t('roomWaiting')} ${undecided.join(', ')}`;
            return host.addresses.length > 0 ? `${t('roomAddress')} ${host.addresses.join('   /   ')}` : t('roomNoNetwork');
          }
          if (guest?.room?.racing) return t('roomRacing');
          const race = chosenRace();
          const number = TRACKS.findIndex((def) => def.id === race.track);
          const round = guest?.room?.championship?.round;
          return [...(round ? [`${t('championship')}, ${t('round').toLowerCase()} ${round} ${t('of')} ${ROUNDS}`] : []), `${number + 1}. ${t(race.track as TextKey)}`, t(race.difficulty), `${race.laps} ${t('laps').toLowerCase()}`, t(race.weather)].join('      ');
        },
      }),
    );
    inGarage = true;
  }
  /** Players sitting here, for the other computers. */
  const seatsHere = (): Seat[] =>
    lobby.players.map(({ ready, pick }, i) => {
      const setup = settings.players[i] as PlayerSetup;
      return { ...setup, ...lobby.roster?.[pick ?? -1], aids: setup.aids, ready, pick };
    });
  /** Set if the host plays a championship. */
  function championshipHere(): RoomChampionship | null {
    if (championship) return { round: Math.min(ROUNDS, championship.results.length + 1), roster: humansOf(championship) };
    return season === null ? null : { round: 1, roster: null };
  }
  /** Everybody is in: the championship begins, or goes on. */
  function enterChampionship(session: HostSession): void {
    if (!championship) {
      championship = createChampionship({ ...settings, seed: season ?? 0 }, session.players);
      season = null;
      lobby.players.forEach((player, slot) => (player.pick = slot));
      lobby.roster = humansOf(championship);
      autosave();
    }
    session.openPaddock(championship);
    openPaddock();
  }

  /** Every frame: what the players do in the garage is told to the others, and theirs is seen here. */
  function updateRoom(): void {
    const others = guest?.others ?? host?.session.remoteSeats;
    if (!others) return;
    lobby.elsewhere = others;
    // Two players never have the same colour: who came later changes.
    const you = guest?.room?.you ?? HOST;
    if (!current) lobby.makeRoom(others.filter(({ owner }) => owner < you));
    guest?.update(seatsHere());
    // From the workshop too: who goes back there is no longer ready.
    if (guest && visited && !current) guest.settle(visited.results.length, settled, visitors(visited));
    if (!host) return;
    host.session.update(seatsHere(), chosenRace(), championshipHere());
    const players = lobby.players.length + others.length;
    if (players !== announced) link?.describe({ name: link.computerName, build: BUILD, players });
    announced = players;
    if (inGarage && host.session.canStart) {
      if (championship || season !== null) enterChampionship(host.session);
      else startRace();
    } else if (inPaddock && settled && host.session.unsettled.length === 0) startRace();
  }
  let announced = -1;
  /** Competitors of the players here. */
  const visitors = (running: Championship): Championship['competitors'] => lobby.players.flatMap(({ pick }) => running.competitors[pick ?? -1] ?? []);
  /** Between two races, what the host has to know about the others. */
  function newsOf(session: HostSession, running: Championship): string {
    const { unsettled, arriving, absent } = session;
    if (settled && unsettled.length > 0) return `${t('roomWaiting')} ${unsettled.join(', ')}`;
    if (arriving.length > 0) return `${t('roomArriving')} ${arriving.join(', ')}`;
    if (absent.length > 0) return `${t('roomAbsent')} ${absent.map((i) => running.competitors[i]?.human?.name || `P${i + 1}`).join(', ')}`;
    return '';
  }

  const openChampionshipSetup = (): void => {
    championship = null;
    season = host ? Math.floor(Math.random() * 2 ** 31) : null;
    open(() => createChampionshipSetup(settings, { next: host ? openGarage : openChampionshipGarage, back: host ? openMode : openTitle }));
  };
  const openChampionshipGarage = (): void => {
    lobby.reopen();
    lobby.keepConnected(isPresent);
    garage(() => {
      const seed = Math.floor(Math.random() * 2 ** 31);
      championship = createChampionship({ ...settings, seed }, settings.players.slice(0, lobby.players.length));
      autosave();
      openPaddock();
    }, openChampionshipSetup);
  };
  const openLoad = (): void => {
    championship = null;
    open(() =>
      createLoadScreen(saves, settings.language, {
        load: (saved) => {
          championship = saved;
          if (host) openGarage();
          else seatPlayers(openPaddock, openTitle);
        },
        back: host ? openMode : openTitle,
      }),
    );
  };
  /** The players of a running championship take their places again, from P1 on. */
  function seatPlayers(then: () => void, back: () => void): void {
    const humans = championship ? humansOf(championship) : [];
    adoptPlayers(settings, humans);
    save();
    lobby.players.length = 0;
    lobby.reopen(humans.length);
    garage(then, back);
  }
  const autosave = (): void => {
    if (championship) saves.write('auto', championship, Date.now());
  };
  const openPaddock = (): void => {
    const running = visited ?? championship;
    if (!running) return;
    const online = host?.session ?? guest;
    open(() =>
      createPaddock(running, tracks, {
        race: () => {
          // With other computers, the race starts when everybody has said so.
          if (online) {
            settled = !settled;
            return;
          }
          // Somebody's controller may have been switched off since the last race.
          if (lobby.players.every((p) => isPresent(p.device))) startRace();
          else seatPlayers(startRace, openPaddock);
        },
        workshop: () =>
          open(() =>
            createWorkshop(
              running,
              lobby,
              () => {
                autosave();
                openPaddock();
              },
              online ? lobby.players.flatMap(({ pick }) => pick ?? []) : undefined,
            ),
          ),
        save: guest
          ? null
          : () =>
              open(() =>
                createSaveScreen(saves, settings.language, {
                  save: (slot) => saves.write(slot, running, Date.now()),
                  back: openPaddock,
                }),
              ),
        title: guest ? openNetwork : openTitle,
      }, online && {
        settled: () => settled,
        note: () => (host ? newsOf(host.session, running) : ''),
      }),
    );
    inPaddock = true;
  };
  const openOptions = (): void =>
    open(() =>
      createOptionsScreen(
        settings,
        {
          audio: () => audio.setVolumes(settings),
          engine: () => audio.setEngine(settings.engine),
          impact: () => audio.setImpact(settings.impact),
          keys: () => open(() => createKeysScreen(settings.keys, save, openOptions)),
          language: () => {
            setLanguage(settings.language);
            openOptions();
          },
        },
        openTitle,
      ),
    );

  /** What a player here does with their device. */
  const inputOf = (slot: number): Command => {
    // Read from the player each time: a reconnected controller may have another number.
    const player = lobby.players[slot];
    if (!player) return IDLE;
    return lobby.players.length === 1 ? anyCommand(keyboard, gamepads, settings.keys) : deviceCommand(player.device, keyboard, gamepads, settings.keys);
  };

  function startRace(): void {
    const here = lobby.players.map((_, slot): Controller => () => inputOf(slot));
    const players = lobby.players.map((_, slot) => {
      const { name, car, color, aids } = settings.players[slot] as PlayerSetup;
      return { name, car, color, aids };
    });
    // The race itself is deterministic; only this luck is not.
    const setup: RaceSetup = {
      ...chosenRace(),
      ...drawLuck(Math.random),
      players: host?.session.players ?? players,
      ...(championship && { grid: gridOf(championship) }),
    };
    setup.players.forEach(({ aids }, i) => {
      const saved = championship?.competitors[i]?.human;
      if (saved) saved.aids = aids;
    });
    const role = championship ? 'championship' : host ? 'host' : 'alone';
    beginRace(setup, host?.session.placesOf(HOST) ?? [...players.keys()], () => host?.session.inputs(here) ?? here, role);
    if (!host || !current) return;
    host.session.start(setup, current.race);
    findMissing();
  }

  function beginRace(setup: RaceSetup, mine: readonly number[], inputs: () => readonly Controller[], role: RaceRole): void {
    keyboard.releaseAll();
    current?.view.destroy();
    screen?.view.destroy({ children: true });
    screen = null;
    inGarage = false;
    inPaddock = false;
    settled = false;
    stopDemo();
    curtain.alpha = 1;
    const ground = showTrack();
    const track = tracks.get(setup.track) as Track;
    const { race, field } = createRace(setup, track, linesOf(track), inputs(), tuning);
    race.here = mine.flatMap((place) => race.players[place] ?? []);
    current = { race, view: new RaceView(race, field, settings, app.renderer, ground, setup.grid ? pointsFor : null, role), mine, players: setup.players };
    scene.addChild(current.view.view);
    overFor = 0;
    paused = false;
    lost = null;
  }

  /** A car put back on track starts straight, whatever keys were held or lost against the wall. */
  function freeSteering(slot: number): void {
    const player = lobby.players[slot];
    if (!player) return;
    for (const set of KEY_SET_IDS) {
      if (lobby.players.length > 1 && player.device !== set) continue;
      for (const action of ['left', 'right', 'brake'] as const) keyboard.release(settings.keys[set][action]);
    }
  }

  function onRaceEvent(event: RaceEvent, { race, view, mine, players }: NonNullable<typeof current>): void {
    audio.onEvent(event, race);
    view.onEvent(event);
    if (event.type === 'over' && championship) finishRound(championship, race);
    if (event.type === 'reset') freeSteering(mine.indexOf(race.players.indexOf(event.car)));
    if (event.type !== 'lap' || !event.best) return;
    const place = race.players.indexOf(event.car);
    const setup = players[place];
    if (!setup || !mine.includes(place)) return;
    const lap = { time: event.time, car: setup.car, difficulty: chosenRace().difficulty, name: setup.name };
    if (records.submit(race.world.track.id, lap)) view.announceRecord(event.car);
  }

  /** The result counts, and is saved, as soon as the race is over: even if the window is closed now. */
  function finishRound(running: Championship, race: Race): void {
    // Grid places back to competitors
    const grid = gridOrder(running);
    recordRace(running, race.standings.map((car) => grid[car] ?? car));
    if (isFinished(running)) saves.clear('auto');
    else autosave();
  }

  function menuPress(device: DeviceId, action: MenuAction): void {
    if (current) {
      // Return in any case: the same press must not reach the screen that opens now.
      if (action === 'confirm') goOn();
      return;
    }
    if (!screen) return;
    audio.onMenu(action);
    screen.press(device, action);
    save();
  }

  /**
   * After the finish line: first to the results, then out of them. Returns false while somebody is racing.
   * Not at once: whoever was pressing boost at the finish must not skip anything.
   */
  function goOn(): boolean {
    if (!current || paused) return false;
    const { race } = current;
    if (race.phase === 'over') {
      // The guests stay until the host moves on.
      if (overFor > READING_TIME && !guest) leave();
      return true;
    }
    if (race.waiting === null) return false;
    if (race.waiting > READING_TIME && !guest) race.conclude();
    return true;
  }

  /** `by`: the computer that asked, if it is another one. */
  function setPaused(on: boolean, by = ''): void {
    if (!current) return;
    paused = on && current.race.phase !== 'over';
    current.view.pausedBy = by;
    if (!paused) lost = null;
    host?.session.setPaused(paused ? by || (link?.computerName ?? '') : null);
  }
  function togglePause(): void {
    // Everybody stops together: the host says when.
    if (guest) guest.askPause(!paused);
    else setPaused(!paused);
  }

  /** With company, a race can be dropped only from the pause or at the end: not by a slip of the thumb. */
  const canLeave = (): boolean => current !== null && (paused || current.race.phase === 'over');
  const restart = (): void => {
    if (championship || guest) return;
    if (canLeave() || (current && lobby.players.length === 1 && !host)) {
      luck = Math.random();
      startRace();
    }
  };
  const leave = (): void => {
    if (!canLeave()) return;
    if (guest) openNetwork();
    else if (host && championship) {
      host.session.openPaddock(championship);
      if (isFinished(championship)) openAwards(championship);
      else openPaddock();
    } else if (host) {
      luck = Math.random();
      host.session.backToGarage();
      openGarage();
    } else if (!championship) {
      luck = Math.random();
      openSetup();
    } else if (isFinished(championship)) openAwards(championship);
    else openPaddock();
  };
  const openAwards = (finished: Championship): void => open(() => createAwards(finished, openTitle));

  function onPad(index: number, action: PadAction): void {
    audio.unlock();
    const device: DeviceId = `pad${index}`;
    if (!current) {
      const meaning = padMenuAction(action);
      if (meaning) menuPress(device, meaning);
      return;
    }
    const missing = lost === null ? undefined : lobby.players[lost];
    if (missing && lobby.players.every((p) => p.device !== device || p === missing)) {
      // The first button only gives the car back to its player.
      missing.device = device;
      lost = null;
      return;
    }
    if (action === 'start' && !goOn()) togglePause();
    if (action === 'top') restart();
    if (action === 'back') leave();
    if (action === 'confirm') menuPress(device, 'confirm');
  }

  function onPadLost(index: number): void {
    const slot = lobby.players.findIndex((p) => p.device === `pad${index}`);
    if (slot < 0) return;
    if (!current) {
      // Elsewhere the places are fixed: they are checked before the next race.
      if (inGarage) lobby.keepConnected((device) => device !== `pad${index}`);
    } else if (current.race.phase !== 'over') stopFor(slot);
  }

  keyboard.onType = (key) => {
    const taken = !current && (lobby.type(key) || (screen?.type?.(key) ?? false));
    if (taken) save();
    return taken;
  };
  keyboard.onCode = (code) => screen?.capture?.(code) ?? false;
  onMenuKeys(keyboard, menuPress);
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('KeyQ', leave);
  keyboard.onPress('Escape', () => {
    if (current) {
      if (!goOn()) togglePause();
    }
    // In the garage Esc first takes back the choices of the players at the keyboard.
    else menuPress(lobby.players.findLast((p) => isKeyboard(p.device))?.device ?? 'wasd', 'back');
  });
  let musicBefore = settings.music || MAX_VOLUME;
  keyboard.onPress('KeyM', () => {
    if (settings.music > 0) musicBefore = settings.music;
    settings.music = settings.music > 0 ? 0 : musicBefore;
    save();
    audio.setVolumes(settings);
  });
  keyboard.onPress('KeyN', () => {
    settings.engine = nextOf(ENGINE_IDS, settings.engine);
    save();
    audio.setEngine(settings.engine);
  });
  document.addEventListener('visibilitychange', () => keyboard.releaseAll());
  openTitle();

  const stepper = new FixedStepper(SIM_DT, () => {
    if (!current) return;
    current.view.beforeStep();
    const events = current.race.step();
    host?.session.afterStep(events);
    for (const event of events) onRaceEvent(event, current);
  });
  let alpha = 1;
  app.ticker.add((ticker) => {
    const seconds = ticker.elapsedMS / 1000;
    gamepads.poll();
    updateRoom();
    if (current) {
      if (guest) {
        // The race is run elsewhere: here it only follows.
        guest.drive(lobby.players.map((_, slot) => inputOf(slot)));
        alpha = 1;
      } else if (!paused) alpha = stepper.advance(seconds);
      if (current.race.phase === 'over') overFor += seconds;
      current.view.update(alpha, paused, seconds, lost === null ? null : (current.mine[lost] ?? lost) + 1);
      fit(settings.shake && !paused ? current.view.shake : undefined);
    }
    demo?.update(seconds);
    if (scenery && !paused) scenery.view.update(seconds, settings.fullDetail, !settings.shake);
    screen?.update?.();
    curtain.alpha = Math.max(0, curtain.alpha - seconds / 0.3);
    curtain.visible = curtain.alpha > 0;
    audio.update(current?.race ?? null, paused, scenery?.view.weather ?? 'sun');
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    const retune = (): void => {
      if (!current) return;
      Object.assign(current.race.world.tuning, underWeather(tuning, scenery?.view.weather ?? 'sun'));
      current.race.world.retune();
    };
    keyboard.onPress('KeyT', createTuningPanel(tuning, retune));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current?.race, audio, lobby, settings, saves, championship: () => championship, room: () => host?.session ?? guest } });
  }
}

void start();
