import { useLayoutEffect, useRef } from 'react';

const ROW_SETTLE = 'dn-task-row-settle';
const taskRows = (list) => [...list.querySelectorAll(':scope > [data-task-id]')];

function visibleRows(list, scrollport) {
  const bounds = scrollport.getBoundingClientRect();
  const bottom = bounds.bottom - (parseFloat(getComputedStyle(scrollport).scrollPaddingBottom) || 0);
  return taskRows(list).flatMap((element) => {
    const row = element.getBoundingClientRect();
    return row.bottom > bounds.top && row.top < bottom
      ? [{ id: element.dataset.taskId, element, top: row.top }]
      : [];
  });
}

// Measure just before a Done action and settle after the store publishes the
// completed record. The store still owns the update and the list owns sorting.
export default function useTaskCompletionMotion({ tasks, displayedTasks, view, resultRef, onCompleted }) {
  const listRef = useRef(null);
  const pendingRef = useRef(null);

  function prepareCompletion(id, notify) {
    const list = listRef.current;
    const scrollport = list?.closest('.dn-content');
    if (!scrollport) return null;
    const rows = visibleRows(list, scrollport);
    const target = rows.find((row) => row.id === id);
    const snapshot = {
      id, notify, view, scrollport, rows,
      scrollTop: scrollport.scrollTop,
      focused: target?.element === document.activeElement,
    };
    pendingRef.current = snapshot;
    return snapshot;
  }

  function cancelCompletion(snapshot) {
    if (pendingRef.current === snapshot) pendingRef.current = null;
  }

  useLayoutEffect(() => {
    const snapshot = pendingRef.current;
    const list = listRef.current;
    if (!snapshot || !list || !tasks.some((task) => task.id === snapshot.id && task.status === 'completed')) return;
    pendingRef.current = null;

    const { scrollport } = snapshot;
    const sameView = snapshot.view === view;
    const canSettle = sameView && Math.abs(scrollport.scrollTop - snapshot.scrollTop) < 2;
    let nextRows = visibleRows(list, scrollport);
    if (canSettle) {
      const oldRows = new Map(snapshot.rows.map((row) => [row.id, row]));
      // Preserve the position of the first neighbor that is still on screen.
      // The completed row itself may have moved to another part of the list.
      const anchor = nextRows.find((row) => row.id !== snapshot.id && oldRows.has(row.id));
      if (anchor) {
        scrollport.scrollTop += anchor.top - oldRows.get(anchor.id).top;
        nextRows = visibleRows(list, scrollport);
      }
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const row of nextRows) {
          const before = oldRows.get(row.id);
          if (!before) continue;
          const delta = before.top - row.top;
          if (Math.abs(delta) < 1 || Math.abs(delta) > 240) continue;
          const motion = row.element.animate?.(
            [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
            { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' },
          );
          if (motion) motion.id = ROW_SETTLE;
        }
      }
    }

    const visibleTarget = nextRows.find((row) => row.id === snapshot.id);
    if (sameView && snapshot.focused) {
      const focused = document.activeElement;
      if (focused === document.body || (focused?.dataset.taskId === snapshot.id && !visibleTarget)) {
        const previousIndex = snapshot.rows.findIndex((row) => row.id === snapshot.id);
        const neighbors = [...snapshot.rows.slice(previousIndex + 1), ...snapshot.rows.slice(0, previousIndex).reverse()];
        const nearest = neighbors.map((row) => nextRows.find((next) => next.id === row.id)).find(Boolean);
        (visibleTarget?.element || nearest?.element || nextRows[0]?.element || resultRef.current)?.focus({ preventScroll: true });
      }
    }
    if (snapshot.notify) onCompleted(Boolean(visibleTarget));
  }, [tasks, displayedTasks, view, resultRef, onCompleted]);

  return { listRef, prepareCompletion, cancelCompletion };
}
