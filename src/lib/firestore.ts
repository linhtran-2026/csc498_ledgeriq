import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  orderBy,
  Timestamp,
  getDoc,
  setDoc
} from 'firebase/firestore';
import { auth, db } from './firebase';

class FirestoreClient {
  private getCurrentUserId(): string {
    const user = auth.currentUser;
    if (!user) throw new Error('Not authenticated');
    return user.uid;
  }

  async getTransactions() {
    const userId = this.getCurrentUserId();
    const [snapshot, catSnapshot] = await Promise.all([
      getDocs(query(collection(db, 'transactions'), where('user_id', '==', userId))),
      getDocs(collection(db, 'categories'))
    ]);

    const catMap = new Map<string, { name: string; type: string }>();
    for (const d of catSnapshot.docs) catMap.set(d.id, { name: d.data().name, type: d.data().type });

    const transactions = snapshot.docs.map(docSnap => {
      const data = docSnap.data();
      const cat = data.category_id ? catMap.get(data.category_id) : null;
      return {
        id: docSnap.id,
        ...data,
        categories: cat ? { id: data.category_id, name: cat.name, type: cat.type } : null
      };
    });

    transactions.sort((a, b) => {
      const dateA = new Date(a.transaction_date).getTime();
      const dateB = new Date(b.transaction_date).getTime();
      return dateB - dateA;
    });

    return transactions;
  }

  async createTransaction(transaction: {
    date: string;
    description: string;
    amount: number;
    category: string;
    type: 'income' | 'expense';
  }) {
    const userId = this.getCurrentUserId();

    let categoryId: string | null = null;
    if (transaction.category) {
      const categoriesRef = collection(db, 'categories');
      const q = query(
        categoriesRef,
        where('name', '==', transaction.category),
        where('type', '==', transaction.type)
      );
      const snapshot = await getDocs(q);

      if (!snapshot.empty) {
        categoryId = snapshot.docs[0].id;
      } else {
        const newCategoryRef = await addDoc(categoriesRef, {
          name: transaction.category,
          type: transaction.type,
          createdAt: Timestamp.now()
        });
        categoryId = newCategoryRef.id;
      }
    }

    const docRef = await addDoc(collection(db, 'transactions'), {
      user_id: userId,
      transaction_date: transaction.date,
      description: transaction.description,
      amount: transaction.amount,
      type: transaction.type,
      category_id: categoryId,
      created_at: Timestamp.now(),
      updated_at: Timestamp.now()
    });

    return { id: docRef.id };
  }

