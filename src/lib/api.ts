import { supabase } from './supabase';

class ApiClient {
  async register(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) throw error;

    if (data.user) {
      const { error: profileError } = await supabase
        .from('user_profiles')
        .insert({
          id: data.user.id,
          email: data.user.email!,
        });

      if (profileError && !profileError.message.includes('duplicate')) {
        throw profileError;
      }
    }

    return data;
  }

  async login(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;
    return data;
  }

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  async getCurrentUser() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    return user;
  }

  async getTransactions() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('transactions')
      .select(`
        *,
        categories (
          id,
          name,
          type
        )
      `)
      .eq('user_id', user.id)
      .order('transaction_date', { ascending: false });

    if (error) throw error;
    return data;
  }

  async createTransaction(transaction: {
    date: string;
    description: string;
    amount: number;
    category: string;
    type: 'income' | 'expense';
  }) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    let categoryId: string | null = null;
    if (transaction.category) {
      const { data: category } = await supabase
        .from('categories')
        .select('id')
        .eq('name', transaction.category)
        .maybeSingle();

      if (category) {
        categoryId = category.id;
      } else {
        const { data: newCategory, error: catError } = await supabase
          .from('categories')
          .insert({
            name: transaction.category,
            type: transaction.type,
          })
          .select()
          .single();

        if (catError) throw catError;
        categoryId = newCategory.id;
      }
    }

    const { data, error } = await supabase
      .from('transactions')
      .insert({
        user_id: user.id,
        transaction_date: transaction.date,
        description: transaction.description,
        amount: transaction.amount,
        category_id: categoryId,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async uploadTransactions(file: File) {
    throw new Error('CSV upload not yet implemented');
  }

  async deleteTransaction(id: string) {
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async getGoals() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('financial_goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }

  async createGoal(goal: {
    name: string;
    target_amount: number;
    current_amount: number;
    deadline: string;
  }) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('financial_goals')
      .insert({
        user_id: user.id,
        goal_name: goal.name,
        target_amount: goal.target_amount,
        target_date: goal.deadline,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateGoal(id: string, goal: Partial<{
    name: string;
    target_amount: number;
    current_amount: number;
    deadline: string;
    status: 'active' | 'completed' | 'cancelled';
  }>) {
    const updates: any = {};
    if (goal.name !== undefined) updates.goal_name = goal.name;
    if (goal.target_amount !== undefined) updates.target_amount = goal.target_amount;
    if (goal.deadline !== undefined) updates.target_date = goal.deadline;

    const { data, error } = await supabase
      .from('financial_goals')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deleteGoal(id: string) {
    const { error } = await supabase
      .from('financial_goals')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async getDashboardSummary() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data: transactions, error } = await supabase
      .from('transactions')
      .select('amount, category_id, categories(type)')
      .eq('user_id', user.id);

    if (error) throw error;

    const income = transactions
      .filter((t: any) => t.categories?.type === 'income')
      .reduce((sum: number, t: any) => sum + parseFloat(t.amount), 0);

    const expenses = transactions
      .filter((t: any) => t.categories?.type === 'expense')
      .reduce((sum: number, t: any) => sum + parseFloat(t.amount), 0);

    return {
      total_income: income,
      total_expenses: expenses,
      balance: income - expenses,
      transaction_count: transactions.length,
    };
  }

  async getSpendingByCategory() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('transactions')
      .select(`
        amount,
        categories (
          name,
          type
        )
      `)
      .eq('user_id', user.id);

    if (error) throw error;

    const categoryMap = new Map<string, number>();
    data.forEach((t: any) => {
      if (t.categories?.type === 'expense') {
        const name = t.categories.name || 'Uncategorized';
        categoryMap.set(name, (categoryMap.get(name) || 0) + parseFloat(t.amount));
      }
    });

    return Array.from(categoryMap.entries()).map(([category, amount]) => ({
      category,
      amount,
    }));
  }

  async getMonthlyTrend() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('transactions')
      .select(`
        transaction_date,
        amount,
        categories (
          type
        )
      `)
      .eq('user_id', user.id)
      .order('transaction_date');

    if (error) throw error;

    const monthMap = new Map<string, { income: number; expenses: number }>();
    data.forEach((t: any) => {
      const month = t.transaction_date.substring(0, 7);
      if (!monthMap.has(month)) {
        monthMap.set(month, { income: 0, expenses: 0 });
      }
      const monthData = monthMap.get(month)!;
      if (t.categories?.type === 'income') {
        monthData.income += parseFloat(t.amount);
      } else if (t.categories?.type === 'expense') {
        monthData.expenses += parseFloat(t.amount);
      }
    });

    return Array.from(monthMap.entries()).map(([month, data]) => ({
      month,
      income: data.income,
      expenses: data.expenses,
    }));
  }
}

export const api = new ApiClient();
