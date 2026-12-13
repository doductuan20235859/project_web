import type { SaveEnvelope, SaveExpectation } from './save-repository';

/** `null`: chưa có bản lưu. `'unreadable'`: current có tồn tại nhưng không đọc được. */
export type ReplaceExpectation = SaveExpectation | null | 'unreadable';

/**
 * Thay cả lượt chơi (nhập file, phục hồi backup). Khác `SaveRepository.commit`: được đổi runId,
 * nhưng vẫn kiểm tra bản đang lưu đúng như `expected` trước khi ghi.
 */
export interface SaveReplacer {
  replace(
    candidate: SaveEnvelope,
    expected: ReplaceExpectation,
    /** Nơi giữ bản bị thay: `backup` nếu còn chơi được, `quarantine` nếu không mở được. */
    preserveAs: 'backup' | 'quarantine',
  ): Promise<void>;
}
