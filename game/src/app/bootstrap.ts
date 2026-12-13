import { GameSession } from '../application/game-session';
import { contentRegistry } from '../content/registry';
import { IndexedDbSaveRepository } from '../infrastructure/persistence/indexeddb-save-repository';

const repository = new IndexedDbSaveRepository();

export const gameSession = new GameSession(repository, contentRegistry, { replacer: repository });
