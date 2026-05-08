import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { firestoreApi } from '../lib/firestore';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertCircle,
  BarChart2,
  PieChart,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  ChevronDown
} from 'lucide-react';
import DonutChart from '../components/charts/DonutChart';
import BarChart from '../components/charts/BarChart';
import SparkLine from '../components/charts/SparkLine';

interface DashboardSummary {
  total_income: number;
  total_expenses: number;
  balance: number;
  transaction_count: number;
}

interface CategorySpending {
  categoryId: string;
  category: string;
  amount: number;
}

interface TopTransaction {
  description: string;
  amount: number;
  type: string;
  date: string;
}

interface CategoryTooltipState {
  categoryId: string;
  label: string;
  color: string;
  x: number;
  y: number;
  caretOnLeft: boolean;
  otherCategories?: Array<{ category: string; amount: number; categoryId: string }>;
  totalSpend?: number;
}

function CategoryTooltip({
  categoryId,
  label,
  color,
  x,
  y,
  caretOnLeft,
  month,
  otherCategories,
  totalSpend
}: CategoryTooltipState & { month: string | null }) {
  const [transactions, setTransactions] = useState<TopTransaction[] | null>(null);
  const [loading, setLoading] = useState(true);
  const prevKey = useRef('');
  const isOther = categoryId === '__other__';

  useEffect(() => {
    if (isOther) { setLoading(false); return; }
    const key = `${categoryId}:${month}`;
    if (prevKey.current === key) return;
    prevKey.current = key;
    setLoading(true);
    firestoreApi.getTopTransactionsForCategory(categoryId, month, 5)
      .then(setTransactions)
      .catch(() => setTransactions([]))
      .finally(() => setLoading(false));
  }, [categoryId, month, isOther]);

  const tooltipW = 288;

  const style: React.CSSProperties = {
    position: 'fixed',
    zIndex: 9999,
    top: y,
    left: x,
    transform: 'translateY(-50%)',
    pointerEvents: 'none'
  };

  return createPortal(
    <div style={style} className="w-72">
      <div className="relative bg-slate-800 border border-slate-600/60 rounded-xl shadow-2xl p-3.5 text-xs">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
          <span className="text-slate-200 font-semibold text-sm">{label}</span>
        </div>

        {isOther && otherCategories ? (
          <>
            <p className="text-slate-400 text-xs mb-2 font-medium uppercase tracking-wide">Breakdown</p>
            <div className="space-y-1.5">
              {otherCategories.map((c, i) => {
                const pct = totalSpend && totalSpend > 0 ? (c.amount / totalSpend) * 100 : 0;
                return (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <p className="text-slate-300 truncate flex-1">{c.category}</p>
                    <p className="shrink-0 text-slate-400 w-10 text-right">{pct.toFixed(1)}%</p>
                    <p className="shrink-0 font-semibold text-rose-400 w-16 text-right">
                      ${c.amount.toFixed(2)}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <p className="text-slate-400 text-xs mb-2 font-medium uppercase tracking-wide">
              Top transactions{month ? '' : ' (all time)'}
            </p>
            {loading ? (
              <p className="text-slate-500 italic py-1">Loading...</p>
            ) : !transactions || transactions.length === 0 ? (
              <p className="text-slate-500 italic py-1">No transactions</p>
            ) : (
              <div className="space-y-1.5">
                {transactions.map((t, i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <p className="text-slate-300 truncate flex-1">{t.description}</p>
                    <p className="shrink-0 font-semibold text-rose-400">
                      ${t.amount.toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {caretOnLeft ? (
          <div className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-2.5 h-2.5 bg-slate-800 border-l border-b border-slate-600/60 rotate-45" />
        ) : (
          <div className="absolute top-1/2 -translate-y-1/2 -right-1.5 w-2.5 h-2.5 bg-slate-800 border-r border-t border-slate-600/60 rotate-45" />
        )}
      </div>
    </div>,
    document.body
  );
}

interface MonthlyTrend {
  month: string;
  income: number;
  expenses: number;
}

const CHART_COLORS = [
  '#22d3ee', '#3b82f6', '#f59e0b', '#10b981',
  '#ef4444', '#8b5cf6', '#f97316', '#06b6d4',
  '#84cc16', '#ec4899'
];

const MIN_TRANSACTIONS_FOR_INSIGHTS = 5;
const MIN_MONTHS_FOR_TREND = 2;

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

function formatCompact(amount: number) {
  if (Math.abs(amount) >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (Math.abs(amount) >= 1_000) return `$${(amount / 1_000).toFixed(1)}k`;
  return formatCurrency(amount);
}

function DataSufficiencyBanner({ transactionCount, monthCount }: { transactionCount: number; monthCount: number }) {
  const missingTransactions = transactionCount < MIN_TRANSACTIONS_FOR_INSIGHTS;
  const missingTrend = monthCount < MIN_MONTHS_FOR_TREND;

  if (!missingTransactions && !missingTrend) return null;

  return (
    <div className="bg-amber-900/20 border border-amber-700/40 rounded-2xl p-4 mb-6 flex items-start gap-3">
      <AlertCircle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
      <div>
        <p className="text-amber-300 font-medium text-sm">Limited data available</p>
        <p className="text-amber-400/70 text-xs mt-0.5">
          {missingTransactions && `Upload at least ${MIN_TRANSACTIONS_FOR_INSIGHTS - transactionCount} more transaction${MIN_TRANSACTIONS_FOR_INSIGHTS - transactionCount !== 1 ? 's' : ''} to unlock spending insights. `}
          {missingTrend && `${MIN_MONTHS_FOR_TREND - monthCount} more month${MIN_MONTHS_FOR_TREND - monthCount !== 1 ? 's' : ''} of data needed for trend charts.`}
        </p>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  suffix,
  icon: Icon,
  trend,
  trendData,
  colorClass,
  bgClass
}: {
  label: string;
  value: number;
  suffix?: string;
  icon: React.ElementType;
  trend?: { percent: number; positive: boolean } | null;
  trendData?: number[];
  colorClass: string;
  bgClass: string;
}) {
  const displayValue = suffix === '%'
    ? `${value.toFixed(1)}%`
    : formatCompact(value);

  return (
    <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm font-medium">{label}</p>
          <p className={`text-2xl font-bold mt-1 ${colorClass}`}>{displayValue}</p>
        </div>
        <div className={`p-3 rounded-xl ${bgClass}`}>
          <Icon className={`w-5 h-5 ${colorClass}`} />
        </div>
      </div>
      <div className="flex items-end justify-between">
        {trend !== null && trend !== undefined ? (
          <div className={`flex items-center gap-1 text-xs font-medium ${trend.positive ? 'text-emerald-400' : 'text-red-400'}`}>
            {trend.positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(trend.percent).toFixed(1)}% vs last month
          </div>
        ) : (
          <span />
        )}
        {trendData && trendData.length >= 2 && (
          <SparkLine
            data={trendData}
            color={
              colorClass.includes('emerald') ? '#34d399'
              : colorClass.includes('red') ? '#f87171'
              : '#22d3ee'
            }
          />
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [categorySpending, setCategorySpending] = useState<CategorySpending[]>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrend[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<CategoryTooltipState | null>(null);

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    loadCategorySpending();
  }, [selectedMonth]);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [summaryData, categoryData, trendData] = await Promise.all([
        firestoreApi.getDashboardSummary(),
        firestoreApi.getSpendingByCategoryForMonth(null),
        firestoreApi.getMonthlyTrend()
      ]);
      setSummary(summaryData);
      setCategorySpending(categoryData);
      setMonthlyTrend(trendData);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadCategorySpending = useCallback(async () => {
    try {
      setCategoryLoading(true);
      const data = await firestoreApi.getSpendingByCategoryForMonth(selectedMonth);
      setCategorySpending(data);
    } catch (err) {
      // ignore
    } finally {
      setCategoryLoading(false);
    }
  }, [selectedMonth]);

  const hasSufficientData = summary && summary.transaction_count >= MIN_TRANSACTIONS_FOR_INSIGHTS;
  const monthCount = monthlyTrend.length;

  const sortedCategories = useMemo(() =>
    [...categorySpending].sort((a, b) => b.amount - a.amount),
    [categorySpending]
  );

  const totalCategorySpend = useMemo(() =>
    sortedCategories.reduce((sum, c) => sum + c.amount, 0),
    [sortedCategories]
  );

  const topCategories = sortedCategories.slice(0, 8);
  const otherCategories = sortedCategories.slice(8);
  const otherTotal = otherCategories.reduce((sum, c) => sum + c.amount, 0);

  const donutSegments = [
    ...topCategories.map((cat, i) => ({
      categoryId: cat.categoryId,
      label: cat.category,
      value: cat.amount,
      color: CHART_COLORS[i % CHART_COLORS.length]
    })),
    ...(otherTotal > 0 ? [{
      categoryId: '__other__',
      label: `${otherCategories.length} other categories`,
      value: otherTotal,
      color: '#475569'
    }] : [])
  ];

  const handleDonutHover = useCallback((
    segment: { categoryId?: string; label: string; color: string } | null,
    event?: React.MouseEvent<SVGPathElement>
  ) => {
    if (!segment || !event) {
      setHoveredTooltip(null);
      return;
    }
    const rect = (event.currentTarget as SVGPathElement).closest('svg')!.getBoundingClientRect();
    const tooltipW = 288;
    const fitsRight = rect.right + 10 + tooltipW <= window.innerWidth;
    const x = fitsRight ? rect.right + 10 : rect.left - 10 - tooltipW;
    const catId = segment.categoryId || segment.label;
    setHoveredTooltip({
      categoryId: catId,
      label: segment.label,
      color: segment.color,
      x,
      y: rect.top + rect.height / 2,
      caretOnLeft: fitsRight,
      ...(catId === '__other__' ? { otherCategories, totalSpend: totalCategorySpend } : {})
    });
  }, [otherCategories, totalCategorySpend]);

  const savingsRate = summary && summary.total_income > 0
    ? ((summary.total_income - summary.total_expenses) / summary.total_income) * 100
    : null;

  const expenseRatio = summary && summary.total_income > 0
    ? (summary.total_expenses / summary.total_income) * 100
    : null;

  const lastTwoMonths = monthlyTrend.slice(-2);
  const incomeTrend = lastTwoMonths.length === 2 && lastTwoMonths[0].income > 0
    ? {
        percent: ((lastTwoMonths[1].income - lastTwoMonths[0].income) / lastTwoMonths[0].income) * 100,
        positive: lastTwoMonths[1].income >= lastTwoMonths[0].income
      }
    : null;

  const expenseTrend = lastTwoMonths.length === 2 && lastTwoMonths[0].expenses > 0
    ? {
        percent: ((lastTwoMonths[1].expenses - lastTwoMonths[0].expenses) / lastTwoMonths[0].expenses) * 100,
        positive: lastTwoMonths[1].expenses <= lastTwoMonths[0].expenses
      }
    : null;

  const incomeSparkData = monthlyTrend.map(m => m.income);
  const expenseSparkData = monthlyTrend.map(m => m.expenses);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent mb-6">
          Financial Dashboard
        </h2>
        <div className="flex items-center justify-center h-64">
          <div className="text-cyan-400">Loading dashboard...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent mb-6">
          Financial Dashboard
        </h2>
        <div className="bg-red-900/20 border border-red-700/40 rounded-2xl p-6 text-red-400">
          Failed to load dashboard: {error}
        </div>
      </div>
    );
  }

  if (!summary || summary.transaction_count === 0) {
    return (
      <div className="max-w-7xl mx-auto">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent mb-6">
          Financial Dashboard
        </h2>
        <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-12 text-center">
          <BarChart2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <p className="text-slate-400 text-lg font-medium">No data yet</p>
          <p className="text-slate-500 text-sm mt-1">Upload a CSV file with transactions to see your financial dashboard.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
          Financial Dashboard
        </h2>
        <span className="text-xs text-slate-500 bg-slate-800/50 px-3 py-1 rounded-full border border-slate-700/40">
          {summary.transaction_count} transaction{summary.transaction_count !== 1 ? 's' : ''}
        </span>
      </div>

      <DataSufficiencyBanner
        transactionCount={summary.transaction_count}
        monthCount={monthCount}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <SummaryCard
          label="Total Income"
          value={summary.total_income}
          icon={TrendingUp}
          trend={incomeTrend}
          trendData={incomeSparkData}
          colorClass="text-emerald-400"
          bgClass="bg-emerald-900/20"
        />
        <SummaryCard
          label="Total Expenses"
          value={summary.total_expenses}
          icon={TrendingDown}
          trend={expenseTrend}
          trendData={expenseSparkData}
          colorClass="text-red-400"
          bgClass="bg-red-900/20"
        />
        <SummaryCard
          label="Net Balance"
          value={summary.balance}
          icon={DollarSign}
          trend={null}
          colorClass={summary.balance >= 0 ? 'text-cyan-400' : 'text-red-400'}
          bgClass={summary.balance >= 0 ? 'bg-cyan-900/20' : 'bg-red-900/20'}
        />
        <SummaryCard
          label="Savings Rate"
          value={savingsRate ?? 0}
          suffix="%"
          icon={Wallet}
          trend={null}
          colorClass={
            savingsRate !== null && savingsRate >= 20 ? 'text-emerald-400'
            : savingsRate !== null && savingsRate >= 0 ? 'text-amber-400'
            : 'text-red-400'
          }
          bgClass="bg-slate-800/40"
        />
      </div>

      {expenseRatio !== null && (
        <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6 mb-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-slate-300 font-medium">Expense Ratio</p>
              <p className="text-slate-500 text-xs mt-0.5">Percentage of income spent</p>
            </div>
            <div className="text-right">
              <span className={`text-lg font-bold ${
                expenseRatio > 100 ? 'text-red-400'
                : expenseRatio > 80 ? 'text-amber-400'
                : 'text-emerald-400'
              }`}>
                {expenseRatio.toFixed(1)}%
              </span>
              <p className="text-slate-500 text-xs">
                {expenseRatio > 100 ? 'Spending exceeds income'
                : expenseRatio > 80 ? 'High spend ratio'
                : 'Healthy ratio'}
              </p>
            </div>
          </div>
          <div className="w-full bg-slate-800/60 rounded-full h-3 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                expenseRatio > 100
                  ? 'bg-gradient-to-r from-red-600 to-red-400'
                  : expenseRatio > 80
                    ? 'bg-gradient-to-r from-amber-600 to-amber-400'
                    : 'bg-gradient-to-r from-emerald-700 to-emerald-400'
              }`}
              style={{ width: `${Math.min(expenseRatio, 100)}%` }}
            />
          </div>
          {expenseRatio > 100 && summary && (
            <p className="mt-2 text-xs text-red-400 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              You are spending {formatCurrency(summary.total_expenses - summary.total_income)} more than your income.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {monthlyTrend.length >= MIN_MONTHS_FOR_TREND ? (
          <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-cyan-400" />
                <h3 className="text-slate-200 font-semibold">Monthly Income vs. Expenses</h3>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-emerald-400/75" />
                  <span className="text-xs text-slate-400">Income</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-red-400/75" />
                  <span className="text-xs text-slate-400">Expenses</span>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <BarChart
                data={monthlyTrend.map(m => ({ label: m.month, income: m.income, expenses: m.expenses }))}
                height={320}
              />
            </div>
          </div>
        ) : (
          <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6 flex items-center justify-center min-h-[220px]">
            <div className="text-center">
              <BarChart2 className="w-10 h-10 text-slate-700 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">
                Need {MIN_MONTHS_FOR_TREND - monthCount} more month{MIN_MONTHS_FOR_TREND - monthCount !== 1 ? 's' : ''} of data
              </p>
              <p className="text-slate-600 text-xs mt-1">Trend chart will appear here</p>
            </div>
          </div>
        )}

        {hasSufficientData ? (
          <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-cyan-400" />
                <h3 className="text-slate-200 font-semibold">Spending by Category</h3>
                {categoryLoading && (
                  <span className="text-xs text-slate-500 italic">Loading...</span>
                )}
              </div>
              <div className="relative">
                <select
                  value={selectedMonth || ''}
                  onChange={e => setSelectedMonth(e.target.value || null)}
                  className="appearance-none bg-slate-800/60 border border-slate-700/50 text-slate-300 text-xs rounded-lg pl-3 pr-7 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 cursor-pointer hover:border-slate-600/70 transition-colors"
                >
                  <option value="">All time</option>
                  {[...monthlyTrend].reverse().map(m => {
                    const [year, month] = m.month.split('-');
                    const label = new Date(parseInt(year), parseInt(month) - 1)
                      .toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                    return (
                      <option key={m.month} value={m.month}>{label}</option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
              </div>
            </div>
            {sortedCategories.length === 0 && !categoryLoading ? (
              <div className="flex items-center justify-center min-h-[160px]">
                <p className="text-slate-500 text-sm">No expense data for this month</p>
              </div>
            ) : (
              <div className="flex gap-6 items-center">
                <div
                  className="shrink-0"
                  onMouseLeave={() => setHoveredTooltip(null)}
                >
                  <DonutChart
                    segments={donutSegments}
                    total={totalCategorySpend}
                    size={160}
                    thickness={32}
                    hoveredId={hoveredTooltip?.categoryId ?? null}
                    onHover={handleDonutHover}
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  {topCategories.map((cat, i) => {
                    const pct = totalCategorySpend > 0 ? (cat.amount / totalCategorySpend) * 100 : 0;
                    const isHovered = hoveredTooltip?.categoryId === cat.categoryId;
                    return (
                      <div
                        key={cat.categoryId}
                        className={`flex items-center gap-2 rounded-lg px-1.5 py-0.5 transition-colors cursor-default ${isHovered ? 'bg-slate-700/40' : ''}`}
                        onMouseEnter={e => {
                          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                          const tooltipW = 288;
                          const fitsRight = rect.right + 10 + tooltipW <= window.innerWidth;
                          const x = fitsRight ? rect.right + 10 : rect.left - 10 - tooltipW;
                          setHoveredTooltip({
                            categoryId: cat.categoryId,
                            label: cat.category,
                            color: CHART_COLORS[i % CHART_COLORS.length],
                            x,
                            y: rect.top + rect.height / 2,
                            caretOnLeft: fitsRight
                          });
                        }}
                        onMouseLeave={() => setHoveredTooltip(null)}
                      >
                        <div
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs truncate transition-colors ${isHovered ? 'text-slate-100' : 'text-slate-300'}`}>{cat.category}</span>
                            <span className="text-xs text-slate-400 shrink-0">{pct.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-slate-800/60 rounded-full h-1 mt-0.5">
                            <div
                              className="h-full rounded-full transition-all duration-200"
                              style={{
                                width: `${pct}%`,
                                background: CHART_COLORS[i % CHART_COLORS.length],
                                opacity: hoveredTooltip && !isHovered ? 0.35 : 1
                              }}
                            />
                          </div>
                        </div>
                        <span className="text-xs text-slate-400 shrink-0 w-16 text-right">
                          {formatCompact(cat.amount)}
                        </span>
                      </div>
                    );
                  })}
                  {otherCategories.length > 0 && (() => {
                    const pct = totalCategorySpend > 0 ? (otherTotal / totalCategorySpend) * 100 : 0;
                    const isHovered = hoveredTooltip?.categoryId === '__other__';
                    return (
                      <div
                        className={`flex items-center gap-2 rounded-lg px-1.5 py-0.5 transition-colors cursor-default ${isHovered ? 'bg-slate-700/40' : ''}`}
                        onMouseEnter={e => {
                          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                          const tooltipW = 288;
                          const fitsRight = rect.right + 10 + tooltipW <= window.innerWidth;
                          const x = fitsRight ? rect.right + 10 : rect.left - 10 - tooltipW;
                          setHoveredTooltip({
                            categoryId: '__other__',
                            label: `+${otherCategories.length} more categories`,
                            color: '#475569',
                            x,
                            y: rect.top + rect.height / 2,
                            caretOnLeft: fitsRight,
                            otherCategories,
                            totalSpend: totalCategorySpend
                          });
                        }}
                        onMouseLeave={() => setHoveredTooltip(null)}
                      >
                        <div className="w-2 h-2 rounded-full shrink-0 bg-slate-500" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500">+{otherCategories.length} more categories</span>
                            <span className="text-xs text-slate-500">{pct.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-slate-800/60 rounded-full h-1 mt-0.5">
                            <div
                              className="h-full rounded-full transition-all duration-200 bg-slate-500"
                              style={{
                                width: `${pct}%`,
                                opacity: hoveredTooltip && !isHovered ? 0.35 : 1
                              }}
                            />
                          </div>
                        </div>
                        <span className="text-xs text-slate-500 shrink-0 w-16 text-right">
                          {formatCompact(otherTotal)}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6 flex items-center justify-center min-h-[220px]">
            <div className="text-center">
              <PieChart className="w-10 h-10 text-slate-700 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">More data needed</p>
              <p className="text-slate-600 text-xs mt-1">Category breakdown will appear here</p>
            </div>
          </div>
        )}
        {hoveredTooltip && (
          <CategoryTooltip {...hoveredTooltip} month={selectedMonth} />
        )}
      </div>

      {hasSufficientData && monthlyTrend.length >= 1 && (
        <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl p-6">
          <h3 className="text-slate-200 font-semibold mb-4">Monthly Breakdown</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800/50">
                  <th className="text-left text-xs text-slate-500 uppercase tracking-wider pb-3 pr-4">Month</th>
                  <th className="text-right text-xs text-slate-500 uppercase tracking-wider pb-3 pr-4">Income</th>
                  <th className="text-right text-xs text-slate-500 uppercase tracking-wider pb-3 pr-4">Expenses</th>
                  <th className="text-right text-xs text-slate-500 uppercase tracking-wider pb-3 pr-4">Net</th>
                  <th className="text-right text-xs text-slate-500 uppercase tracking-wider pb-3">Savings Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/30">
                {[...monthlyTrend].reverse().map((row) => {
                  const net = row.income - row.expenses;
                  const rate = row.income > 0 ? ((net / row.income) * 100) : null;
                  const [year, month] = row.month.split('-');
                  const label = new Date(parseInt(year), parseInt(month) - 1)
                    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
                  return (
                    <tr key={row.month} className="hover:bg-slate-800/20 transition-colors">
                      <td className="py-3 pr-4 text-slate-300">{label}</td>
                      <td className="py-3 pr-4 text-right text-emerald-400 font-medium">{formatCurrency(row.income)}</td>
                      <td className="py-3 pr-4 text-right text-red-400 font-medium">{formatCurrency(row.expenses)}</td>
                      <td className={`py-3 pr-4 text-right font-semibold ${net >= 0 ? 'text-cyan-400' : 'text-red-400'}`}>
                        {net >= 0 ? '+' : ''}{formatCurrency(net)}
                      </td>
                      <td className="py-3 text-right">
                        {rate !== null ? (
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                            rate >= 20
                              ? 'bg-emerald-900/30 text-emerald-300 border border-emerald-700/30'
                              : rate >= 0
                                ? 'bg-amber-900/30 text-amber-300 border border-amber-700/30'
                                : 'bg-red-900/30 text-red-300 border border-red-700/30'
                          }`}>
                            {rate.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-slate-600 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
