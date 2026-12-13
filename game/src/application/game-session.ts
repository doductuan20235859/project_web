import type { CharacterConfig } from '../domain/model/character';
import type { GameCommand } from '../domain/model/command';
import type { ContentRegistry } from '../domain/model/content';
import type { ActivityOption } from '../domain/model/day-view';
import type { GameState } from '../domain/model/game-state';
import { createGame } from '../engine/create-game';
import { useGameStore } from './game-store';
import type { ActivityOptionsProvider, CommandExecutor } from './ports/command-executor';
import type { DayActionResult, DayActions } from './ports/day-actions';
import type { ReplaceExpectation, SaveReplacer } from './ports/save-replacer';
import type { SaveEnvelope, SaveRepository } from './ports/save-repository';

interface SessionOptions {
  createSeed?: () => number;
  createRunId?: () => string;
  createCommandId?: () => string;
  now?: () => string;
  /** Bootstrap gắn engine thật ở issue tích hợp; không gắn fixtureExecutor vào production. */
  executor?: CommandExecutor;
  activityOptions?: ActivityOptionsProvider;
  /** Phải trỏ cùng kho lưu với repository. */
  replacer?: SaveReplacer;
}

function createSeed(): number {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return values[0] ?? 0;
}

function createRunId(): string {
  return globalThis.crypto.randomUUID();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể đọc hoặc ghi dữ liệu lưu. Hãy thử lại.';
}

export class GameSession {
  private initialization: Promise<void> | undefined;
  private initializedSuccessfully = false;
  /** Bản đang nằm trong kho khi store chưa có lượt chơi; `undefined` là chưa load xong. */
  private unopened: ReplaceExpectation | undefined;
  private starting = false;
  private pendingSave: SaveEnvelope | null = null;
  /** Mỗi thao tác ghi chờ thao tác trước commit/thất bại xong, nên mỗi revision chỉ có một candidate. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly repository: SaveRepository,
    private readonly content: ContentRegistry,
    private readonly options: SessionOptions = {},
  ) {}

  initialize(): Promise<void> {
    this.initialization ??= this.loadInitialState();
    return this.initialization;
  }

  private async loadInitialState(): Promise<void> {
    useGameStore.setState({ status: 'loading', error: null, hasLoaded: false });
    try {
      const save = await this.repository.load();
      this.unopened = save && { runId: save.state.meta.runId, revision: save.state.meta.revision };
      if (save !== null) this.assertCompatible(save);
      this.initializedSuccessfully = true;
      useGameStore.setState({ state: save?.state ?? null, status: 'ready', error: null, hasLoaded: true });
    } catch (error: unknown) {
      this.unopened ??= 'unreadable';
      useGameStore.setState({ state: null, status: 'error', error: errorMessage(error), hasLoaded: false });
    }
  }

  private assertCompatible(save: SaveEnvelope): void {
    const { contentVersion, rulesVersion } = save.state.meta;
    if (contentVersion !== this.content.version || rulesVersion !== this.content.rulesVersion) {
      throw new Error('Bản lưu dùng phiên bản nội dung hoặc luật chưa tương thích. Dữ liệu hiện tại được giữ nguyên.');
    }
  }

  private envelope(state: GameState): SaveEnvelope {
    return {
      schemaVersion: 1,
      appVersion: '0.1.0',
      savedAt: (this.options.now ?? (() => new Date().toISOString()))(),
      state,
    };
  }

  /** Bấm lần nữa khi đang tạo thì bỏ qua. */
  startNewGame(config: CharacterConfig): Promise<void> {
    if (this.starting) return Promise.resolve();
    this.starting = true;
    const run = this.queue.then(() => this.createRun(config)).finally(() => { this.starting = false; });
    this.queue = run;
    return run;
  }

