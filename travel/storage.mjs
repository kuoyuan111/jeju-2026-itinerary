// Self-contained so the same storage rules work offline in every generated guide.
export function storageNamespace(id, legacyPattern = '', store) {
  const prefix = 'family-guide:' + id + ':v1:';
  if (!legacyPattern) return prefix;
  const marker = prefix + 'migrated';
  const written = [];
  try {
    store ??= globalThis.localStorage;
    if (store.getItem(marker) === 'yes') return prefix;
    const allowed = new RegExp(legacyPattern);
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
    for (const key of keys) {
      if (!key || !allowed.test(key) || store.getItem(prefix + key) !== null) continue;
      const value = store.getItem(key);
      if (value === null) continue;
      store.setItem(prefix + key, value);
      written.push([prefix + key, value]);
      if (store.getItem(prefix + key) !== value) throw Error('無法驗證本機記錄');
    }
    store.setItem(marker, 'yes');
    return prefix;
  } catch {
    // Only undo our own writes, leaving the original records available.
    for (const [key, value] of written.reverse()) {
      try {
        if (store.getItem(key) === value) store.removeItem(key);
      } catch {}
    }
    return null;
  }
}

export const macaoLegacy =
  /^maca[ou]-2027-(large-text|theme-v1|cash-v1|rates-v1|vault-v1|extra-alarm|(?:v1|last-day|kit-v1|favorites-v1)-(?:family|travel)|journal-v1-(?:family|travel)-d[1-5]|(?:clock|dwell)-v1-(?:family|travel)-d[1-5]-(?:all|regular|science|early|dual))$/
    .source;
