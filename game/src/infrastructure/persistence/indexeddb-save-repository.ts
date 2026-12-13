import type { ReplaceExpectation, SaveReplacer } from '../../application/ports/save-replacer';
import type { SaveEnvelope, SaveExpectation, SaveRepository } from '../../application/ports/save-repository';
import { SaveDatabase, type SaveRecord } from './database';
import { SaveConflictError } from './errors';
import { parseSaveEnvelope, validateCommitCandidate } from './save-schema';

function matchesExpectation(record: SaveRecord | undefined, expected: ReplaceExpectation): boolean {
  if (record === undefined) return expected === null;
  let current: SaveEnvelope;
  try {
    current = parseSaveEnvelope(record.value);
  } catch {
    return expected === 'unreadable';
  }
  return expected !== null && expected !== 'unreadable' &&
    current.state.meta.runId === expected.runId && current.state.meta.revision === expected.revision;
}

export class IndexedDbSaveRepository implements SaveRepository, SaveReplacer {
  constructor(private readonly database: SaveDatabase = new SaveDatabase()) {}

  async load(): Promise<SaveEnvelope | null> {
    const record = await this.database.snapshots.get('current');
    return record === undefined ? null : parseSaveEnvelope(record.value);
  }

  async loadBackup(): Promise<SaveEnvelope | null> {
    const record = await this.database.snapshots.get('backup');
    return record === undefined ? null : parseSaveEnvelope(record.value);
  }

  async commit(candidate: SaveEnvelope, expected: SaveExpectation | null): Promise<void> {
    const validated = validateCommitCandidate(candidate, expected);
    await this.database.transaction('rw', this.database.snapshots, async () => {
      const currentRecord = await this.database.snapshots.get('current');
      if (expected === null) {
        if (currentRecord !== undefined) throw new SaveConflictError();
      } else {
        if (currentRecord === undefined) throw new SaveConflictError();
        const current = parseSaveEnvelope(currentRecord.value);
        if (current.state.meta.runId !== expected.runId || current.state.meta.revision !== expected.revision) {
          throw new SaveConflictError();
        }
      }
      if (currentRecord !== undefined) {
        await this.database.snapshots.put({ key: 'backup', value: currentRecord.value });
      }
      await this.database.snapshots.put({ key: 'current', value: validated });
    });
  }

  async replace(
    candidate: SaveEnvelope,
    expected: ReplaceExpectation,
    preserveAs: 'backup' | 'quarantine',
  ): Promise<void> {
    const validated = parseSaveEnvelope(candidate);
    await this.database.transaction('rw', this.database.snapshots, async () => {
      const currentRecord = await this.database.snapshots.get('current');
      if (!matchesExpectation(currentRecord, expected)) throw new SaveConflictError();
      if (currentRecord !== undefined) {
        // Chép giá trị gốc, không phải bản đã parse, để bản hỏng được giữ nguyên vẹn.
        await this.database.snapshots.put({ key: preserveAs, value: currentRecord.value });
      }
      await this.database.snapshots.put({ key: 'current', value: validated });
    });
  }
}