  private async createRun(config: CharacterConfig): Promise<void> {
    await this.initialize();
    if (!this.initializedSuccessfully) return;
    if (useGameStore.getState().state !== null) {
      useGameStore.setState({ status: 'error', error: 'Đã có lượt chơi. Bộ khung hiện giữ nguyên nhân vật đang lưu.' });
      return;
    }
    useGameStore.setState({ status: 'saving', error: null });
    try {
      const state = createGame(
        config,
        (this.options.createSeed ?? createSeed)(),
        (this.options.createRunId ?? createRunId)(),
        this.content,
      );
      const save = this.envelope(state);
      this.pendingSave = save;
      await this.repository.commit(save, null);
      this.pendingSave = null;
      useGameStore.setState({ state, status: 'ready', error: null });
    } catch (error: unknown) {
      useGameStore.setState({ status: 'error', error: errorMessage(error) });
    }
  }

  /** Xếp hàng command; kết quả luôn resolve, không reject. */
  dispatch(command: GameCommand): Promise<DayActionResult> {
    const run = this.queue.then(() => this.runCommand(command));
    this.queue = run;
    return run;
  }

  private async runCommand(command: GameCommand): Promise<DayActionResult> {
    await this.initialize();
    const { state, error } = useGameStore.getState();
    // Giữ nguyên lỗi load trong store; không ghi đè bằng lỗi command.
    if (!this.initializedSuccessfully) return { ok: false, message: error ?? 'Chưa mở được bản lưu.' };
    if (state === null) return this.fail('Chưa có lượt chơi để thực hiện lệnh.');
    // Retry command đã commit: không chạy lại để tránh nhân hiệu ứng.
    if (command.commandId === state.meta.lastCommandId) return { ok: true };
    // Lệnh cũ (vd. lần bấm thứ hai sau khi lần đầu đã thành công): từ chối nhưng không
    // ghi lỗi vào store, để UI không báo lỗi cho một thao tác đã thành công.
    if (command.expectedRevision !== state.meta.revision) {
      return { ok: false, message: 'Lệnh đã cũ vì lượt chơi vừa thay đổi. Hãy xem lại trạng thái hiện tại.' };
    }
    if (this.options.executor === undefined) return this.fail('Bản này chưa gắn engine ngày chơi.');

    useGameStore.setState({ status: 'saving', error: null });
    try {
      // Bản sao để executor lỗi không sửa được snapshot đã publish.
      const result = this.options.executor(structuredClone(state), command);
      if (!result.ok) return this.fail(result.error.message);
      const save = this.envelope(result.nextState);
      this.pendingSave = save;
      await this.repository.commit(save, { runId: state.meta.runId, revision: state.meta.revision });
      this.pendingSave = null;
      useGameStore.setState({ state: result.nextState, status: 'ready', error: null });
      return { ok: true };
    } catch (caught: unknown) {
      return this.fail(errorMessage(caught));
    }
  }

  private fail(message: string): DayActionResult {
    useGameStore.setState({ status: 'error', error: message });
    return { ok: false, message };
  }

  /**
   * Thay lượt đang lưu bằng bản người chơi đã xem trước và xác nhận. Nơi gọi đọc file bằng
   * `decodeSave`; kho lưu vẫn kiểm tra lại toàn bộ trước khi ghi.
   */
  importSave(save: SaveEnvelope): Promise<DayActionResult> {
    return this.replaceRun(() => save);
  }

  /** Phục hồi bản trước đó; cũng là lối thoát khi bản đang lưu không mở được. */
  restoreBackup(): Promise<DayActionResult> {
    // Đọc ngoài transaction vẫn an toàn: backup chỉ đổi cùng lúc với current, mà current có CAS.
    return this.replaceRun(async () => {
      const backup = await this.repository.loadBackup();
      if (backup === null) throw new Error('Chưa có bản sao lưu để phục hồi.');
      return backup;
    });
  }

