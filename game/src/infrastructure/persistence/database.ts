import Dexie, { type Table } from 'dexie';

/**
 * `quarantine` giữ nguyên bản lưu không mở được khi người chơi thay nó bằng bản khác.
 * ponytail: chỉ một chỗ, lần hỏng sau đè lần trước; thêm khoá theo thời gian nếu cần giữ nhiều bản.
 */
export type SaveRecordKey = 'current' | 'backup' | 'quarantine';

export interface SaveRecord {
  key: SaveRecordKey;
  value: unknown;
}

export class SaveDatabase extends Dexie {
  snapshots: Table<SaveRecord, SaveRecordKey>;

  constructor(name = 'nhat-ky-di-nhat') {
    super(name);
    this.version(1).stores({ snapshots: 'key' });
    this.snapshots = this.table<SaveRecord, SaveRecordKey>('snapshots');
  }
}
