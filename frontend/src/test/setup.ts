import "@testing-library/jest-dom";

function ensureWorkingStorage(name: "localStorage" | "sessionStorage"): void {
  try {
    const storage = window[name];
    storage.setItem("__vitest_probe__", "1");
    storage.removeItem("__vitest_probe__");
  } catch {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear() {
        store.clear();
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null;
      },
      removeItem(key: string) {
        store.delete(key);
      },
      setItem(key: string, value: string) {
        store.set(key, String(value));
      },
    };
    Object.defineProperty(window, name, {
      value: memoryStorage,
      configurable: true,
    });
  }
}

ensureWorkingStorage("localStorage");
ensureWorkingStorage("sessionStorage");
