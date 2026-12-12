import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import './ListControls.css';
import FilterSortSheet from './FilterSortSheet';
import MobileControlsSlot from './MobileControlsSlot';

// Filtering stays in the caller; controls expand within the page, without a modal.
export default function ListControls({
  title = 'Filters', activeCount = 0, resultCount, resultFocusRef, totalCount, resultLabel = 'results',
  summary = '', onReset, canReset, hasSort = false, hasPanel = true, builder = false, chips, search, sort, trailingAction, children,
  refine,
}) {
  const [open, setOpen] = useState(false);
  const [showAllChips, setShowAllChips] = useState(false);
  const [edges, setEdges] = useState({ previous: false, next: false });
  const panelId = useId();
  const panelRef = useRef(null);
  const railRef = useRef(null);
  const triggerRef = useRef(null);
  const label = hasSort || sort ? 'Filters and sort' : 'Filters';
  // A pending Refine draft is strictly scoped to the Guest/account editor key.
  // Dismiss rather than rehydrate it when account identity changes.
  const editorKey = refine?.conditions?.editorKey;
  const priorEditorKey = useRef(editorKey);
  useEffect(() => {
    if (priorEditorKey.current === editorKey) return;
    priorEditorKey.current = editorKey;
    setOpen(false);
    setShowAllChips(false);
  }, [editorKey]);
  useEffect(() => { if (activeCount <= 2) setShowAllChips(false); }, [activeCount]);
  const displayChips = refine && isValidElement(chips)
    ? cloneElement(chips, { maxVisible: showAllChips ? undefined : 2,
      onShowMore: () => setShowAllChips(true), onShowLess: showAllChips ? () => setShowAllChips(false) : undefined,
      onClear: refine.conditions.clear }) : chips;
  const updateEdges = () => {
    const rail = railRef.current;
    if (!rail) return;
    const previous = rail.scrollLeft > 2;
    const next = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2;
    setEdges((current) => current.previous === previous && current.next === next ? current : { previous, next });
  };
  useEffect(() => {
    if (!open || refine) return undefined;
    if (!builder) updateEdges();
    const rail = railRef.current;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateEdges) : null;
    if (rail) { observer?.observe(rail); [...rail.children].forEach((child) => observer?.observe(child)); }
    window.addEventListener('resize', updateEdges);
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.target.closest?.('.dn-modal, [role="dialog"]')) return;
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    const closeOnOutsideClick = (event) => {
      const panel = panelRef.current;
      if (panel?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      // DropdownSelect renders its options/search in a document-body portal.
      // Follow the listbox's ARIA owner instead of treating every portal as ours.
      const portal = event.target?.closest?.('.dropdown-menu-portal');
      const owners = portal?.querySelector('[role="listbox"]')?.getAttribute('aria-labelledby')?.split(/\s+/) || [];
      if (owners.some((id) => panel?.contains(document.getElementById(id)))) return;
      // Wait until click: collapsing on pointerdown can move the intended target
      // before pointerup. The click path is already resolved, so its action stays
      // intact without consuming the event or moving focus.
      setOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('click', closeOnOutsideClick, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateEdges);
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('click', closeOnOutsideClick, true);
    };
  }, [open, builder, refine]);
  const moveRail = (direction) => {
    const rail = railRef.current;
    rail?.scrollBy({ left: direction * Math.max(160, rail.clientWidth * .75),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  return (
    <div className="dn-list-controls">
      <MobileControlsSlot><div className="dn-list-controls-row">
        {search ? <div className="dn-list-controls-search"><Search className="dn-list-controls-search-icon" size={18} strokeWidth={1.8} aria-hidden="true" />{search}</div> : null}
        {hasPanel ? <button type="button" className={`dn-list-controls-trigger${activeCount ? ' is-active' : ''}`}
          aria-label={activeCount ? `Refine ${activeCount} active ${activeCount === 1 ? 'filter' : 'filters'}` : 'Refine'}
          aria-description={label}
          title={label}
          ref={triggerRef} aria-controls={refine ? undefined : panelId} aria-haspopup={refine ? 'dialog' : undefined} aria-expanded={open} onClick={() => setOpen((current) => !current)}>
          <SlidersHorizontal size={17} strokeWidth={1.8} aria-hidden="true" /><span>Refine</span>
          {activeCount ? <span className="dn-list-controls-badge" aria-hidden="true"> {activeCount}</span> : null}
        </button> : activeCount && onReset ? <button type="button" className="dn-list-controls-trigger"
          aria-label="Clear search" onClick={onReset}><X size={15} aria-hidden="true" /><span>Clear</span></button> : null}
      </div></MobileControlsSlot>
      {hasPanel && open && refine ? <FilterSortSheet key={refine.conditions.editorKey} title={title}
        refine={refine} resultLabel={resultLabel} onReset={onReset} onClose={() => setOpen(false)} /> : null}
      {hasPanel && open && !refine ? <section id={panelId} ref={panelRef} className="dn-list-controls-panel" aria-label={title}>
        {(sort || onReset) ? (
          <div className="dn-list-controls-action-line" role="group" aria-label="Sort and reset">
            {sort ? <div className="dn-list-controls-sort-row">{sort}</div> : null}
            {onReset ? <div className="dn-list-controls-reset-row"><button type="button" className="dn-list-controls-reset" onClick={onReset}
              disabled={!(canReset ?? activeCount)}>Reset</button></div> : null}
          </div>
        ) : null}
        {builder ? <div className="dn-list-controls-builder">{children}</div> : <div className="dn-list-controls-filters-row">
          <div ref={railRef} className="dn-list-controls-body" onScroll={updateEdges}>{children}</div>
          {edges.previous || edges.next ? <div className="dn-list-controls-scroll" role="group" aria-label="More filter controls">
            <button type="button" aria-label="Previous filter controls" disabled={!edges.previous} onClick={() => moveRail(-1)}><ChevronLeft size={16} aria-hidden="true" /></button>
            <button type="button" aria-label="More filter controls" disabled={!edges.next} onClick={() => moveRail(1)}><ChevronRight size={16} aria-hidden="true" /></button>
          </div> : null}
        </div>}
      </section> : null}
      <div className="dn-list-controls-topline">
        {typeof resultCount === 'number' ? <span ref={resultFocusRef} tabIndex={resultFocusRef ? -1 : undefined} className="dn-list-controls-context" aria-live="polite" aria-atomic="true">{resultCount}{typeof totalCount === 'number' && totalCount !== resultCount ? ` of ${totalCount}` : ''} {resultLabel}</span> : null}
        {summary ? <span className="dn-list-controls-summary" title={summary}>{summary}</span> : null}
        {trailingAction ? <span className="dn-list-controls-tail-action">{trailingAction}</span> : null}
      </div>
      {displayChips}
    </div>
  );
}
