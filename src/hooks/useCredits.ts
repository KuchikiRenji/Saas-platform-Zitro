import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';

interface UserCredits {
  id: string;
  user_id: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  last_reset_at: string;
  next_reset_at: string;
}

interface CreditTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: 'credit' | 'debit' | 'reset' | 'bonus' | 'refund';
  feature: string | null;
  description: string | null;
  balance_after: number;
  created_at: string;
}

interface CreditsState {
  credits: UserCredits | null;
  transactions: CreditTransaction[];
  loading: boolean;
  error: Error | null;
}

export function useCredits() {
  const { user } = useAuth();
  const [state, setState] = useState<CreditsState>({
    credits: null,
    transactions: [],
    loading: false,
    error: null,
  });

  const checkCanAfford = useCallback((_amount: number): boolean => {
    return false;
  }, []);

  const getTimeUntilReset = useCallback((): number | null => {
    return null;
  }, []);

  const formatCredits = useCallback((amount: number): string => {
    return new Intl.NumberFormat().format(amount);
  }, []);

  return {
    ...state,
    balance: 0,
    checkCanAfford,
    getTimeUntilReset,
    formatCredits,
    refresh: () => Promise.resolve(),
    refreshTransactions: () => Promise.resolve(),
  };
}
