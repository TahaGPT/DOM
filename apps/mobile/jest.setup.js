// Shared Jest setup for @dom/mobile.
jest.mock('react-native-reanimated', () => require('./test/reanimatedMock'));
// expo-sqlite's kv-store needs the native module; tests use an in-memory map with the same API.
jest.mock('@/lib/kv', () => {
  const m = new Map();
  return {
    kv: {
      get: (k) => (m.has(k) ? m.get(k) : null),
      set: (k, v) => void m.set(k, v),
      remove: (k) => void m.delete(k),
      getJson: (k, f) => (m.has(k) ? JSON.parse(m.get(k)) : f),
      setJson: (k, v) => void m.set(k, JSON.stringify(v)),
      __clear: () => m.clear(),
    },
  };
});
// the offline queue opens SQLite as soon as it is imported (the app header reaches it through live sharing)
jest.mock('@/lib/offlineQueueStore', () => ({ sqliteQueueStore: () => jest.requireActual('@/lib/offlineQueue').memoryStore() }));
