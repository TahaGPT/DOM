/**
 * Thin re-export so features can import queue + uuidV4 together (F2.1+).
 * Both originate from queue.ts / offlineQueue.ts; collected here to avoid
 * features importing deeply from two different lib modules.
 */
export { queue } from './queue';
export { uuidV4 } from './offlineQueue';

