import { activityTime } from '../../utils/activityTime';
import DebouncedFilterInput from '../common/DebouncedFilterInput';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Download, Pencil, ReceiptText, RotateCcw } from 'lucide-react';
import SwipeActionCard from '../common/SwipeActionCard';
import ListControls from '../common/ListControls';
import SortControl from '../common/SortControl';
import { TRANSACTION_SORT_OPTIONS, transactionSortForField, transactionSortSummary } from '../../utils/userListSort';
import RichText from '../common/RichText';
import ConditionBuilder, { ConditionChips } from '../common/ConditionBuilder';
import { Link } from 'react-router-dom';
import { activityDetailPath } from '../../utils/activityDetail';
import { paymentMethodLabel } from '../../utils/paymentMethod';
import { transactionListKey } from '../../utils/transactionFilters';
import './TransactionEmptyPremium.css';
import '../common/RecordCardPremium.css';

export const formatTransactionMoney = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(Number(amount) || 0);
const money = (amount) => Number.isFinite(Number(amount)) ? formatTransactionMoney(amount) : 'Amount unavailable';
const dateLabel = (date) => {
  if (!date) return 'Date not set';
  const parsed = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  return Number.isFinite(parsed.getTime())
    ? parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Date not set';
};

export function TransactionCard({ transaction, events = [], onEdit, onDelete, onOpen, showActivity = false, compact = false, readOnly = false, saveCueKey }) {
  const isIncome = transaction.transactionKind === 'income';
  const event = events.find((item) => (item.id || item.firestoreId) === transaction.eventId);
  const activity = event?.activities?.find((item) => item.id === transaction.activityId || (item.mergedActivityIds || []).includes(transaction.activityId));
  const eventTitle = event?.name || transaction.eventTitle || (transaction.eventId ? 'Unavailable moment' : '');
  const activityTitle = activity?.title || transaction.activityTitle;
  const category = isIncome ? transaction.type : transaction.category;

  if (compact) {
    return (
      <article className="dn-transaction-card dn-transaction-card-compact" role="listitem">
        <div className="dn-transaction-card-core">
          <span className={isIncome ? 'dn-transaction-icon is-income' : 'dn-transaction-icon is-expense'}>
            {isIncome ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
          </span>
          <span className="dn-transaction-copy">
            <strong>{transaction.name || transaction.title || (isIncome ? 'Income' : 'Expense')}</strong>
            <small>{dateLabel(transaction.date)}{activityTime(transaction) ? ` · ${activityTime(transaction)}` : ''} · {category || 'Other'} · {paymentMethodLabel(transaction.paymentMethod)}</small>
          </span>
          <strong className={isIncome ? 'dn-transaction-value is-income' : 'dn-transaction-value is-expense'}>
            {isIncome ? '+' : '−'} {money(transaction.amount)}
          </strong>
        </div>
      </article>
    );
  }

  const Card = readOnly ? 'article' : SwipeActionCard;
  const transactionLabel = transaction.name || transaction.title || 'Transaction';
  const actionProps = readOnly ? {} : {
    as: 'article', mainClassName: 'dn-transaction-swipe-content',
    label: transactionLabel, openOnTap: true,
    menuButton: Boolean(onEdit || onDelete), menuLabel: `Actions for ${transactionLabel}`, menuButtonText: 'Actions',
    onOpen: onOpen ? () => onOpen(transaction) : undefined,
    otherActions: onEdit ? [{ label: 'Edit', icon: Pencil, onClick: () => onEdit(transaction) }] : [],
    onDelete: onDelete ? () => onDelete(transaction) : undefined,
  };
  return (
    <Card role="listitem" className={`dn-transaction-card dn-v2-transaction-card ${isIncome ? 'is-income' : 'is-expense'}`} {...actionProps}>
      <div className="dn-transaction-card-core">
        <span className={isIncome ? 'dn-transaction-icon is-income' : 'dn-transaction-icon is-expense'}>
          {isIncome ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
        </span>
        <div className="dn-transaction-copy">
          <strong>{transaction.name || transaction.title || (isIncome ? 'Income' : 'Expense')}</strong>
          <div className="dn-transaction-card-side">
            <strong className={isIncome ? 'dn-transaction-value is-income' : 'dn-transaction-value is-expense'}>
              {isIncome ? '+' : '−'} {money(transaction.amount)}
            </strong>
          </div>
          <span className="dn-transaction-meta">
            <span>{dateLabel(transaction.date)}{activityTime(transaction) ? ` · ${activityTime(transaction)}` : ''}</span>
            <span>{category || 'Other'}</span>
            <span>{paymentMethodLabel(transaction.paymentMethod)}</span>
          </span>
          {showActivity ? <span className="dn-transaction-activity-label">{isIncome ? 'Income' : 'Expense'}{activityTitle ? ` · ${activityTitle}` : ''}</span> : null}
          {transaction.eventId || activityTitle || transaction.notes || transaction.description ? (
            <details className="dn-transaction-details" onClick={(event) => event.stopPropagation()}>
              <summary>
                <span className="dn-transaction-details-label">Details
                  {eventTitle ? <small title={eventTitle}> · {eventTitle}</small> : null}
                </span>
                <ChevronDown size={13} aria-hidden="true" />
              </summary>
              <div className="dn-transaction-details-content">
                {transaction.eventId ? <small>Moment: {eventTitle}</small> : null}
                {activityTitle ? <small>Activity: {activity && event ? <Link to={activityDetailPath(event.id || event.firestoreId, activity.id)}>{activityTitle}</Link> : activityTitle}</small> : null}
                {transaction.notes || transaction.description ? <RichText className="dn-transaction-note" value={transaction.notes || transaction.description} /> : null}
              </div>
            </details>
          ) : null}
        </div>
      </div>
      {saveCueKey ? <span aria-hidden="true" data-dn-transaction-save-cue={saveCueKey} /> : null}
    </Card>
  );
}

export default function TransactionHistory({
  transactions, candidates, totalCount = transactions.length, filters, onFilters, conditions, events, onEdit, onDelete,
  onResetDefaults, canResetDefaults = false, onExport, savedDefaults, hasExpensePlans = false,
}) {
  const [sortField, sortDirection] = filters.sort.split('-');
  const hasSearch = Boolean(filters.search?.trim());
  const canRestoreDefaults = canResetDefaults && Boolean(conditions.activeCount || hasSearch);
  const resetAllFilters = () => onResetDefaults?.();
  return (
    <section className="transactions-panel dn-transactions-page" aria-label="Transactions">
      <ListControls title="Transaction filters" builder
        refine={{ describeSortChanges: true, conditions, candidates, sort: { field: sortField, direction: sortDirection,
          options: TRANSACTION_SORT_OPTIONS, label: 'Sort transactions',
          onChange: (field, direction) => onFilters({ sort: field + '-' + direction }) },
          defaults: { group: savedDefaults?.group,
            field: String(savedDefaults?.filters?.sort || 'date-desc').split('-')[0],
            direction: String(savedDefaults?.filters?.sort || 'date-desc').split('-')[1] } }}
        activeCount={conditions.activeCount} resultCount={transactions.length} totalCount={totalCount}
        resultLabel="transactions" summary={transactionSortSummary(filters.sort)} chips={<ConditionChips filter={conditions} />}
        sort={<SortControl field={sortField} direction={sortDirection} compactDirection options={TRANSACTION_SORT_OPTIONS} label="Sort transactions"
          onFieldChange={(field) => onFilters({ sort: transactionSortForField(field) })}
          onToggleDirection={() => onFilters({ sort: `${sortField}-${sortDirection === 'asc' ? 'desc' : 'asc'}` })} />}
        canReset={canResetDefaults} onReset={resetAllFilters}
        trailingAction={totalCount > 0 ? <button className="dn-transactions-export" type="button" onClick={onExport}
          disabled={!transactions.length || !onExport}
          aria-description={`${transactions.length} matching ${transactions.length === 1 ? 'transaction' : 'transactions'} in the current order.`}
          title="Export only matching transactions in their current order">
          <Download size={14} aria-hidden="true" /><span>Export CSV</span>
        </button> : null}
        search={<DebouncedFilterInput clearable scopeKey={conditions.editorKey} id="transaction-filter-search" type="search" aria-label="Search transactions" placeholder="Search ledger"
          value={filters.search} onChange={(event) => onFilters({ search: event.target.value })} />}>
        <ConditionBuilder filter={conditions} title="Transaction conditions" />
      </ListControls>
      <div className="dn-transactions-results" role={transactions.length ? 'list' : 'region'} aria-label="Filtered transactions">
        {transactions.length ? transactions.map((item) => (
          <TransactionCard key={item.stableTransactionKey} transaction={item} saveCueKey={transactionListKey(item.transactionKind, item)}
            events={events} onEdit={onEdit} onDelete={onDelete} />
        )) : (
          <div className="transactions-empty dn-transactions-empty-premium" role="status">
            <span className="dn-transactions-empty-symbol" aria-hidden="true"><ReceiptText size={23} strokeWidth={1.6} /></span>
            <strong>{totalCount ? 'No matching transactions' : 'No transactions yet'}</strong>
            <p>{totalCount
              ? 'Nothing matches your current search or filters.'
              : hasExpensePlans ? 'Record a payment from Upcoming expenses to see it here.'
                : 'Transactions you record will appear here.'}</p>
            {totalCount > 0 && (hasSearch || canRestoreDefaults) ? (
              <div className="dn-empty-recovery-actions">
                {hasSearch ? (
                  <button type="button" className="dn-transactions-empty-reset" onClick={() => { onFilters({ search: '' }); document.getElementById('transaction-filter-search')?.focus({ preventScroll: true }); }}>
                    Clear search
                  </button>
                ) : null}
                {canRestoreDefaults ? (
                  <button type="button" className="dn-transactions-empty-reset" onClick={() => { resetAllFilters(); document.getElementById('transaction-filter-search')?.focus({ preventScroll: true }); }}>
                    <RotateCcw size={15} aria-hidden="true" /> Restore saved defaults
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
