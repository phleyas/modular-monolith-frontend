import { Effect, Option } from 'effect';
import { useEffect, useState } from 'react';
import { LevelEditor } from './features/editor/ui/level-editor';
import { GameScreen } from './features/game/ui/game-screen';
import {
  draftSlot,
  levelSlot,
  loadResult,
  randomSlot,
  resetGame,
  resumableRandom,
  startRandom,
  saveGame,
  stashPlace,
  recallPlace,
  forgetPlaces,
  arrive,
  letGo,
  placeKey,
  type Slot,
} from './features/game/session/save';
import { HopperMenu, type MenuRow } from './features/menu/ui/menu';
import { runStored } from './hopper-runtime';
import { customLevel, type Level, toDef } from './shared/level/level';
import { initialState } from './features/game/sim/game';
import type { GameState } from './features/game/data/world';
import { caveSeed, dropX, generateLevel, levelOf, nextSeed, openReturn } from './shared/level/generate';
import type { LevelDef, Realm } from './shared/level/types';
import type { Travel } from './features/game/run-game';
import { deleteLevel, listLevels, saveLevel } from './shared/storage/levels';

// travel is for random levels only: a level saved or edited from one plays like any other
const settled = ({
  realm: _realm,
  exitX: _exitX,
  spawnX: _spawnX,
  emerge: _emerge,
  seed: _seed,
  from: _from,
  ...def
}: LevelDef): LevelDef => def;
const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
// a generated level has an id made from what it is, so two players who reach it separately find each other there
const randomDef = (level: Level): LevelDef => ({
  ...blank(),
  ...toDef(level),
  ...(level.seed === undefined ? {} : { id: `random:${level.realm}:${level.seed}` }),
});
const loadRows = Effect.fn('Hopper.loadRows')(function* () {
  const defs = yield* listLevels();
  return yield* Effect.forEach(defs, def =>
    Effect.map(loadResult(levelSlot(def)), (result): MenuRow => ({ def, result }))
  );
});
const showRows = (
  setLevels: (rows: MenuRow[]) => void,
  setSavedRandom: (def: Option.Option<LevelDef>) => void,
  setError: (message: string) => void
) =>
  runStored(Effect.all([loadRows(), resumableRandom]), setError).then(loaded => {
    if (!loaded.ok) return;
    setLevels(loaded.value[0]);
    setSavedRandom(loaded.value[1]);
  });

const levelName = ({ at, random, draft }: Extract<Screen, { t: 'play' }>, levels: MenuRow[]) => {
  if (at !== undefined) return levels[at].def.name;
  if (random) return draft?.name || 'Random level';
  return draft?.name || 'Untitled level';
};

type Screen =
  | { t: 'menu' }
  | { t: 'play'; slot: Slot; at?: number; draft?: LevelDef; random?: boolean }
  | { t: 'edit'; def: LevelDef };

