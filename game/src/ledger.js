// ledger.js — the expedition ledger: every find in order with the clock,
// plus the number formats the HUD prints. One job: remember what was found
// and say it back with numbers attached.

export function makeLedger() {
  return { entries: [] };
}

export function ledgerEntry(ledger, clock, text, kind = 'info') {
  const stamp = formatClock(clock);
  ledger.entries.unshift({ t: stamp, text, kind });
  if (ledger.entries.length > 9) ledger.entries.length = 9;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatCredits(n) {
  return Math.round(n).toLocaleString('en-US');
}
