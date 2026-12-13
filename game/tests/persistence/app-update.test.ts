import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameSession } from '../../src/application/game-session';
import { useGameStore } from '../../src/application/game-store';
import { applyUpdate, watchForUpdate } from '../../src/infrastructure/offline/register-sw';
import { MemorySaveRepository } from '../../src/infrastructure/persistence/memory-save-repository';
import { fixtureExecutor, fixtureGameplayContent, makePlanningDay1 } from '../../src/testing/day-fixtures';

// Worker giả: chỉ kiểm tra thứ tự xử lý. Service worker thật được kiểm tra ở tests/e2e/offline.spec.ts.
class FakeWorker extends EventTarget {
  postMessage = vi.fn();
  constructor(public state: ServiceWorkerState) { super(); }
  become(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  constructor(workers: Partial<Pick<FakeRegistration, 'installing' | 'waiting' | 'active'>> = {}) {
    super();
    Object.assign(this, workers);
  }
  get real() { return this as unknown as ServiceWorkerRegistration; }
}

const safe = () => Promise.resolve(true);

/** Bản chờ kích hoạt ngay khi nhận SKIP_WAITING. */
function updatable() {
  const waiting = new FakeWorker('installed');
  const registration = new FakeRegistration({ waiting, active: new FakeWorker('activated') });
  waiting.postMessage.mockImplementation(() => {
    registration.active = waiting;
    registration.waiting = null;
    waiting.become('activated');
  });
  return { registration, waiting };
}

describe('watchForUpdate', () => {
  it('lần cài đầu tiên không báo', () => {
    const worker = new FakeWorker('installing');
    const registration = new FakeRegistration({ installing: worker });
    const onReady = vi.fn();
    watchForUpdate(registration.real, onReady);

    worker.become('installed');
    registration.active = worker;
    worker.become('activating');
    worker.become('activated');

    expect(onReady).not.toHaveBeenCalled();
  });

  it('báo khi bản mới tải xong, không báo lúc còn đang tải', () => {
    const registration = new FakeRegistration({ active: new FakeWorker('activated') });
    const onReady = vi.fn();
    watchForUpdate(registration.real, onReady);

    const next = new FakeWorker('installing');
    registration.installing = next;
    registration.dispatchEvent(new Event('updatefound'));
    expect(onReady).not.toHaveBeenCalled();

    next.become('installed');
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('báo khi mở trang mà bản mới đã chờ sẵn hoặc đang tải dở', () => {
    const onWaiting = vi.fn();
    watchForUpdate(updatable().registration.real, onWaiting);
    expect(onWaiting).toHaveBeenCalledTimes(1);

    const installing = new FakeWorker('installing');
    const onInstalled = vi.fn();
    watchForUpdate(new FakeRegistration({ installing, active: new FakeWorker('activated') }).real, onInstalled);
    installing.become('installed');
    expect(onInstalled).toHaveBeenCalledTimes(1);
  });
});

describe('applyUpdate', () => {
  it('chưa an toàn thì không kích hoạt và không tải lại', async () => {
    const { registration, waiting } = updatable();
    const reload = vi.fn();

    expect(await applyUpdate(registration.real, () => Promise.resolve(false), reload)).toBe(false);

    expect(waiting.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('chỉ tải lại sau khi bản mới kích hoạt xong', async () => {
    const waiting = new FakeWorker('installed');
    const registration = new FakeRegistration({ waiting, active: new FakeWorker('activated') });
    const reload = vi.fn();

    const applying = applyUpdate(registration.real, safe, reload);
    await vi.waitFor(() => expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' }));
    waiting.become('activating');
    await new Promise((resolve) => setTimeout(resolve));
    expect(reload).not.toHaveBeenCalled();

    waiting.become('activated');
    expect(await applying).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('có tiến trình chưa lưu phát sinh lúc kích hoạt thì không tải lại; bấm lại sau khi lưu thì được', async () => {
    const { registration, waiting } = updatable();
    const reload = vi.fn();
    const isSafe = vi.fn(safe).mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    expect(await applyUpdate(registration.real, isSafe, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();

    expect(await applyUpdate(registration.real, isSafe, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(waiting.postMessage).toHaveBeenCalledTimes(1);
  });

  it('tab khác đã kích hoạt thì chỉ tải lại', async () => {
    const active = new FakeWorker('activated');
    const reload = vi.fn();

    expect(await applyUpdate(new FakeRegistration({ active }).real, safe, reload)).toBe(true);

    expect(active.postMessage).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each(['activated', 'redundant'] as const)('bản chờ đã %s trước khi kịp nghe sự kiện thì không treo', async (state) => {
    const waiting = new FakeWorker(state);
    const reload = vi.fn();

    expect(await applyUpdate(new FakeRegistration({ waiting }).real, safe, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('applyUpdate với GameSession thật (fixtureExecutor, kho trong bộ nhớ)', () => {
  beforeEach(() => {
    useGameStore.setState({ state: null, status: 'loading', error: null, hasLoaded: false });
  });

  async function setup() {
    const repository = new MemorySaveRepository();
    await repository.commit({
      schemaVersion: 1, appVersion: '0.1.0', savedAt: '2026-11-10T03:00:00.000Z', state: makePlanningDay1(),
    }, null);
    const session = new GameSession(repository, fixtureGameplayContent.registry, { executor: fixtureExecutor });
    await session.initialize();
    const play = () => session.bindDayActions(useGameStore.getState().state!).executeDay('fixture-study');
    return { repository, session, play, ...updatable() };
  }

  it('đang ghi thì chưa kích hoạt; ghi xong mới tải lại', async () => {
    const { repository, session, play, registration, waiting } = await setup();
    const commit = repository.commit.bind(repository);
    let release = () => {};
    vi.spyOn(repository, 'commit').mockImplementationOnce(async (save, expected) => {
      await new Promise<void>((resolve) => { release = resolve; });
      await commit(save, expected);
    });
    const revisionAtReload = vi.fn();

    void play();
    await vi.waitFor(() => expect(repository.commit).toHaveBeenCalled());
    const applying = applyUpdate(registration.real, () => session.waitUntilSaved(), () => {
      void repository.load().then((save) => revisionAtReload(save?.state.meta.revision));
    });
    await new Promise((resolve) => setTimeout(resolve));
    expect(waiting.postMessage).not.toHaveBeenCalled();

    release();
    expect(await applying).toBe(true);
    await vi.waitFor(() => expect(revisionAtReload).toHaveBeenCalledWith(1));
  });

  it('ghi lỗi thì giữ trang; lưu lại được rồi mới cập nhật', async () => {
    const { repository, session, play, registration, waiting } = await setup();
    vi.spyOn(repository, 'commit').mockRejectedValueOnce(new Error('Không đủ dung lượng'));
    const reload = vi.fn();
    const apply = () => applyUpdate(registration.real, () => session.waitUntilSaved(), reload);

    await play();
    expect(await apply()).toBe(false);
    expect(waiting.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(session.getPendingSave()).not.toBeNull();

    await play();
    expect(await apply()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