export function HopperApp() {
  const [screen, setScreen] = useState<Screen>({ t: 'menu' });
  const [levels, setLevels] = useState<MenuRow[]>([]);
  const [savedRandom, setSavedRandom] = useState<Option.Option<LevelDef>>(Option.none());
  const [error, setError] = useState('');
  const refresh = () => showRows(setLevels, setSavedRandom, setError);
  useEffect(() => {
    if (screen.t === 'menu') void showRows(setLevels, setSavedRandom, setError);
  }, [screen]);
  const menu = () => setScreen({ t: 'menu' });

  const play = (index: number) => setScreen({ t: 'play', slot: levelSlot(levels[index].def), at: index });
  const restart = async (index: number) => {
    await runStored(resetGame(levelSlot(levels[index].def)), setError);
    play(index);
  };
  const tryOut = async (draft: LevelDef) => {
    const slot = draftSlot(draft);
    await runStored(resetGame(slot), setError);
    setScreen({ t: 'play', slot, draft });
  };
  const resumeRandom = (draft: LevelDef) => setScreen({ t: 'play', slot: randomSlot(draft), draft, random: true });
  const randomSeed = () => Math.floor(Math.random() * 2 ** 32);
  // a new run (the portal, or the menu) leaves the levels of the last one behind for good
  const startNew = async (level: Level) => {
    await runStored(forgetPlaces, setError);
    const draft = randomDef(level);
    if ((await runStored(startRandom(draft), setError)).ok) resumeRandom(draft);
  };
  const playRandom = () => startNew(generateLevel(randomSeed()));
  // the portal leads on to a new level of the same kind; random levels saved before kinds had none
  // and the same one for everyone who finishes this level
  const nextRandom = (realm?: Realm, seed?: number) => {
    if (!realm) return playRandom();
    return startNew(levelOf(realm, seed === undefined ? randomSeed() : nextSeed(seed)));
  };
  // a pit always leads down to its own cave, and that cave's exit back up out of the same pit; each level is kept
  // as it was left (gems, slimes, cubes) and found again on the way back
  const travel = async ({ realm, x: fellAtX, pitX: fellPitX }: Travel, def: LevelDef, state: GameState) => {
    const seed = def.seed ?? randomSeed();
    const pitX = fellPitX ?? fellAtX;
    const pitW = def.pits?.find(pit => pit.x === pitX)?.w ?? 0;
    const back = def.from ? openReturn(def.from.seed, def.from.pitX) : levelOf('open', randomSeed(), fellAtX);
    const target =
      realm === 'cave'
        ? { ...levelOf('cave', caveSeed(seed, pitX, pitW), dropX(fellAtX, pitX, pitW)), from: { seed, pitX } }
        : back;
    const next = randomDef(target);
    const kept = await runStored(
      Effect.gen(function* () {
        if (def.seed !== undefined) yield* stashPlace(placeKey(def), { def, state: letGo(state) });
        return yield* recallPlace(placeKey(next));
      }),
      setError
    );
    if (!kept.ok) return;
    const place = Option.getOrUndefined(kept.value);
    const there = place ? { ...place.def, ...next, id: place.def.id } : next;
    if (!(await runStored(startRandom(there), setError)).ok) return;
    if (place)
      await runStored(saveGame(randomSlot(there), arrive(place.state, initialState(0, customLevel(there)))), setError);
    resumeRandom(there);
  };
  const keep = async (draft: LevelDef) => {
    const name = window.prompt('Level name', draft.name)?.trim();
    if (!name) return;
    if ((await runStored(saveLevel({ ...settled(draft), name }), window.alert)).ok) menu();
  };
  const follow = async (def: LevelDef) => {
    const at = levels.findIndex(row => row.def.id === def.id);
    if (at >= 0) return restart(at);
    if ((await runStored(startRandom(def), setError)).ok) resumeRandom(def);
  };

  if (screen.t === 'play') {
    const { draft, random, at } = screen;
    const lastLevel = at !== undefined && at + 1 >= levels.length;
    const nextLevel = at === undefined ? undefined : () => restart(at + 1);
    const onNext = lastLevel ? playRandom : nextLevel;
    return (
      <GameScreen
        key={draft?.id ?? screen.slot.key}
        name={levelName(screen, levels)}
        slot={screen.slot}
        onMenu={menu}
        onNext={random ? () => nextRandom(draft?.realm, draft?.seed) : onNext}
        onTravel={random && draft ? (t, state) => travel(t, draft, state) : undefined}
        nextLabel={lastLevel ? 'Random level' : undefined}
        onSave={draft && (() => keep(draft))}
        onEdit={draft && (() => setScreen({ t: 'edit', def: settled(draft) }))}
        onFollow={follow}
      />
    );
  }
  if (screen.t === 'edit') return <LevelEditor initial={screen.def} onClose={menu} onPlay={tryOut} />;
  return (
    <HopperMenu
      levels={levels}
      savedRandom={savedRandom}
      error={error}
      onResumeRandom={resumeRandom}
      onPlayRandom={playRandom}
      onCreate={() => setScreen({ t: 'edit', def: blank() })}
      onPlay={play}
      onRestart={restart}
      onEdit={def => setScreen({ t: 'edit', def })}
      onReset={async level => {
        await runStored(resetGame(levelSlot(level)), setError);
        await refresh();
      }}
      onDelete={async level => {
        if (!window.confirm(`Delete "${level.name}"?`)) return;
        await runStored(deleteLevel(level.id), setError);
        await refresh();
      }}
    />
  );
}
