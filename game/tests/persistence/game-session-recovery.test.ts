import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameSession } from '../../src/application/game-session';
import { useGameStore } from '../../src/application/game-store';
import type { SaveEnvelope } from '../../src/application/ports/save-repository';
import type { GameState } from '../../src/domain/model/game-state';
import { SaveDatabase } from '../../src/infrastructure/persistence/database';
import { SaveConflictError, SaveValidationError, UnsupportedSaveVersionError } from '../../src/infrastructure/persistence/errors';
import { decodeSave, encodeSave } from '../../src/infrastructure/persistence/import-export';
import { IndexedDbSaveRepository } from '../../src/infrastructure/persistence/indexeddb-save-repository';
import {
  fixtureExecutor,
  fixtureGameplayContent,
  makePendingEvent,
  makePlanningDay1,
  makeReviewDay1,
} from '../../src/testing/day-fixtures';
import { characterConfig } from './fixtures';

// Mọi test ở đây chạy bằng fixtureExecutor và fake-indexeddb, không phải engine thật.
const content = fixtureGameplayContent.registry;
const now = () => '2026-12-13T03:00:00.000Z';

let database: SaveDatabase;
let repository: IndexedDbSaveRepository;
let databaseNumber = 0;

beforeEach(() => {
  databaseNumber += 1;
  database = new SaveDatabase(`session-recovery-test-${databaseNumber}`);
  repository = new IndexedDbSaveRepository(database);
  useGameStore.setState({ state: null, status: 'loading', error: null, hasLoaded: false });
});

afterEach(async () => {
  await database.delete();
});

function envelope(state: GameState): SaveEnvelope {
  return { schemaVersion: 1, appVersion: '0.1.0', savedAt: now(), state };
}

/** Lượt khác, đóng vai file người chơi mang từ máy khác sang. */
function fileSave(state: GameState = makeReviewDay1()): SaveEnvelope {
  state.meta.runId = 'file-run';
  return envelope(state);
}

function newSession(executor = fixtureExecutor) {
  return new GameSession(repository, content, { now, executor, replacer: repository });
}

async function startedSession(state: GameState | null = makePlanningDay1(), executor = fixtureExecutor) {
  if (state !== null) await repository.commit(envelope(state), null);
  const session = newSession(executor);
  await session.initialize();
  return session;
}

const store = () => useGameStore.getState();
const rawValue = async (key: 'current' | 'backup' | 'quarantine') => (await database.snapshots.get(key))?.value;

/** Phần gameplay của state, bỏ runId/revision vì hai trường này luôn được cấp lại. */
function gameplay(state: GameState | null | undefined) {
  if (!state) return state;
  return { ...state, meta: { ...state.meta, runId: '', revision: 0 } };
}