  /** Luôn resolve, không reject. Lỗi không đổi store, để lỗi load hoặc lỗi command trước đó còn nguyên. */
  private replaceRun(readSource: () => SaveEnvelope | Promise<SaveEnvelope>): Promise<DayActionResult> {
    const { replacer } = this.options;
    if (replacer === undefined) return Promise.resolve({ ok: false, message: 'Bản này chưa hỗ trợ thay bản lưu.' });
    // Chụp ngay lúc gọi: bấm hai lần thì lần sau bị CAS chặn, không đẩy lượt gốc ra khỏi backup.
    const { state } = useGameStore.getState();
    const expected = state === null ? this.unopened : { runId: state.meta.runId, revision: state.meta.revision };
    if (expected === undefined) {
      return Promise.resolve({ ok: false, message: 'Bản lưu đang được mở. Hãy thử lại sau giây lát.' });
    }
    const preserveAs = state === null ? 'quarantine' : 'backup';

    const run = this.queue.then(async (): Promise<DayActionResult> => {
      const { status, error, hasLoaded } = useGameStore.getState();
      // Chưa load được mà báo 'saving' thì App sẽ hiện màn hình tạo nhân vật.
      useGameStore.setState({ status: hasLoaded ? 'saving' : 'loading', error: null });
      try {
        const source = await readSource();
        this.assertCompatible(source);
        const next = structuredClone(source.state);
        // runId mới để tab còn giữ lượt cũ luôn bị CAS chặn; revision lớn hơn để lệnh bấm từ
        // màn hình cũ bị từ chối, vì command không mang runId.
        next.meta.runId = (this.options.createRunId ?? createRunId)();
        const savedRevision = expected === null || expected === 'unreadable' ? 0 : expected.revision;
        next.meta.revision = Math.max(savedRevision, next.meta.revision) + 1;
        await replacer.replace(this.envelope(next), expected, preserveAs);
        this.pendingSave = null;
        this.initializedSuccessfully = true;
        useGameStore.setState({ state: next, status: 'ready', error: null, hasLoaded: true });
        return { ok: true };
      } catch (caught: unknown) {
        useGameStore.setState({ status, error });
        return { ok: false, message: errorMessage(caught) };
      }
    });
    this.queue = run;
    return run;
  }

  /** Gắn DayActions với snapshot đang hiển thị: bấm hai lần tạo hai command cùng revision, lần sau bị từ chối. */
  bindDayActions(displayed: Readonly<GameState>): DayActions {
    const meta = () => ({
      commandId: (this.options.createCommandId ?? (() => globalThis.crypto.randomUUID()))(),
      expectedRevision: displayed.meta.revision,
    });
    return {
      executeDay: (activityId) => this.dispatch({ ...meta(), type: 'EXECUTE_DAY', activityId }),
      acknowledgeDay: () => this.dispatch({ ...meta(), type: 'ACK_DAY' }),
    };
  }

  getActivityOptions(state: Readonly<GameState>): readonly ActivityOption[] {
    return this.options.activityOptions?.(state) ?? [];
  }

  /** Bản đã lưu. Không gộp với getPendingSave: ứng viên cứu hộ có thể cũ hơn bản tab khác vừa lưu. */
  exportSave(): Promise<SaveEnvelope | null> {
    return this.repository.load();
  }

  /**
   * Chờ mọi thao tác ghi xong, kể cả thao tác xếp thêm trong lúc chờ. `false` nếu còn tiến trình
   * chỉ nằm trong bộ nhớ vì ghi lỗi; tải lại trang lúc đó sẽ làm mất nó.
   */
  async waitUntilSaved(): Promise<boolean> {
    let last: Promise<unknown>;
    do {
      last = this.queue;
      await last;
    } while (last !== this.queue);
    return this.pendingSave === null;
  }

  /** Dành cho xuất cứu hộ khi lưu thất bại; chưa nối vào UI của bộ khung. */
  getPendingSave(): SaveEnvelope | null {
    return this.pendingSave === null ? null : structuredClone(this.pendingSave);
  }
}