  async bulkCreateTransactions(transactions: Array<{
    date: string;
    description: string;
    amount: number;
    category: string;
    type: 'income' | 'expense';
  }>, batchId?: string, filename?: string) {
    const userId = this.getCurrentUserId();
    const categoryCache = new Map<string, string>();
    const uploadBatchId = batchId || `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const results = {
      success: 0,
      failed: 0,
      batchId: uploadBatchId,
      errors: [] as Array<{ index: number; error: string }>
    };

    for (let i = 0; i < transactions.length; i++) {
      const transaction = transactions[i];
      try {
        let categoryId: string | null = null;

        if (transaction.category) {
          const cacheKey = `${transaction.category}::${transaction.type}`;
          if (categoryCache.has(cacheKey)) {
            categoryId = categoryCache.get(cacheKey)!;
          } else {
            const categoriesRef = collection(db, 'categories');
            const q = query(
              categoriesRef,
              where('name', '==', transaction.category),
              where('type', '==', transaction.type)
            );
            const snapshot = await getDocs(q);

            if (!snapshot.empty) {
              categoryId = snapshot.docs[0].id;
            } else {
              const newCategoryRef = await addDoc(categoriesRef, {
                name: transaction.category,
                type: transaction.type,
                createdAt: Timestamp.now()
              });
              categoryId = newCategoryRef.id;
            }

            categoryCache.set(cacheKey, categoryId);
          }
        }

        await addDoc(collection(db, 'transactions'), {
          user_id: userId,
          transaction_date: transaction.date,
          description: transaction.description,
          amount: transaction.amount,
          type: transaction.type,
          category_id: categoryId,
          batch_id: uploadBatchId,
          filename: filename || null,
          created_at: Timestamp.now(),
          updated_at: Timestamp.now()
        });

        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          index: i + 1,
          error: (error as Error).message
        });
      }
    }

    return results;
  }

  async deleteTransaction(id: string) {
    await deleteDoc(doc(db, 'transactions', id));
  }

  async deleteAllTransactions() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const deletePromises = snapshot.docs.map(docSnap => deleteDoc(docSnap.ref));
    await Promise.all(deletePromises);

    return { deleted: snapshot.docs.length };
  }

  async deleteTransactionsByDateRange(startDate: string, endDate: string) {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const toDelete = snapshot.docs.filter(docSnap => {
      const txnDate = docSnap.data().transaction_date;
      return txnDate >= startDate && txnDate <= endDate;
    });

    const deletePromises = toDelete.map(docSnap => deleteDoc(docSnap.ref));
    await Promise.all(deletePromises);

    return { deleted: toDelete.length };
  }

  async deleteTransactionsByBatchId(batchId: string) {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId),
      where('batch_id', '==', batchId)
    );

    const snapshot = await getDocs(q);
    const deletePromises = snapshot.docs.map(docSnap => deleteDoc(docSnap.ref));
    await Promise.all(deletePromises);

    return { deleted: snapshot.docs.length };
  }

  async getUploadBatches() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const batchMap = new Map<string, { count: number; firstDate: string; lastDate: string; filename: string | null }>();

    snapshot.docs.forEach(docSnap => {
      const data = docSnap.data();
      const batchId = data.batch_id;
      if (!batchId) return;

      if (!batchMap.has(batchId)) {
        batchMap.set(batchId, {
          count: 0,
          firstDate: data.transaction_date,
          lastDate: data.transaction_date,
          filename: data.filename || null
        });
      }

      const batch = batchMap.get(batchId)!;
      batch.count++;
      if (data.transaction_date < batch.firstDate) {
        batch.firstDate = data.transaction_date;
      }
      if (data.transaction_date > batch.lastDate) {
        batch.lastDate = data.transaction_date;
      }
    });

    return Array.from(batchMap.entries())
      .map(([batchId, data]) => ({
        batchId,
        count: data.count,
        dateRange: data.firstDate === data.lastDate
          ? data.firstDate
          : `${data.firstDate} to ${data.lastDate}`,
        timestamp: parseInt(batchId.split('_')[1]) || Date.now(),
        filename: data.filename
      }))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  async getGoals() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'financial_goals'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const goals = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    goals.sort((a: any, b: any) => {
      const dateA = a.target_date || '';
      const dateB = b.target_date || '';
      return dateA.localeCompare(dateB);
    });

    return goals;
  }

  async createGoal(goal: {
    name: string;
    target_amount: number;
    current_amount: number;
    deadline: string;
  }) {
    const userId = this.getCurrentUserId();

    const docRef = await addDoc(collection(db, 'financial_goals'), {
      user_id: userId,
      goal_name: goal.name,
      target_amount: goal.target_amount,
      current_amount: goal.current_amount || 0,
      target_date: goal.deadline,
      created_at: Timestamp.now(),
      updated_at: Timestamp.now()
    });

    return { id: docRef.id };
  }

  async updateGoal(id: string, goal: Partial<{
    name: string;
    target_amount: number;
    current_amount: number;
    deadline: string;
    status: 'active' | 'completed' | 'cancelled';
  }>) {
    const updates: any = { updated_at: Timestamp.now() };
    if (goal.name !== undefined) updates.goal_name = goal.name;
    if (goal.target_amount !== undefined) updates.target_amount = goal.target_amount;
    if (goal.current_amount !== undefined) updates.current_amount = goal.current_amount;
    if (goal.deadline !== undefined) updates.target_date = goal.deadline;

    await updateDoc(doc(db, 'financial_goals', id), updates);
    return { id };
  }

  async deleteGoal(id: string) {
    await deleteDoc(doc(db, 'financial_goals', id));
  }

  async addSavingsDeposit(goalId: string, amount: number) {
    const goalRef = doc(db, 'financial_goals', goalId);
    const goalSnap = await getDoc(goalRef);
    if (!goalSnap.exists()) throw new Error('Goal not found');
    const data = goalSnap.data();
    const newAmount = (data.current_amount || 0) + amount;
    await updateDoc(goalRef, {
      current_amount: newAmount,
      updated_at: Timestamp.now()
    });
    return { new_amount: newAmount };
  }

  async withdrawSavings(goalId: string, amount: number) {
    const goalRef = doc(db, 'financial_goals', goalId);
    const goalSnap = await getDoc(goalRef);
    if (!goalSnap.exists()) throw new Error('Goal not found');
    const data = goalSnap.data();
    const newAmount = Math.max(0, (data.current_amount || 0) - amount);
    await updateDoc(goalRef, {
      current_amount: newAmount,
      updated_at: Timestamp.now()
    });
    return { new_amount: newAmount };
  }

  async getOverallFeasibility() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const monthMap = new Map<string, { income: number; expenses: number }>();

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const month = data.transaction_date.substring(0, 7);
      if (!monthMap.has(month)) monthMap.set(month, { income: 0, expenses: 0 });
      const m = monthMap.get(month)!;
      if (data.type === 'income') m.income += Number(data.amount);
      else if (data.type === 'expense') m.expenses += Number(data.amount);
    }

    const months = Array.from(monthMap.values());
    const numMonths = months.length || 1;
    const avgMonthlyIncome = months.reduce((s, m) => s + m.income, 0) / numMonths;
    const avgMonthlyExpenses = months.reduce((s, m) => s + m.expenses, 0) / numMonths;
    const avgMonthlySurplus = avgMonthlyIncome - avgMonthlyExpenses;

    return {
      avgMonthlyIncome,
      avgMonthlyExpenses,
      avgMonthlySurplus,
      hasTransactionData: months.length > 0
    };
  }

  async getGoalFeasibility(targetAmount: number, currentSaved: number, targetDate: string) {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const monthMap = new Map<string, { income: number; expenses: number }>();

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const month = data.transaction_date.substring(0, 7);
      if (!monthMap.has(month)) monthMap.set(month, { income: 0, expenses: 0 });
      const m = monthMap.get(month)!;
      if (data.type === 'income') m.income += Number(data.amount);
      else if (data.type === 'expense') m.expenses += Number(data.amount);
    }

    const months = Array.from(monthMap.values());
    const numMonths = months.length || 1;

    const avgMonthlyIncome = months.reduce((s, m) => s + m.income, 0) / numMonths;
    const avgMonthlyExpenses = months.reduce((s, m) => s + m.expenses, 0) / numMonths;
    const avgMonthlySurplus = avgMonthlyIncome - avgMonthlyExpenses;

    const today = new Date();
    const [dy, dm] = targetDate.split('-').map(Number);
    const monthsRemaining = Math.max(
      1,
      (dy - today.getFullYear()) * 12 + (dm - 1 - today.getMonth())
    );

    const amountNeeded = Math.max(0, targetAmount - currentSaved);
    const requiredMonthlySavings = amountNeeded / monthsRemaining;
    const feasible = avgMonthlySurplus >= requiredMonthlySavings;
    const surplusAfterSaving = avgMonthlySurplus - requiredMonthlySavings;

    const projectedDate = avgMonthlySurplus > 0
      ? new Date(today.getFullYear(), today.getMonth() + Math.ceil(amountNeeded / avgMonthlySurplus))
      : null;

    return {
      avgMonthlyIncome,
      avgMonthlyExpenses,
      avgMonthlySurplus,
      requiredMonthlySavings,
      monthsRemaining,
      amountNeeded,
      feasible,
      surplusAfterSaving,
      projectedDate: projectedDate
        ? `${projectedDate.getFullYear()}-${String(projectedDate.getMonth() + 1).padStart(2, '0')}`
        : null,
      hasTransactionData: months.length > 0
    };
  }

  async getDashboardSummary() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const transactions = snapshot.docs.map(docSnap => {
      const data = docSnap.data();
      return {
        amount: data.amount,
        type: data.type
      };
    });

    const income = transactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const expenses = transactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    return {
      total_income: income,
      total_expenses: expenses,
      balance: income - expenses,
      transaction_count: transactions.length
    };
  }

  async getSpendingByCategory() {
    const userId = this.getCurrentUserId();
    const [snapshot, catSnapshot] = await Promise.all([
      getDocs(query(collection(db, 'transactions'), where('user_id', '==', userId))),
      getDocs(collection(db, 'categories'))
    ]);

    const catNames = new Map<string, string>();
    for (const d of catSnapshot.docs) catNames.set(d.id, d.data().name || 'Uncategorized');

    const categoryMap = new Map<string, number>();
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      if (data.type === 'expense' && data.category_id) {
        const name = catNames.get(data.category_id);
        if (name) categoryMap.set(name, (categoryMap.get(name) || 0) + Number(data.amount));
      }
    }

    return Array.from(categoryMap.entries()).map(([category, amount]) => ({
      category,
      amount
    }));
  }

  async getCategories() {
    const snapshot = await getDocs(collection(db, 'categories'));
    return snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      name: docSnap.data().name as string,
      type: docSnap.data().type as string
    }));
  }

  async getTransactionSamplesForCategory(categoryId: string, limit = 2) {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId),
      where('category_id', '==', categoryId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map(d => ({
        description: d.data().description as string,
        amount: d.data().amount as number,
        type: d.data().type as string,
        date: d.data().transaction_date as string,
      }))
      .slice(0, limit);
  }

  async createCategory(name: string, type: string) {
    const categoriesRef = collection(db, 'categories');
    const q = query(categoriesRef, where('name', '==', name));
    const existing = await getDocs(q);
    if (!existing.empty) {
      return { id: existing.docs[0].id };
    }
    const docRef = await addDoc(categoriesRef, {
      name,
      type,
      createdAt: Timestamp.now()
    });
    return { id: docRef.id };
  }

  async updateTransactionCategory(transactionId: string, categoryId: string | null) {
    await updateDoc(doc(db, 'transactions', transactionId), {
      category_id: categoryId,
      updated_at: Timestamp.now()
    });
  }

  async restoreCategoryMappings(
    mappings: Array<{ transactionId: string; categoryId: string | null }>,
    categoriesToRestore: Array<{ id: string; name: string; type: string }>
  ) {
    for (const cat of categoriesToRestore) {
      const catRef = doc(db, 'categories', cat.id);
      const existing = await getDoc(catRef);
      if (!existing.exists()) {
        await setDoc(catRef, { name: cat.name, type: cat.type, createdAt: Timestamp.now() });
      } else {
        await updateDoc(catRef, { name: cat.name, type: cat.type });
      }
    }

    const updates = mappings.map(({ transactionId, categoryId }) =>
      updateDoc(doc(db, 'transactions', transactionId), {
        category_id: categoryId,
        updated_at: Timestamp.now()
      })
    );
    await Promise.all(updates);
  }

  async mergeCategories(sourceIds: string[], targetName: string, targetType: string) {
    const userId = this.getCurrentUserId();

    const categoriesRef = collection(db, 'categories');
    const q = query(categoriesRef, where('name', '==', targetName));
    const existing = await getDocs(q);

    let targetId: string;
    if (!existing.empty) {
      targetId = existing.docs[0].id;
    } else {
      const docRef = await addDoc(categoriesRef, {
        name: targetName,
        type: targetType,
        createdAt: Timestamp.now()
      });
      targetId = docRef.id;
    }

    const txnQuery = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );
    const txnSnapshot = await getDocs(txnQuery);

    const previousMappings: Array<{ transactionId: string; categoryId: string | null }> = [];
    const affectedSourceCategoryIds = new Set<string>();
    const updates: Promise<void>[] = [];

    for (const docSnap of txnSnapshot.docs) {
      const data = docSnap.data();
      if (sourceIds.includes(data.category_id)) {
        previousMappings.push({ transactionId: docSnap.id, categoryId: data.category_id });
        affectedSourceCategoryIds.add(data.category_id);
        updates.push(updateDoc(docSnap.ref, {
          category_id: targetId,
          updated_at: Timestamp.now()
        }));
      }
    }
    await Promise.all(updates);

    const deletedCategories: Array<{ id: string; name: string; type: string }> = [];
    for (const sourceId of sourceIds) {
      if (sourceId !== targetId) {
        const catSnap = await getDoc(doc(db, 'categories', sourceId));
        if (catSnap.exists()) {
          deletedCategories.push({ id: sourceId, name: catSnap.data().name, type: catSnap.data().type });
        }
        await deleteDoc(doc(db, 'categories', sourceId));
      }
    }

    return { targetId, previousMappings, deletedCategories };
  }

  async renameCategoryForUser(categoryId: string, newName: string) {
    const userId = this.getCurrentUserId();

    const catSnap = await getDoc(doc(db, 'categories', categoryId));
    const previousName = catSnap.exists() ? catSnap.data().name : '';
    const previousType = catSnap.exists() ? catSnap.data().type : 'expense';

    const categoriesRef = collection(db, 'categories');
    const q = query(categoriesRef, where('name', '==', newName));
    const existing = await getDocs(q);

    let targetId: string;
    const previousMappings: Array<{ transactionId: string; categoryId: string | null }> = [];

    if (!existing.empty && existing.docs[0].id !== categoryId) {
      targetId = existing.docs[0].id;
      const txnQuery = query(
        collection(db, 'transactions'),
        where('user_id', '==', userId),
        where('category_id', '==', categoryId)
      );
      const txnSnap = await getDocs(txnQuery);
      txnSnap.docs.forEach(d => previousMappings.push({ transactionId: d.id, categoryId }));
      const updates = txnSnap.docs.map(d => updateDoc(d.ref, {
        category_id: targetId,
        updated_at: Timestamp.now()
      }));
      await Promise.all(updates);
    } else {
      await updateDoc(doc(db, 'categories', categoryId), { name: newName });
      targetId = categoryId;
    }

    return {
      targetId,
      previousMappings,
      previousCategory: { id: categoryId, name: previousName, type: previousType }
    };
  }

  async getSpendingByCategoryForMonth(month: string | null) {
    const userId = this.getCurrentUserId();
    const [txnSnapshot, catSnapshot] = await Promise.all([
      getDocs(query(collection(db, 'transactions'), where('user_id', '==', userId))),
      getDocs(collection(db, 'categories'))
    ]);

    const catNames = new Map<string, string>();
    for (const d of catSnapshot.docs) catNames.set(d.id, d.data().name || 'Uncategorized');

    const categoryMap = new Map<string, { name: string; amount: number }>();

    for (const docSnap of txnSnapshot.docs) {
      const data = docSnap.data();
      if (data.type !== 'expense' || !data.category_id) continue;
      if (month && !data.transaction_date.startsWith(month)) continue;
      const name = catNames.get(data.category_id);
      if (!name) continue;
      if (!categoryMap.has(data.category_id)) {
        categoryMap.set(data.category_id, { name, amount: 0 });
      }
      categoryMap.get(data.category_id)!.amount += Number(data.amount);
    }

    return Array.from(categoryMap.entries()).map(([categoryId, entry]) => ({
      categoryId,
      category: entry.name,
      amount: entry.amount
    }));
  }

  async getTopTransactionsForCategory(categoryId: string, month: string | null, limit = 5) {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId),
      where('category_id', '==', categoryId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map(d => ({
        description: d.data().description as string,
        amount: d.data().amount as number,
        type: d.data().type as string,
        date: d.data().transaction_date as string,
      }))
      .filter(t => !month || t.date.startsWith(month))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, limit);
  }

  async getMonthlyTrend() {
    const userId = this.getCurrentUserId();
    const q = query(
      collection(db, 'transactions'),
      where('user_id', '==', userId)
    );

    const snapshot = await getDocs(q);
    const monthMap = new Map<string, { income: number; expenses: number }>();

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const month = data.transaction_date.substring(0, 7);

      if (!monthMap.has(month)) {
        monthMap.set(month, { income: 0, expenses: 0 });
      }

      const monthData = monthMap.get(month)!;

      if (data.type === 'income') {
        monthData.income += Number(data.amount);
      } else if (data.type === 'expense') {
        monthData.expenses += Number(data.amount);
      }
    }

    const sortedEntries = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));

    return sortedEntries.map(([month, data]) => ({
      month,
      income: data.income,
      expenses: data.expenses
    }));
  }
}

export const firestoreApi = new FirestoreClient();