describe('importSave', () => {
  it.each([
    ['review ngày 1', makeReviewDay1],
    ['event đang chờ', makePendingEvent],
  ])('nhập file %s giữ nguyên gameplay và RNG, kể cả sau reload', async (_name, make) => {
    const session = await startedSession();

    expect(await session.importSave(decodeSave(encodeSave(fileSave(make()))))).toEqual({ ok: true });

    expect(gameplay(store().state)).toEqual(gameplay(make()));
    expect(store()).toMatchObject({ status: 'ready', error: null, hasLoaded: true });
    expect(store().state?.meta.runId).not.toBe('file-run');
    expect((await repository.loadBackup())?.state).toEqual(makePlanningDay1());

    const imported = store().state;
    await newSession().initialize();
    expect(store().state).toEqual(imported);
    expect(store().state?.random).toEqual(make().random);
  });

  it('nhập được trên máy chưa có bản lưu và chơi tiếp được', async () => {
    const session = await startedSession(null);
    expect(await session.importSave(fileSave())).toEqual({ ok: true });
    expect(await session.bindDayActions(store().state!).acknowledgeDay()).toEqual({ ok: true });
    expect((await repository.load())?.state.clock).toEqual({ day: 2, phase: 'planning' });
  });

  it('chưa load xong hoặc chưa gắn replacer thì không ghi gì', async () => {
    await repository.commit(envelope(makePlanningDay1()), null);
    const before = await database.snapshots.toArray();
    expect(await newSession().importSave(fileSave())).toMatchObject({ ok: false });

    const withoutReplacer = new GameSession(repository, content, { now });
    await withoutReplacer.initialize();
    expect(await withoutReplacer.importSave(fileSave())).toMatchObject({ ok: false });
    expect(await database.snapshots.toArray()).toEqual(before);
  });

  it('file hỏng hoặc thuộc schema tương lai bị chặn khi đọc', () => {
    expect(() => decodeSave('{')).toThrow(SaveValidationError);
    expect(() => decodeSave(JSON.stringify({ ...fileSave(), schemaVersion: 2 }))).toThrow(UnsupportedSaveVersionError);
  });

  it.each([
    ['khác content', (save: SaveEnvelope) => { save.state.meta.contentVersion = 'future'; }],
    ['khác rules', (save: SaveEnvelope) => { save.state.meta.rulesVersion = 'future'; }],
    ['sai dữ liệu dù bỏ qua decodeSave', (save: SaveEnvelope) => { save.state.character.energy = 101; }],
    ['thiếu state dù bỏ qua decodeSave', (save: SaveEnvelope) => { (save as { state: unknown }).state = null; }],
  ])('bản nhập %s bị từ chối, bản cũ giữ nguyên', async (_name, breakSave) => {
    const session = await startedSession();
    const before = await database.snapshots.toArray();
    const save = fileSave();
    breakSave(save);

    expect(await session.importSave(save)).toMatchObject({ ok: false });

    expect(store()).toEqual({ state: makePlanningDay1(), status: 'ready', error: null, hasLoaded: true });
    expect(await database.snapshots.toArray()).toEqual(before);
  });

  it('bản đang lưu khác rules được giữ nguyên trong quarantine khi nhập bản khác', async () => {
    const incompatible = makePlanningDay1();
    incompatible.meta.rulesVersion = 'future';
    const session = await startedSession(incompatible);
    expect(store().hasLoaded).toBe(false);

    expect(await session.importSave(fileSave())).toEqual({ ok: true });

    expect(await rawValue('quarantine')).toEqual(envelope(incompatible));
    expect(await rawValue('backup')).toBeUndefined();
    expect(store()).toMatchObject({ status: 'ready', error: null, hasLoaded: true });
  });

  it('lỗi ghi không publish và giữ ứng viên cứu hộ; nhập lại thành công', async () => {
    const session = await startedSession();
    vi.spyOn(repository, 'commit').mockRejectedValueOnce(new Error('Không đủ dung lượng'));
    await session.bindDayActions(store().state!).executeDay('fixture-study');
    const pending = session.getPendingSave();
    const before = store();

    const replace = vi.spyOn(repository, 'replace').mockRejectedValueOnce(new Error('Ổ đầy'));
    expect(await session.importSave(fileSave())).toEqual({ ok: false, message: 'Ổ đầy' });
    expect(store()).toEqual(before);
    expect(session.getPendingSave()).toEqual(pending);

    expect(await session.importSave(fileSave())).toEqual({ ok: true });
    expect(replace).toHaveBeenCalledTimes(2);
    expect(session.getPendingSave()).toBeNull();
    expect(store()).toMatchObject({ status: 'ready', error: null });
  });

  it('bấm hai lần chỉ thay một lần, lượt gốc vẫn ở backup', async () => {
    const session = await startedSession();
    const results = await Promise.all([session.importSave(fileSave()), session.importSave(fileSave())]);
    expect(results).toEqual([{ ok: true }, { ok: false, message: new SaveConflictError().message }]);
    expect((await repository.loadBackup())?.state).toEqual(makePlanningDay1());
    expect(store()).toMatchObject({ status: 'ready', error: null });
  });

  // Màn hình cũ ở revision 1. File ở revision 0 hoặc 1 là hai trường hợp dễ trùng số nhất.
  it.each([0, 1])('lệnh bấm từ màn hình trước khi nhập bị từ chối (file ở revision %i)', async (revision) => {
    const executor = vi.fn(fixtureExecutor);
    const session = await startedSession(makeReviewDay1(), executor);
    const oldActions = session.bindDayActions(store().state!);
    const save = fileSave();
    save.state.meta.revision = revision;
    expect(await session.importSave(save)).toEqual({ ok: true });
    const imported = await repository.load();

    expect(await oldActions.acknowledgeDay()).toMatchObject({ ok: false });
    expect(executor).not.toHaveBeenCalled();
    expect(await repository.load()).toEqual(imported);
  });

  it('tab còn giữ lượt cũ không ghi đè được bản vừa nhập', async () => {
    const session = await startedSession();
    await session.importSave(fileSave(makePlanningDay1()));
    const oldTab = makeReviewDay1();
    await expect(repository.commit(envelope(oldTab), { runId: 'fixture-run', revision: 0 }))
      .rejects.toBeInstanceOf(SaveConflictError);
  });

  it('tab khác vừa thay lượt chơi thì command và lệnh nhập ở tab này bị chặn', async () => {
    const session = await startedSession();
    await repository.replace(fileSave(), { runId: 'fixture-run', revision: 0 }, 'backup');

    const conflict = { ok: false, message: new SaveConflictError().message };
    expect(await session.bindDayActions(store().state!).executeDay('fixture-study')).toEqual(conflict);
    expect(await session.importSave(fileSave())).toEqual(conflict);
    expect(await repository.load()).toEqual(fileSave());
  });

  it.each([['nhập trước', true], ['tạo mới trước', false]])(
    'gọi cùng lúc với tạo nhân vật (%s): chỉ bên đầu tiên ghi, không kẹt trạng thái lưu',
    async (_name, importFirst) => {
      const session = await startedSession(null);
      const doImport = () => session.importSave(fileSave());
      const doCreate = () => session.startNewGame(characterConfig);
      await Promise.all(importFirst ? [doImport(), doCreate()] : [doCreate(), doImport()]);

      expect(store().state?.character.name).toBe(importFirst ? makeReviewDay1().character.name : characterConfig.name);
      expect((await repository.load())?.state).toEqual(store().state);
      expect(store().status).not.toBe('saving');
      expect(await database.snapshots.count()).toBe(1);
    },
  );
});

