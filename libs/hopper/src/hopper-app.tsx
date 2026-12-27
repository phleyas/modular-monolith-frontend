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
  type Slot,
} from './features/game/session/save';
import { HopperMenu, type MenuRow } from './features/menu/ui/menu';
import { runStored } from './hopper-runtime';
import { toDef } from './shared/level/level';
import { generateLevel } from './shared/level/generate';
import type { LevelDef } from './shared/level/types';
import { deleteLevel, listLevels, saveLevel } from './shared/storage/levels';

const blank = (): LevelDef => ({ id: crypto.randomUUID(), name: '', platforms: [], gems: [], slimeXs: [] });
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
  const playRandom = async () => {
    const draft = { ...blank(), ...toDef(generateLevel(Math.floor(Math.random() * 2 ** 32))) };
    if ((await runStored(startRandom(draft), setError)).ok) resumeRandom(draft);
  };
  const keep = async (draft: LevelDef) => {
    const name = window.prompt('Level name', draft.name)?.trim();
    if (!name) return;
    if ((await runStored(saveLevel({ ...draft, name }), window.alert)).ok) menu();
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
    return (
      <GameScreen
        key={draft?.id ?? screen.slot.key}
        name={levelName(screen, levels)}
        slot={screen.slot}
        onMenu={menu}
        onNext={random || lastLevel ? playRandom : nextLevel}
        nextLabel={lastLevel ? 'Random level' : undefined}
        onSave={draft && (() => keep(draft))}
        onEdit={draft && (() => setScreen({ t: 'edit', def: draft }))}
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
