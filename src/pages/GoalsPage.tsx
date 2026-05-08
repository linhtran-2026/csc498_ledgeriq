import { useState, useEffect, useRef } from 'react';
import { firestoreApi } from '../lib/firestore';
import {
  Target,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Calendar,
  DollarSign,
  X,
  ChevronRight,
  Clock,
  PiggyBank,
  ChevronDown,
  Archive,
  Minus,
  BarChart3,
  Flame,
  ShieldCheck,
  ShieldAlert,
  Zap
} from 'lucide-react';

interface OverallFeasibility {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  avgMonthlySurplus: number;
  hasTransactionData: boolean;
}

interface Goal {
  id: string;
  goal_name: string;
  target_amount: number;
  current_amount: number;
  target_date: string;
  created_at?: any;
}

interface Feasibility {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  avgMonthlySurplus: number;
  requiredMonthlySavings: number;
  monthsRemaining: number;
  amountNeeded: number;
  feasible: boolean;
  surplusAfterSaving: number;
  projectedDate: string | null;
  hasTransactionData: boolean;
}

interface GoalForm {
  goal_name: string;
  target_amount: string;
  current_amount: string;
  target_date: string;
}

const EMPTY_FORM: GoalForm = {
  goal_name: '',
  target_amount: '',
  current_amount: '',
  target_date: ''
};

const MILESTONE_MESSAGES: Record<number, string> = {
  25: "Great start! You're a quarter of the way there!",
  50: "Halfway there — you're crushing it!",
  75: "75% done! The finish line is in sight!",
  100: "Goal achieved! You did it!"
};

function formatCurrency(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

function formatCurrencyPrecise(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function formatDate(yyyymm: string) {
  if (!yyyymm) return '';
  const [y, m] = yyyymm.split('-');
  return new Date(parseInt(y), parseInt(m) - 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function monthsUntil(targetDate: string) {
  const [y, m] = targetDate.split('-').map(Number);
  const now = new Date();
  return Math.max(0, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
}

function progressColor(pct: number) {
  if (pct >= 100) return 'bg-emerald-500';
  if (pct >= 60) return 'bg-blue-500';
  if (pct >= 30) return 'bg-amber-500';
  return 'bg-rose-500';
}

function getMilestone(pct: number): number | null {
  if (pct >= 100) return 100;
  if (pct >= 75) return 75;
  if (pct >= 50) return 50;
  if (pct >= 25) return 25;
  return null;
}

// ─── Confetti ────────────────────────────────────────────────────────────────
interface ConfettiParticle {
  x: number; y: number; vx: number; vy: number;
  color: string; size: number; rotation: number; rotationSpeed: number;
}

const CONFETTI_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#84cc16'];

function ConfettiCanvas({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    particlesRef.current = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * 100,
      vx: (Math.random() - 0.5) * 4,
      vy: 2 + Math.random() * 3,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      size: 6 + Math.random() * 6,
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 8
    }));

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particlesRef.current = particlesRef.current.filter(p => p.y < canvas.height + 20);

      particlesRef.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.rotation += p.rotationSpeed;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });

      if (particlesRef.current.length > 0) {
        frameRef.current = requestAnimationFrame(animate);
      }
    };

    frameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameRef.current);
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none rounded-2xl"
    />
  );
}

