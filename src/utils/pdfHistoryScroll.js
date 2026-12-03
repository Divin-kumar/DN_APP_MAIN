const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

// A PDF history visit can mount a skeleton and then a studio without a
// rendered page. Restore against the finished layout unless input takes over.
export function finishPdfHistoryScroll(scroller, onSettled) {
  const input = new AbortController();
  const observer = new MutationObserver(restoreIfReady);

  function disconnect() {
    observer.disconnect();
    input.abort();
  }

  function finish(shouldRestore) {
    disconnect();
    onSettled(shouldRestore);
  }

  function restoreIfReady() {
    if (scroller.querySelector('[data-pdf-preview-settled]')) finish(true);
  }

  const takeOver = () => finish(false);
  const inputOptions = { capture: true, passive: true, signal: input.signal };
  scroller.addEventListener('pointerdown', takeOver, inputOptions);
  scroller.addEventListener('wheel', takeOver, inputOptions);
  window.addEventListener('keydown', (event) => {
    if (scrollKeys.has(event.key)) takeOver();
  }, inputOptions);
  observer.observe(scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pdf-preview-settled'] });
  restoreIfReady();
  return disconnect;
}