describe('restoreBackup', () => {
  it('quay về bản trước, và phục hồi lần nữa thì lấy lại bản vừa bị thay', async () => {
    const session = await startedSession();
    await session.bindDayActions(store().state!).executeDay('fixture-study');
    const played = store().state;

    expect(await session.restoreBackup()).toEqual({ ok: true });
    expect(gameplay(store().state)).toEqual(gameplay(makePlanningDay1()));
    expect((await repository.load())?.state).toEqual(store().state);

    expect(await session.restoreBackup()).toEqual({ ok: true });
    expect(gameplay(store().state)).toEqual(gameplay(played));
  });

  it('không có backup hoặc backup hỏng thì báo lỗi và không đổi dữ liệu', async () => {
    const session = await startedSession();
    expect(await session.restoreBackup()).toEqual({ ok: false, message: 'Chưa có bản sao lưu để phục hồi.' });

    await database.snapshots.put({ key: 'backup', value: { broken: true } });
    const before = await database.snapshots.toArray();
    expect(await session.restoreBackup()).toMatchObject({ ok: false });
    expect(await database.snapshots.toArray()).toEqual(before);
    expect(store()).toEqual({ state: makePlanningDay1(), status: 'ready', error: null, hasLoaded: true });
  });

  it.each([
    ['hỏng', { schemaVersion: 1, state: { broken: true } }],
    ['thuộc schema tương lai', { ...envelope(makePlanningDay1()), schemaVersion: 2 }],
  ])('current %s: phục hồi xong chơi tiếp được, bản cũ nằm nguyên trong quarantine', async (_name, broken) => {
    await database.snapshots.bulkPut([
      { key: 'current', value: broken },
      { key: 'backup', value: envelope(makeReviewDay1()) },
    ]);
    const session = await startedSession(null);
    expect(store()).toMatchObject({ status: 'error', hasLoaded: false });
    const statuses: string[] = [];
    const unsubscribe = useGameStore.subscribe(({ status, hasLoaded }) => statuses.push(`${status}:${hasLoaded}`));

    expect(await session.restoreBackup()).toEqual({ ok: true });
    unsubscribe();

    // Không có 'saving:false', vì App sẽ hiện nhầm màn hình tạo nhân vật.
    expect(statuses).toEqual(['loading:false', 'ready:true']);
    expect(await rawValue('quarantine')).toEqual(broken);
    expect(await rawValue('backup')).toEqual(envelope(makeReviewDay1()));
    expect(await session.bindDayActions(store().state!).acknowledgeDay()).toEqual({ ok: true });
    expect((await repository.load())?.state.clock).toEqual({ day: 2, phase: 'planning' });
  });

  it('phục hồi thất bại giữ nguyên lỗi load đang hiện', async () => {
    await database.snapshots.put({ key: 'current', value: { broken: true } });
    const session = await startedSession(null);
    const before = store();
    expect(await session.restoreBackup()).toEqual({ ok: false, message: 'Chưa có bản sao lưu để phục hồi.' });
    expect(store()).toEqual(before);
    expect(await rawValue('current')).toEqual({ broken: true });
  });
});

describe('exportSave', () => {
  it('trả null khi chưa có bản lưu', async () => {
    const session = await startedSession(null);
    expect(await session.exportSave()).toBeNull();
  });

  it('sau khi lưu lỗi vẫn trả bản đã lưu; cả bản đó và ứng viên cứu hộ đều nhập lại được', async () => {
    const session = await startedSession();
    vi.spyOn(repository, 'commit').mockRejectedValueOnce(new Error('Không đủ dung lượng'));
    await session.bindDayActions(store().state!).executeDay('fixture-study');

    const saved = await session.exportSave();
    const pending = session.getPendingSave();
    expect(saved?.state).toEqual(makePlanningDay1());
    expect(pending?.state.clock.phase).toBe('review');

    for (const save of [saved!, pending!]) {
      expect(await session.importSave(decodeSave(encodeSave(save)))).toEqual({ ok: true });
      expect(gameplay(store().state)).toEqual(gameplay(save.state));
    }
  });
});