// ─── Milestone Banner ─────────────────────────────────────────────────────────
function MilestoneBanner({ milestone, onDismiss }: { milestone: number; onDismiss: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  const colors = {
    25: 'from-blue-600/90 to-cyan-600/90 border-blue-500/50',
    50: 'from-amber-600/90 to-orange-600/90 border-amber-500/50',
    75: 'from-emerald-600/90 to-teal-600/90 border-emerald-500/50',
    100: 'from-emerald-600/90 to-green-600/90 border-emerald-400/60'
  }[milestone] ?? 'from-blue-600/90 to-cyan-600/90 border-blue-500/50';

  return (
    <div className={`relative flex items-center gap-3 px-4 py-3 rounded-xl bg-gradient-to-r ${colors} border animate-pulse-once`}>
      <span className="text-2xl">{milestone === 100 ? '🏆' : milestone === 75 ? '🎯' : milestone === 50 ? '⚡' : '✨'}</span>
      <div>
        <p className="text-white font-bold text-sm">{milestone}% Milestone Reached!</p>
        <p className="text-white/80 text-xs">{MILESTONE_MESSAGES[milestone]}</p>
      </div>
      <button onClick={onDismiss} className="ml-auto text-white/70 hover:text-white">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [form, setForm] = useState<GoalForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feasibilityMap, setFeasibilityMap] = useState<Record<string, Feasibility>>({});
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);
  const [loadingFeasibility, setLoadingFeasibility] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [withdrawGoalId, setWithdrawGoalId] = useState<string | null>(null);
  const [shownMilestones, setShownMilestones] = useState<Record<string, number>>({});
  const [activeMilestone, setActiveMilestone] = useState<{ goalId: string; milestone: number } | null>(null);
  const [showPastGoals, setShowPastGoals] = useState(false);
  const [overallFeasibility, setOverallFeasibility] = useState<OverallFeasibility | null>(null);

  useEffect(() => {
    loadGoals();
    firestoreApi.getOverallFeasibility()
      .then(setOverallFeasibility)
      .catch(() => {});
  }, []);

  const loadGoals = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await firestoreApi.getGoals();
      setGoals(data as Goal[]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingGoal(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowModal(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setForm({
      goal_name: goal.goal_name,
      target_amount: String(goal.target_amount),
      current_amount: String(goal.current_amount || 0),
      target_date: goal.target_date
    });
    setFormError(null);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingGoal(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(form.target_amount);
    const current = parseFloat(form.current_amount) || 0;

    if (!form.goal_name.trim()) { setFormError('Goal name is required.'); return; }
    if (isNaN(target) || target <= 0) { setFormError('Target amount must be a positive number.'); return; }
    if (current < 0) { setFormError('Amount saved cannot be negative.'); return; }
    if (current > target) { setFormError('Amount saved cannot exceed target amount.'); return; }
    if (!form.target_date) { setFormError('Target date is required.'); return; }

    const today = new Date();
    const [y, m] = form.target_date.split('-').map(Number);
    const deadline = new Date(y, m - 1);
    if (deadline <= today) { setFormError('Target date must be in the future.'); return; }

    try {
      setSaving(true);
      setFormError(null);
      if (editingGoal) {
        await firestoreApi.updateGoal(editingGoal.id, {
          name: form.goal_name.trim(),
          target_amount: target,
          current_amount: current,
          deadline: form.target_date
        });
        setFeasibilityMap(prev => { const n = { ...prev }; delete n[editingGoal.id]; return n; });
      } else {
        await firestoreApi.createGoal({
          name: form.goal_name.trim(),
          target_amount: target,
          current_amount: current,
          deadline: form.target_date
        });
      }
      await loadGoals();
      closeModal();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await firestoreApi.deleteGoal(id);
      setGoals(prev => prev.filter(g => g.id !== id));
      setFeasibilityMap(prev => { const n = { ...prev }; delete n[id]; return n; });
      setDeleteConfirmId(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const toggleFeasibility = async (goal: Goal) => {
    if (expandedGoalId === goal.id) {
      setExpandedGoalId(null);
      return;
    }
    setExpandedGoalId(goal.id);
    if (feasibilityMap[goal.id]) return;

    setLoadingFeasibility(goal.id);
    try {
      const result = await firestoreApi.getGoalFeasibility(
        goal.target_amount,
        goal.current_amount || 0,
        goal.target_date
      );
      setFeasibilityMap(prev => ({ ...prev, [goal.id]: result }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingFeasibility(null);
    }
  };

  const handleDeposit = async (goalId: string, amount: number) => {
    try {
      const result = await firestoreApi.addSavingsDeposit(goalId, amount);
      const updatedGoals = goals.map(g =>
        g.id === goalId ? { ...g, current_amount: result.new_amount } : g
      );
      setGoals(updatedGoals);

      const goal = updatedGoals.find(g => g.id === goalId);
      if (goal) {
        const pct = Math.min(100, (goal.current_amount / goal.target_amount) * 100);
        const milestone = getMilestone(pct);
        const prevMilestone = shownMilestones[goalId] ?? 0;
        if (milestone && milestone > prevMilestone) {
          setShownMilestones(prev => ({ ...prev, [goalId]: milestone }));
          setActiveMilestone({ goalId, milestone });
        }
      }

      if (feasibilityMap[goalId]) {
        setFeasibilityMap(prev => { const n = { ...prev }; delete n[goalId]; return n; });
      }

      setDepositGoalId(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleWithdraw = async (goalId: string, amount: number) => {
    try {
      const result = await firestoreApi.withdrawSavings(goalId, amount);
      setGoals(prev => prev.map(g => g.id === goalId ? { ...g, current_amount: result.new_amount } : g));
      if (feasibilityMap[goalId]) {
        setFeasibilityMap(prev => { const n = { ...prev }; delete n[goalId]; return n; });
      }
      setWithdrawGoalId(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Active = not yet 100% complete, Past = 100% complete
  const activeGoals = goals.filter(g => (g.current_amount || 0) < g.target_amount);
  const pastGoals = goals.filter(g => (g.current_amount || 0) >= g.target_amount);

  const totalTargeted = activeGoals.reduce((s, g) => s + g.target_amount, 0);
  const totalSaved = activeGoals.reduce((s, g) => s + (g.current_amount || 0), 0);
  const overallProgress = totalTargeted > 0 ? (totalSaved / totalTargeted) * 100 : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
            Financial Goals
          </h2>
          <p className="text-slate-400 mt-1 text-sm">Track and plan your savings targets</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-colors text-sm shadow-lg shadow-blue-900/30"
        >
          <Plus className="w-4 h-4" />
          New Goal
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-rose-900/30 border border-rose-700/40 rounded-xl text-rose-300 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {goals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SummaryCard
            label="Total Goals"
            value={String(activeGoals.length)}
            sub={`${pastGoals.length} completed`}
            icon={<Target className="w-5 h-5 text-blue-400" />}
            color="blue"
          />
          <SummaryCard
            label="Total Saved"
            value={formatCurrency(totalSaved)}
            sub={`of ${formatCurrency(totalTargeted)} target`}
            icon={<DollarSign className="w-5 h-5 text-emerald-400" />}
            color="emerald"
          />
          <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl p-4">
            <p className="text-slate-400 text-xs font-medium uppercase tracking-wide mb-2">Overall Progress</p>
            <p className="text-2xl font-bold text-white mb-2">{overallProgress.toFixed(0)}%</p>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${progressColor(overallProgress)}`}
                style={{ width: `${Math.min(100, overallProgress)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {activeGoals.length > 0 && overallFeasibility && (
        <GoalsOverview
          activeGoals={activeGoals}
          overallFeasibility={overallFeasibility}
        />
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState onAdd={openCreate} />
      ) : (
        <div className="space-y-6">
          {activeGoals.length > 0 && (
            <div>
              <h3 className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-3">
                Active Goals · sorted by due date
              </h3>
              <div className="space-y-3">
                {activeGoals.map(goal => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    expanded={expandedGoalId === goal.id}
                    feasibility={feasibilityMap[goal.id]}
                    loadingFeasibility={loadingFeasibility === goal.id}
                    onToggleFeasibility={() => toggleFeasibility(goal)}
                    onEdit={() => openEdit(goal)}
                    onDeleteConfirm={() => setDeleteConfirmId(goal.id)}
                    deleteConfirm={deleteConfirmId === goal.id}
                    onDeleteCancel={() => setDeleteConfirmId(null)}
                    onDelete={() => handleDelete(goal.id)}
                    onAddMoney={() => setDepositGoalId(goal.id)}
                    onWithdraw={() => setWithdrawGoalId(goal.id)}
                    showingMilestone={activeMilestone?.goalId === goal.id ? activeMilestone.milestone : null}
                    onDismissMilestone={() => setActiveMilestone(null)}
                  />
                ))}
              </div>
            </div>
          )}

          {activeGoals.length === 0 && pastGoals.length > 0 && (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="p-4 bg-emerald-900/30 rounded-2xl mb-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
              <p className="text-white font-semibold text-lg">All goals completed!</p>
              <p className="text-slate-400 text-sm mt-1">Create a new goal to keep the momentum going.</p>
              <button
                onClick={openCreate}
                className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" /> New Goal
              </button>
            </div>
          )}

          {pastGoals.length > 0 && (
            <div>
              <button
                onClick={() => setShowPastGoals(v => !v)}
                className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase tracking-widest mb-3 hover:text-slate-300 transition-colors"
              >
                <Archive className="w-3.5 h-3.5" />
                Past Goals ({pastGoals.length})
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPastGoals ? 'rotate-180' : ''}`} />
              </button>
              {showPastGoals && (
                <div className="space-y-3">
                  {pastGoals.map(goal => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      expanded={expandedGoalId === goal.id}
                      feasibility={feasibilityMap[goal.id]}
                      loadingFeasibility={loadingFeasibility === goal.id}
                      onToggleFeasibility={() => toggleFeasibility(goal)}
                      onEdit={() => openEdit(goal)}
                      onDeleteConfirm={() => setDeleteConfirmId(goal.id)}
                      deleteConfirm={deleteConfirmId === goal.id}
                      onDeleteCancel={() => setDeleteConfirmId(null)}
                      onDelete={() => handleDelete(goal.id)}
                      onAddMoney={() => {}}
                      onWithdraw={() => {}}
                      showingMilestone={null}
                      onDismissMilestone={() => {}}
                      isPast
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showModal && (
        <GoalModal
          form={form}
          setForm={setForm}
          onSubmit={handleSubmit}
          onClose={closeModal}
          saving={saving}
          error={formError}
          isEdit={!!editingGoal}
        />
      )}

      {depositGoalId && (
        <DepositModal
          goal={goals.find(g => g.id === depositGoalId)!}
          onConfirm={(amount) => handleDeposit(depositGoalId, amount)}
          onClose={() => setDepositGoalId(null)}
        />
      )}

      {withdrawGoalId && (
        <WithdrawModal
          goal={goals.find(g => g.id === withdrawGoalId)!}
          onConfirm={(amount) => handleWithdraw(withdrawGoalId, amount)}
          onClose={() => setWithdrawGoalId(null)}
        />
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub, icon, color }: {
  label: string; value: string; sub: string;
  icon: React.ReactNode; color: 'blue' | 'emerald';
}) {
  const border = color === 'blue' ? 'border-blue-800/40' : 'border-emerald-800/40';
  return (
    <div className={`bg-slate-900/40 border ${border} rounded-2xl p-4`}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-slate-400 text-xs font-medium uppercase tracking-wide">{label}</p>
        {icon}
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
      <p className="text-slate-500 text-xs mt-1">{sub}</p>
    </div>
  );
}

function GoalCard({
  goal, expanded, feasibility, loadingFeasibility,
  onToggleFeasibility, onEdit, onDeleteConfirm, deleteConfirm, onDeleteCancel, onDelete,
  onAddMoney, onWithdraw, showingMilestone, onDismissMilestone, isPast
}: {
  goal: Goal;
  expanded: boolean;
  feasibility?: Feasibility;
  loadingFeasibility: boolean;
  onToggleFeasibility: () => void;
  onEdit: () => void;
  onDeleteConfirm: () => void;
  deleteConfirm: boolean;
  onDeleteCancel: () => void;
  onDelete: () => void;
  onAddMoney: () => void;
  onWithdraw: () => void;
  showingMilestone: number | null;
  onDismissMilestone: () => void;
  isPast?: boolean;
}) {
  const current = goal.current_amount || 0;
  const pct = Math.min(100, (current / goal.target_amount) * 100);
  const completed = current >= goal.target_amount;
  const remaining = Math.max(0, goal.target_amount - current);
  const mos = monthsUntil(goal.target_date);

  return (
    <div className="relative bg-slate-900/40 border border-slate-800/50 rounded-2xl overflow-hidden">
      <ConfettiCanvas active={showingMilestone !== null} />

      <div className="p-5">
        {showingMilestone !== null && (
          <div className="mb-3">
            <MilestoneBanner milestone={showingMilestone} onDismiss={onDismissMilestone} />
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 rounded-xl shrink-0 ${completed ? 'bg-emerald-900/40' : 'bg-blue-900/30'}`}>
              {completed
                ? <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                : <Target className="w-5 h-5 text-blue-400" />
              }
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-white truncate">{goal.goal_name}</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <Calendar className="w-3 h-3 text-slate-500" />
                <span className="text-slate-400 text-xs">{formatDate(goal.target_date)}</span>
                {!completed && mos > 0 && (
                  <span className="text-slate-500 text-xs">· {mos} mo remaining</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isPast && (
              <>
                <button
                  onClick={onAddMoney}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-700/30 text-emerald-400 hover:text-emerald-300 rounded-lg transition-colors text-xs font-medium"
                >
                  <PiggyBank className="w-3.5 h-3.5" />
                  Add Money
                </button>
                {(goal.current_amount || 0) > 0 && (
                  <button
                    onClick={onWithdraw}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-900/30 hover:bg-rose-900/50 border border-rose-700/30 text-rose-400 hover:text-rose-300 rounded-lg transition-colors text-xs font-medium"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    Take Out
                  </button>
                )}
              </>
            )}
            <button
              onClick={onEdit}
              className="p-1.5 text-slate-500 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            {deleteConfirm ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-rose-400">Delete?</span>
                <button onClick={onDelete} className="px-2 py-0.5 bg-rose-700 hover:bg-rose-600 text-white rounded text-xs">Yes</button>
                <button onClick={onDeleteCancel} className="px-2 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-xs">No</button>
              </div>
            ) : (
              <button
                onClick={onDeleteConfirm}
                className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-900/20 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-slate-500 text-xs">Saved</p>
            <p className="text-white font-semibold">{formatCurrency(current)}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs">Target</p>
            <p className="text-white font-semibold">{formatCurrency(goal.target_amount)}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs">Remaining</p>
            <p className={`font-semibold ${completed ? 'text-emerald-400' : 'text-white'}`}>
              {completed ? 'Done!' : formatCurrency(remaining)}
            </p>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex justify-between text-xs text-slate-500 mb-1.5">
            <span>{pct.toFixed(0)}% complete</span>
            <MilestoneMarkers pct={pct} />
          </div>
          <div className="relative w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${progressColor(pct)}`}
              style={{ width: `${pct}%` }}
            />
            {[25, 50, 75].map(mark => (
              <div
                key={mark}
                className="absolute top-0 bottom-0 w-px bg-slate-600/60"
                style={{ left: `${mark}%` }}
              />
            ))}
          </div>
        </div>

        {!isPast && (
          <button
            onClick={onToggleFeasibility}
            className="mt-3 flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            {expanded ? 'Hide' : 'View'} feasibility analysis
            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          </button>
        )}
      </div>

      {expanded && !isPast && (
        <FeasibilityPanel feasibility={feasibility} loading={loadingFeasibility} goal={goal} />
      )}
    </div>
  );
}

function MilestoneMarkers({ pct }: { pct: number }) {
  const reached = [25, 50, 75, 100].filter(m => pct >= m);
  if (reached.length === 0) return null;
  return (
    <span className="text-emerald-500">
      {reached.map(m => `${m}%`).join(' · ')} reached
    </span>
  );
}

function FeasibilityPanel({ feasibility, loading, goal }: {
  feasibility?: Feasibility;
  loading: boolean;
  goal: Goal;
}) {
  if (loading) {
    return (
      <div className="border-t border-slate-800/60 px-5 py-6 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="ml-2 text-slate-400 text-sm">Analyzing your transactions...</span>
      </div>
    );
  }

  if (!feasibility) return null;

  if (!feasibility.hasTransactionData) {
    return (
      <div className="border-t border-slate-800/60 px-5 py-5 bg-slate-800/20">
        <div className="flex items-center gap-2 text-amber-400 text-sm">
          <AlertTriangle className="w-4 h-4" />
          <span>No transaction data found. Upload transactions to see feasibility analysis.</span>
        </div>
      </div>
    );
  }

  const {
    avgMonthlyIncome, avgMonthlyExpenses, avgMonthlySurplus,
    requiredMonthlySavings, feasible, surplusAfterSaving, projectedDate,
    monthsRemaining
  } = feasibility;

  const completed = (goal.current_amount || 0) >= goal.target_amount;

  return (
    <div className="border-t border-slate-800/60 bg-slate-800/20">
      <div className="px-5 py-4">
        <div className={`flex items-start gap-3 p-3.5 rounded-xl mb-4 ${
          completed
            ? 'bg-emerald-900/30 border border-emerald-700/30'
            : feasible
              ? 'bg-emerald-900/30 border border-emerald-700/30'
              : 'bg-rose-900/30 border border-rose-700/30'
        }`}>
          <div className="shrink-0 mt-0.5">
            {completed || feasible
              ? <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              : <AlertTriangle className="w-5 h-5 text-rose-400" />
            }
          </div>
          <div>
            {completed ? (
              <p className="text-emerald-300 font-semibold text-sm">Goal Achieved!</p>
            ) : feasible ? (
              <>
                <p className="text-emerald-300 font-semibold text-sm">On Track</p>
                <p className="text-emerald-200/70 text-xs mt-0.5">
                  Your average surplus covers the required savings. You'll have{' '}
                  <span className="text-emerald-300 font-medium">{formatCurrencyPrecise(surplusAfterSaving)}/mo</span>{' '}
                  to spare after saving.
                </p>
              </>
            ) : (
              <>
                <p className="text-rose-300 font-semibold text-sm">At Risk</p>
                <p className="text-rose-200/70 text-xs mt-0.5">
                  You need <span className="text-rose-300 font-medium">{formatCurrencyPrecise(requiredMonthlySavings)}/mo</span>{' '}
                  but your average surplus is only <span className="text-rose-300 font-medium">{formatCurrencyPrecise(avgMonthlySurplus)}/mo</span>.
                  {surplusAfterSaving < 0 && (
                    <> You're <span className="text-rose-300 font-medium">{formatCurrencyPrecise(Math.abs(surplusAfterSaving))}/mo</span> short.</>
                  )}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <FeasibilityMetric
            label="Avg Monthly Income"
            value={formatCurrencyPrecise(avgMonthlyIncome)}
            icon={<TrendingUp className="w-3.5 h-3.5 text-emerald-400" />}
            valueColor="text-emerald-400"
          />
          <FeasibilityMetric
            label="Avg Monthly Expenses"
            value={formatCurrencyPrecise(avgMonthlyExpenses)}
            icon={<TrendingDown className="w-3.5 h-3.5 text-rose-400" />}
            valueColor="text-rose-400"
          />
          <FeasibilityMetric
            label="Avg Monthly Surplus"
            value={formatCurrencyPrecise(avgMonthlySurplus)}
            icon={<DollarSign className="w-3.5 h-3.5 text-blue-400" />}
            valueColor={avgMonthlySurplus >= 0 ? 'text-blue-400' : 'text-rose-400'}
          />
          <FeasibilityMetric
            label="Required Monthly Savings"
            value={formatCurrencyPrecise(requiredMonthlySavings)}
            icon={<Target className="w-3.5 h-3.5 text-amber-400" />}
            valueColor="text-amber-400"
          />
          <FeasibilityMetric
            label="Months Remaining"
            value={String(monthsRemaining)}
            icon={<Clock className="w-3.5 h-3.5 text-slate-400" />}
            valueColor="text-slate-300"
          />
          {projectedDate && !completed && (
            <FeasibilityMetric
              label="Projected Completion"
              value={formatDate(projectedDate)}
              icon={<Calendar className="w-3.5 h-3.5 text-cyan-400" />}
              valueColor="text-cyan-400"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function FeasibilityMetric({ label, value, icon, valueColor }: {
  label: string; value: string; icon: React.ReactNode; valueColor: string;
}) {
  return (
    <div className="bg-slate-900/50 border border-slate-800/40 rounded-xl p-3">
      <div className="flex items-center gap-1.5 mb-1">
        {icon}
        <span className="text-slate-500 text-xs">{label}</span>
      </div>
      <p className={`font-semibold text-sm ${valueColor}`}>{value}</p>
    </div>
  );
}

function DepositModal({ goal, onConfirm, onClose }: {
  goal: Goal;
  onConfirm: (amount: number) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) { setErr('Enter a positive amount.'); return; }
    const maxDeposit = goal.target_amount - (goal.current_amount || 0);
    if (val > maxDeposit) { setErr(`Maximum you can add is ${formatCurrencyPrecise(maxDeposit)}.`); return; }
    setSubmitting(true);
    setErr(null);
    await onConfirm(val);
    setSubmitting(false);
  };

  const remaining = goal.target_amount - (goal.current_amount || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-slate-900 border border-slate-700/60 rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <PiggyBank className="w-5 h-5 text-emerald-400" />
            <h2 className="text-white font-semibold">Add Money to Goal</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-800/50 rounded-xl p-3.5">
            <p className="text-slate-400 text-xs mb-0.5">Goal</p>
            <p className="text-white font-medium">{goal.goal_name}</p>
            <p className="text-slate-500 text-xs mt-1">
              {formatCurrencyPrecise(goal.current_amount || 0)} saved · {formatCurrencyPrecise(remaining)} remaining
            </p>
          </div>

          {err && (
            <div className="flex items-center gap-2 px-3 py-2 bg-rose-900/30 border border-rose-700/40 rounded-lg text-rose-300 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {err}
            </div>
          )}

          <div>
            <label className="block text-slate-400 text-xs font-medium mb-1.5">Amount to Add ($)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={e => { setAmount(e.target.value); setErr(null); }}
              placeholder="0.00"
              autoFocus
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
            >
              {submitting ? 'Saving...' : 'Add Money'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WithdrawModal({ goal, onConfirm, onClose }: {
  goal: Goal;
  onConfirm: (amount: number) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const maxWithdraw = goal.current_amount || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) { setErr('Enter a positive amount.'); return; }
    if (val > maxWithdraw) { setErr(`You only have ${formatCurrencyPrecise(maxWithdraw)} saved.`); return; }
    setSubmitting(true);
    setErr(null);
    await onConfirm(val);
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-slate-900 border border-slate-700/60 rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Minus className="w-5 h-5 text-rose-400" />
            <h2 className="text-white font-semibold">Take Out Money</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-800/50 rounded-xl p-3.5">
            <p className="text-slate-400 text-xs mb-0.5">Goal</p>
            <p className="text-white font-medium">{goal.goal_name}</p>
            <p className="text-slate-500 text-xs mt-1">
              {formatCurrencyPrecise(maxWithdraw)} currently saved
            </p>
          </div>

          <div className="flex items-start gap-2 px-3 py-2.5 bg-amber-900/20 border border-amber-700/30 rounded-lg text-amber-300 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            This will reduce your saved amount and may set back your goal timeline.
          </div>

          {err && (
            <div className="flex items-center gap-2 px-3 py-2 bg-rose-900/30 border border-rose-700/40 rounded-lg text-rose-300 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {err}
            </div>
          )}

          <div>
            <label className="block text-slate-400 text-xs font-medium mb-1.5">Amount to Withdraw ($)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={e => { setAmount(e.target.value); setErr(null); }}
              placeholder="0.00"
              autoFocus
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
            >
              {submitting ? 'Saving...' : 'Withdraw'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function GoalsOverview({ activeGoals, overallFeasibility }: {
  activeGoals: Goal[];
  overallFeasibility: OverallFeasibility;
}) {
  const today = new Date();

  const goalBreakdown = activeGoals.map(g => {
    const [y, m] = g.target_date.split('-').map(Number);
    const mos = Math.max(1, (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()));
    const needed = Math.max(0, g.target_amount - (g.current_amount || 0));
    const monthly = needed / mos;
    return { name: g.goal_name, monthly, mos };
  });

  const totalMonthlyNeeded = goalBreakdown.reduce((s, g) => s + g.monthly, 0);
  const { avgMonthlySurplus, hasTransactionData } = overallFeasibility;

  if (!hasTransactionData) return null;

  const gap = avgMonthlySurplus - totalMonthlyNeeded;
  const coverageRatio = totalMonthlyNeeded > 0 ? avgMonthlySurplus / totalMonthlyNeeded : 1;

  let status: 'healthy' | 'caution' | 'risk';
  if (coverageRatio >= 1.2) status = 'healthy';
  else if (coverageRatio >= 0.8) status = 'caution';
  else status = 'risk';

  const statusConfig = {
    healthy: {
      bg: 'bg-emerald-900/20 border-emerald-700/30',
      icon: <ShieldCheck className="w-6 h-6 text-emerald-400" />,
      label: 'Financially Healthy',
      labelColor: 'text-emerald-400',
      desc: `Your surplus comfortably covers all savings goals. You have ${formatCurrencyPrecise(gap)} to spare each month.`,
      descColor: 'text-emerald-200/70',
      barColor: 'bg-emerald-500',
    },
    caution: {
      bg: 'bg-amber-900/20 border-amber-700/30',
      icon: <Zap className="w-6 h-6 text-amber-400" />,
      label: 'Proceed with Caution',
      labelColor: 'text-amber-400',
      desc: gap >= 0
        ? `You can cover your goals but only have ${formatCurrencyPrecise(gap)}/mo to spare. Consider reducing expenses.`
        : `You're ${formatCurrencyPrecise(Math.abs(gap))}/mo short of covering all goals. Review your spending.`,
      descColor: 'text-amber-200/70',
      barColor: 'bg-amber-500',
    },
    risk: {
      bg: 'bg-rose-900/20 border-rose-700/30',
      icon: <Flame className="w-6 h-6 text-rose-400" />,
      label: 'High Risk',
      labelColor: 'text-rose-400',
      desc: `You're ${formatCurrencyPrecise(Math.abs(gap))}/mo short. At this rate, you won't reach all your goals on time without major changes.`,
      descColor: 'text-rose-200/70',
      barColor: 'bg-rose-500',
    }
  }[status];

  const barWidth = Math.min(100, Math.max(4, coverageRatio * 100));

  return (
    <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/60 flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-slate-400" />
        <h3 className="text-white font-semibold text-sm">Goals Overview</h3>
        <span className="text-slate-500 text-xs ml-1">· combined savings feasibility</span>
      </div>

      <div className="p-5 space-y-5">
        {/* Status banner */}
        <div className={`flex items-start gap-3 p-4 rounded-xl border ${statusConfig.bg}`}>
          <div className="shrink-0 mt-0.5">{statusConfig.icon}</div>
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-sm ${statusConfig.labelColor}`}>{statusConfig.label}</p>
            <p className={`text-xs mt-0.5 ${statusConfig.descColor}`}>{statusConfig.desc}</p>
          </div>
        </div>

        {/* Key numbers */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-800/50 border border-slate-700/40 rounded-xl p-3">
            <p className="text-slate-500 text-xs mb-1">Total needed / mo</p>
            <p className="text-white font-bold text-base">{formatCurrencyPrecise(totalMonthlyNeeded)}</p>
            <p className="text-slate-500 text-xs mt-0.5">across {activeGoals.length} goal{activeGoals.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="bg-slate-800/50 border border-slate-700/40 rounded-xl p-3">
            <p className="text-slate-500 text-xs mb-1">Avg monthly surplus</p>
            <p className={`font-bold text-base ${avgMonthlySurplus >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
              {formatCurrencyPrecise(avgMonthlySurplus)}
            </p>
            <p className="text-slate-500 text-xs mt-0.5">income minus expenses</p>
          </div>
          <div className="bg-slate-800/50 border border-slate-700/40 rounded-xl p-3">
            <p className="text-slate-500 text-xs mb-1">Monthly gap</p>
            <p className={`font-bold text-base ${gap >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {gap >= 0 ? '+' : ''}{formatCurrencyPrecise(gap)}
            </p>
            <p className="text-slate-500 text-xs mt-0.5">{gap >= 0 ? 'surplus after goals' : 'shortfall'}</p>
          </div>
        </div>

        {/* Coverage bar */}
        <div>
          <div className="flex justify-between text-xs text-slate-500 mb-1.5">
            <span>Surplus coverage</span>
            <span>{(coverageRatio * 100).toFixed(0)}% of required savings covered</span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${statusConfig.barColor}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-slate-600 mt-1">
            <span>$0</span>
            <span className="text-slate-500">needed: {formatCurrencyPrecise(totalMonthlyNeeded)}/mo</span>
          </div>
        </div>

        {/* Per-goal breakdown */}
        <div>
          <p className="text-slate-500 text-xs font-medium uppercase tracking-wide mb-2">Per-goal breakdown</p>
          <div className="space-y-2">
            {goalBreakdown.map((g, i) => {
              const share = totalMonthlyNeeded > 0 ? (g.monthly / totalMonthlyNeeded) * 100 : 0;
              return (
                <div key={i} className="flex items-center gap-3">
                  <p className="text-slate-300 text-xs truncate w-36 shrink-0">{g.name}</p>
                  <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-500/70 transition-all"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                  <p className="text-slate-400 text-xs shrink-0 w-20 text-right">
                    {formatCurrencyPrecise(g.monthly)}/mo
                  </p>
                  <p className="text-slate-600 text-xs shrink-0 w-16 text-right">{g.mos} mo left</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function GoalModal({
  form, setForm, onSubmit, onClose, saving, error, isEdit
}: {
  form: GoalForm;
  setForm: (f: GoalForm) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  saving: boolean;
  error: string | null;
  isEdit: boolean;
}) {
  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 2).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-slate-900 border border-slate-700/60 rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-800">
          <h2 className="text-white font-semibold text-lg">{isEdit ? 'Edit Goal' : 'New Goal'}</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 px-3 py-2 bg-rose-900/30 border border-rose-700/40 rounded-lg text-rose-300 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-slate-400 text-xs font-medium mb-1.5">Goal Name</label>
            <input
              type="text"
              value={form.goal_name}
              onChange={e => setForm({ ...form, goal_name: e.target.value })}
              placeholder="e.g. Emergency Fund, Vacation, New Car"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 text-xs font-medium mb-1.5">Target Amount ($)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={form.target_amount}
                onChange={e => setForm({ ...form, target_amount: e.target.value })}
                placeholder="10000"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <div>
              <label className="block text-slate-400 text-xs font-medium mb-1.5">Already Saved ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.current_amount}
                onChange={e => setForm({ ...form, current_amount: e.target.value })}
                placeholder="0"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 text-xs font-medium mb-1.5">Target Month</label>
            <input
              type="month"
              min={minDate}
              value={form.target_date}
              onChange={e => setForm({ ...form, target_date: e.target.value })}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 transition-colors"
            />
            <p className="text-slate-500 text-xs mt-1">The month you want to reach this goal by</p>
          </div>

          {form.target_amount && form.target_date && !isNaN(parseFloat(form.target_amount)) && (
            <MonthlySavingsPreview
              targetAmount={parseFloat(form.target_amount)}
              currentAmount={parseFloat(form.current_amount) || 0}
              targetDate={form.target_date}
            />
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MonthlySavingsPreview({ targetAmount, currentAmount, targetDate }: {
  targetAmount: number; currentAmount: number; targetDate: string;
}) {
  const today = new Date();
  const [y, m] = targetDate.split('-').map(Number);
  const monthsRemaining = Math.max(
    1,
    (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth())
  );
  const amountNeeded = Math.max(0, targetAmount - currentAmount);
  const monthly = amountNeeded / monthsRemaining;

  return (
    <div className="bg-blue-900/20 border border-blue-800/30 rounded-xl p-3.5 flex items-center gap-3">
      <DollarSign className="w-4 h-4 text-blue-400 shrink-0" />
      <div>
        <p className="text-blue-300 text-xs font-medium">Required monthly savings</p>
        <p className="text-white font-bold text-lg leading-tight">
          {formatCurrencyPrecise(monthly)}
          <span className="text-slate-400 text-xs font-normal ml-1">/ month for {monthsRemaining} months</span>
        </p>
      </div>
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl p-12 text-center">
      <div className="flex justify-center mb-4">
        <div className="p-4 bg-slate-800/60 rounded-2xl">
          <Target className="w-8 h-8 text-slate-500" />
        </div>
      </div>
      <h3 className="text-white font-semibold text-lg mb-2">No goals yet</h3>
      <p className="text-slate-400 text-sm mb-6 max-w-xs mx-auto">
        Set a savings target and track your progress. We'll use your transaction history to tell you if it's achievable.
      </p>
      <button
        onClick={onAdd}
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium text-sm transition-colors"
      >
        <Plus className="w-4 h-4" />
        Create your first goal
      </button>
    </div>
  );
}
