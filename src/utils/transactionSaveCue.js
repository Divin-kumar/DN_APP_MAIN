import { transactionListKey } from './transactionFilters.js';

const staticCueTimers = new WeakMap();

export function showTransactionSaveCue(ledger, transaction) {
  if (!ledger?.isConnected || !transaction) return;
  const key = transactionListKey(transaction.transactionKind, transaction);
  if (!key) return;
  const cue = ledger.querySelector(`[data-dn-transaction-save-cue="${CSS.escape(key)}"]`);
  if (!cue) return;

  // A matching row may be clipped by the list viewport or covered by an overlay.
  const card = cue.closest('.dn-transaction-card');
  const title = card.querySelector('.dn-transaction-copy > strong');
  const { left, top, width, height } = title.getBoundingClientRect();
  if (!card.contains(document.elementFromPoint(left + width / 2, top + height / 2))) return;

  cue.getAnimations?.().forEach((animation) => animation.cancel());
  window.clearTimeout(staticCueTimers.get(cue));
  cue.removeAttribute('data-static');

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !cue.animate) {
    cue.setAttribute('data-static', '');
    staticCueTimers.set(cue, window.setTimeout(() => {
      cue.removeAttribute('data-static');
      staticCueTimers.delete(cue);
    }, 1100));
    return;
  }

  cue.animate([
    { opacity: 0.6 },
    { opacity: 1, offset: 0.18 },
    { opacity: 0.88, offset: 0.52 },
    { opacity: 0 },
  ], { duration: 1100, easing: 'ease-out' });
}
