import type { DayRules } from '../../domain/model/day-rules';
import type { GameState, LedgerEntry } from '../../domain/model/game-state';

export function record(state: GameState, kind: LedgerEntry['kind'], amount: number, reason: string, source: string) {
  const { day } = state.clock;
  if (amount) state.economy.ledger.push({ id: day + ':' + source, day, kind, amount, reason });
}

// Expense records the obligation. Only payment moves cash, including for immediate purchases.
export function charge(state: GameState, amount: number, reason: string, source: string) {
  const { economy } = state;
  record(state, 'expense', amount, reason, source);
  const paid = Math.min(economy.cash, amount);
  economy.cash -= paid;
  record(state, 'payment', paid, reason, source + '-paid');
  return amount - paid;
}

export function settleEconomy(state: GameState, rules: DayRules) {
  const { economy, counters, clock } = state;
  const period = 'payroll:' + clock.day;
  let paycheck = 0;
  if (rules.payrollDays.includes(clock.day) && !economy.paidPayrollPeriods.includes(period)) {
    paycheck = economy.unpaidWages;
    economy.cash += paycheck;
    economy.unpaidWages = 0;
    economy.paidPayrollPeriods.push(period);
    record(state, 'payroll', paycheck, 'Nhận lương', 'payroll');
  }

  // Pay current essentials first, then reduce the outstanding balance with remaining cash.
  const shortfall = charge(state, rules.endOfDay.essentialCost, 'Sinh hoạt', 'essential');
  counters.daysWithoutLivingMoney = shortfall > 0 ? counters.daysWithoutLivingMoney + 1 : 0;
  const repayment = Math.min(economy.cash, economy.unpaidEssentialCosts);
  economy.cash -= repayment;
  economy.unpaidEssentialCosts += shortfall - repayment;
  record(state, 'payment', repayment, 'Trả phí sinh hoạt còn thiếu', 'arrears');
  return paycheck;
}
