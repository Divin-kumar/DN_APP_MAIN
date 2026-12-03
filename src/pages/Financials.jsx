import { AnimatePresence } from 'framer-motion';
// Single financial workspace. Existing Firestore and guest collections remain unchanged.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useAppStore from '../store/useAppStore';
import useIncomeStore from '../store/useIncomeStore';
import useExpenseStore from '../store/useExpenseStore';
import useScopedMoments from '../hooks/useScopedMoments';
import useTransactionManager from '../hooks/useTransactionManager';
import useExpensePlans from '../hooks/useExpensePlans';
import { getActiveSampleScenario } from '../dev/sampleData';
import { isFinancialViewReady } from '../utils/financialLoadScope';
import usePersistentListState from '../hooks/usePersistentListState';
import useListViewDefaults from '../hooks/useListViewDefaults';
import { matchesListDefaults } from '../utils/listViewDefaults';
import useConditionFilters from '../hooks/useConditionFilters';
import { transactionConditions } from '../utils/listConditionMigration';
import { filterTransactions, sortTransactions, summarizeTransactions, toTransactions } from '../utils/transactionFilters';
import { showTransactionSaveCue } from '../utils/transactionSaveCue';
import { transactionsToCsv } from '../utils/transactionCsv';
import { downloadBlob } from '../utils/download';
import { TRANSACTION_SORT_VALUES } from '../utils/userListSort';
import TransactionHistory from '../components/financials/TransactionHistory';
import TransactionForm from '../components/financials/TransactionForm';
import ExpensePlanEntry, { ExpensePlanSheet } from '../components/financials/ExpensePlans';
import { changeExpensePlanDate } from '../services/expensePlanService';
import { scopedRecordActions as records } from '../services/scopedRecordActions';
import ModalDialog, { ConfirmDialog } from '../components/common/ModalDialog';
import LoadingSkeleton from '../components/common/LoadingSkeleton';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';

const moneyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
});
const formatMoney = (value) => moneyFormatter.format(Number(value) || 0);

const filterRules = { type: ['all', 'income', 'expense'], month: (value) => value === 'all' || /^\d{4}-(0[1-9]|1[0-2])$/.test(value), sort: TRANSACTION_SORT_VALUES };

function FinancialsContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAppStore((state) => state.user);
  const isGuest = useAppStore((state) => state.isGuest);
  const showToast = useAppStore((state) => state.showToast);
  const uid = user?.uid;
  const sample = getActiveSampleScenario(uid);
  const incomeState = useIncomeStore();
  const expenseState = useExpenseStore();
  const { incomes, loading: loadingIncome, error: incomeError, loadIncomes } = incomeState;
  const { expenses, loading: loadingExpense, error: expenseError, loadExpenses } = expenseState;
  const { events } = useScopedMoments();
  const { saveTransaction, removeTransaction } = useTransactionManager();
  const { plans, loadError: planLoadError, applySavedPlan, retry: retryPlans } = useExpensePlans(uid, isGuest, sample);
  const settingsDefaults = useListViewDefaults('transactions');
  const [filters, changeFilters, resetFilters] = usePersistentListState('transactions', settingsDefaults.filters, filterRules);
  const [editing, setEditing] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [defaultKind, setDefaultKind] = useState('expense');
  const [activityPreset, setActivityPreset] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingError, setSavingError] = useState('');
  const [planView, setPlanView] = useState(null);
  const [planNotice, setPlanNotice] = useState(null);
  const pendingSaveNotice = useRef(null);
  const ledgerRef = useRef(null);
  const savingRef = useRef(false);
  const planEntryRef = useRef(null);
  const financeSummaryRef = useRef(null);
  const openedFromLink = useRef(null);

  useEffect(() => {
    if (!user && !isGuest) return;
    loadIncomes(uid, isGuest);
    loadExpenses(uid, isGuest);
  }, [uid, isGuest, sample, loadIncomes, loadExpenses]);

  const expectedScope = (isGuest ? 'guest' : 'user') + ':' + (uid || 'anonymous');
  // Both ledgers must belong to this account AND this isolated Guest scenario.
  // A matching old loadedFor alone can expose a previous sample's totals.
  const ready = isFinancialViewReady(incomeState, expenseState, expectedScope, sample);
  const allTransactions = useMemo(
    () => ready ? toTransactions(incomes, expenses) : [],
    [ready, incomes, expenses],
  );
  const conditions = useConditionFilters('transactions', allTransactions, usePersistentListState, {
    initialGroup: transactionConditions(filters), moments: events,
    startingGroup: Object.keys(settingsDefaults.filters).every((key) => filters[key] === settingsDefaults.filters[key]) ? settingsDefaults.group : undefined,
  });
  const canResetFilters = !matchesListDefaults(filters, settingsDefaults.filters, conditions.state.group, settingsDefaults.group);
  const restoreSavedFilters = () => { resetFilters(); conditions.restore(settingsDefaults.group); };
  const searchCandidates = useMemo(() => filterTransactions(allTransactions, { search: filters.search }), [allTransactions, filters.search]);
  const filtered = useMemo(() => searchCandidates.filter(conditions.matches), [searchCandidates, conditions.matches]);
  const sorted = useMemo(() => sortTransactions(filtered, filters.sort), [filtered, filters.sort]);
  // Cards and rows always describe the same cohort, including search and OR groups.
  const summary = useMemo(() => summarizeTransactions(filtered), [filtered]);
  const totals = { income: formatMoney(summary.income), expense: formatMoney(summary.expense), balance: formatMoney(summary.balance) };
  const hasLongAmounts = Object.values(totals).some((value) => value.length >= 14);
  const hasLoadError = Boolean(incomeError || expenseError);
  const exportVisibleTransactions = () => {
    if (!ready || hasLoadError || loadingIncome || loadingExpense || !sorted.length) return;
    try {
      const date = new Date();
      const stamp = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')].join('-');
      downloadBlob(new Blob([transactionsToCsv(sorted, events)], { type: 'text/csv;charset=utf-8' }),
        `dn-transactions-filtered-${stamp}.csv`);
      showToast(`Exported ${sorted.length} matching transaction${sorted.length === 1 ? '' : 's'}`, 'success');
    } catch {
      showToast('Could not export these transactions. Try again.', 'danger');
    }
  };

  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('create');
    if (requested !== 'expense' && requested !== 'income' && requested !== 'transaction') return;
    setDefaultKind(requested === 'income' ? 'income' : 'expense');
    const params = new URLSearchParams(location.search);
    const eventId = params.get('event');
    const activityId = params.get('activity');
    setActivityPreset(eventId ? { eventId, activityId: activityId || '' } : null);
    setEditing(null);
    setDialogOpen(true);
    navigate('/financials/transactions', { replace: true });
  }, [location.search, navigate]);

  useEffect(() => {
    if (location.hash !== '#expense-plans') {
      openedFromLink.current = null;
      return;
    }
    if (openedFromLink.current === location.key || dialogOpen || !planEntryRef.current) return;
    openedFromLink.current = location.key;
    planEntryRef.current.scrollIntoView({ block: 'nearest' });
    setPlanNotice(null);
    setPlanView({ mode: 'list' });
  }, [location.hash, location.key, dialogOpen, ready, loadingIncome, loadingExpense, planLoadError, plans.length]);

  const openEdit = (transaction) => {
    setEditing(transaction); setActivityPreset(null); setDefaultKind(transaction.transactionKind);
    setSavingError(''); setDialogOpen(true);
  };
  const handleSave = async (form) => {
    if (savingRef.current || busy) return;
    const context = records.capture();
    savingRef.current = true;
    setBusy(true); setSavingError('');
    try {
      const saved = await saveTransaction(form, editing);
      pendingSaveNotice.current = {
        context,
        message: saved.plan ? 'Expense plan saved' : editing ? 'Transaction updated' : 'Transaction added',
        transaction: saved.plan ? null : saved,
      };
      setDialogOpen(false);
      if (saved.plan) navigate('/financials/transactions#expense-plans', { replace: true });
    } finally { savingRef.current = false; setBusy(false); }
  };
  const openPlanList = () => {
    setPlanNotice(null);
    setPlanView({ mode: 'list' });
  };
  const openPlan = (plan, mode) => {
    setSavingError('');
    setPlanView({ plan, mode, context: records.capture() });
  };
  const switchPlanView = (mode) => {
    if (savingRef.current) return;
    setSavingError('');
    setPlanView((current) => mode === 'list' ? { mode } : { ...current, mode });
  };
  const closePlan = () => {
    if (savingRef.current) return;
    setPlanView(null);
    setSavingError('');

  };
  const runPlan = async (form) => {
    if (savingRef.current || !planView?.plan) return;
    const { context, mode, plan } = planView;
    const assertCurrent = () => {
      if (!records.isCurrent(context)) throw new Error('Your session changed. Reopen the expense plan.');
    };
    savingRef.current = true;
    setBusy(true); setSavingError('');
    try {
      assertCurrent();
      const result = form ? await saveTransaction(form, null, mode === 'edit' ? { expensePlan: plan } : { paymentPlan: plan })
        : await changeExpensePlanDate(context, plan, mode, assertCurrent);
      assertCurrent();
      applySavedPlan(plan, result.plan);
      const message = { edit: 'Expense plan saved', payment: 'Payment recorded', skip: 'Occurrence skipped', end: 'Expense plan ended' }[mode];
      setPlanNotice({
        message,
        nextDue: mode === 'payment' || mode === 'skip' ? result.plan.dueDate : null,
        payment: mode === 'payment' ? {
          expense: result.expense,
          planName: plan.name,
          scheduledFor: plan.dueDate,
          nextDue: result.plan.dueDate,
        } : null,
      });
      setPlanView({ mode: 'list' });
    } catch (error) {
      if (form) throw error;
      setSavingError(error?.message || 'Could not save the expense plan. Try again.');
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };
  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setBusy(true); setDeleteError('');
    try {
      await removeTransaction(deleteTarget);
      setDeleteTarget(null);
      showToast('Transaction deleted', 'success');
    } catch {
      setDeleteError('Couldn’t delete this transaction. Try again.');
    } finally { savingRef.current = false; setBusy(false); }
  };

  return (
    <div ref={ledgerRef} className="financials-page feature-page dn-financial-workspace">
      {hasLoadError ? <div role="alert" className="financial-load-error">
        Unable to load all transactions. <button type="button" onClick={() => { loadIncomes(uid, isGuest); loadExpenses(uid, isGuest); }}>Retry</button>
      </div> : null}
      {hasLoadError ? null : (!ready || loadingIncome || loadingExpense)
        ? <LoadingSkeleton rows={4} variant="financial" label="Loading transactions" />
        : <section className="financials-content-panel">
          <section ref={financeSummaryRef} className="dn-finance-summary" aria-label="Financial totals for matching transactions" tabIndex={-1}>
            <span className="moment-finance-caption">Matching transactions</span>
            <div className="dn-finance-summary-grid" data-long-amounts={hasLongAmounts || undefined}>
              <div className="dn-finance-metric dn-finance-metric-income">
                <span className="dn-finance-metric-heading"><ArrowDownLeft size={18} aria-hidden="true" /> Income</span>
                <strong>{totals.income}</strong>
              </div>
              <div className="dn-finance-metric dn-finance-metric-expense">
                <span className="dn-finance-metric-heading"><ArrowUpRight size={18} aria-hidden="true" /> Expense</span>
                <strong>{totals.expense}</strong>
              </div>
              <div className={`dn-finance-metric dn-finance-metric-balance${summary.balance < 0 ? ' is-negative' : ''}`}>
                <span className="dn-finance-metric-heading"><Wallet size={18} aria-hidden="true" /> Balance</span>
                <strong>{totals.balance}</strong>
              </div>
            </div>
          </section>
          {planLoadError ? <div role="alert" className="financial-load-error">Unable to load expense plans.{' '}
            <button type="button" onClick={retryPlans}>Retry plans</button>
          </div> : plans.length ? <ExpensePlanEntry plans={plans} expanded={Boolean(planView)} buttonRef={planEntryRef} onOpen={openPlanList} /> : null}
          <TransactionHistory transactions={sorted} candidates={searchCandidates} totalCount={allTransactions.length} filters={filters} onFilters={changeFilters} conditions={conditions}
            onResetDefaults={restoreSavedFilters} canResetDefaults={canResetFilters} savedDefaults={settingsDefaults}
            events={events} onEdit={openEdit} onDelete={(target) => { setDeleteError(''); setDeleteTarget(target); }} onExport={exportVisibleTransactions} hasExpensePlans={plans.length > 0} />
        </section>}
      <AnimatePresence initial={false} onExitComplete={() => { if (!dialogOpen) setEditing(null); }}>
        {dialogOpen ? (
          <ModalDialog key="transaction-editor" fallbackFocusRef={financeSummaryRef} title={editing ? 'Edit Transaction' : 'Add Transaction'} className="dn-transaction-dialog" formFooter closeDisabled={busy}
            onDismissed={() => {
              const notice = pendingSaveNotice.current;
              pendingSaveNotice.current = null;
              if (!notice || !records.isCurrent(notice.context)) return;
              showTransactionSaveCue(ledgerRef.current, notice.transaction);
              showToast(notice.message, 'success');
            }}
            onClose={() => { if (!savingRef.current && !busy) { setDialogOpen(false); } }}>
            <TransactionForm initialTransaction={editing} defaultKind={defaultKind} presetLink={activityPreset} events={events}
              onSubmit={handleSave} busy={busy} onCancel={() => { setDialogOpen(false); }} />
          </ModalDialog>
        ) : null}
        {planView ? <ExpensePlanSheet key="expense-plans" view={planView} plans={plans} events={events} busy={busy} error={savingError} notice={planNotice}
          onClose={closePlan}
          onDismissed={() => requestAnimationFrame(() => {
            if (!document.querySelector('[role="dialog"][aria-modal="true"]')) {
              (planEntryRef.current || financeSummaryRef.current)?.focus({ preventScroll: true });
            }
          })}
          onSelect={openPlan} onNavigate={switchPlanView} onSave={runPlan} onConfirm={() => runPlan()} /> : null}
      </AnimatePresence>
      {deleteTarget ? <ConfirmDialog title="Delete transaction?" fallbackFocusRef={financeSummaryRef} busy={busy} busyLabel="Deleting…" error={deleteError}
        message={'Delete “' + (deleteTarget.name || deleteTarget.title || 'this transaction') + '”? This cannot be undone.'}
        onConfirm={handleDelete} onCancel={() => { if (!busy) setDeleteTarget(null); }}
        confirmLabel="Delete" /> : null}
    </div>
  );
}

 
// A new account or Guest sample must never inherit an existing account's
// edit/delete dialogs, mutation drafts or quick-create prefilled links.
export default function Financials() {
  const user = useAppStore((state) => state.user);
  const isGuest = useAppStore((state) => state.isGuest);
  const sample = getActiveSampleScenario(user?.uid);
  const identity = JSON.stringify([isGuest ? 'guest' : 'user', user?.uid || null, sample]);
  return <FinancialsContent key={identity} />;
}
