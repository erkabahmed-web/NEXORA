export function normalizeDuplicateKey(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}
