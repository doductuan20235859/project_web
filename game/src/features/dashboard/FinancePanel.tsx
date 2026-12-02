import { useId } from 'react';
import type { EconomyState } from '../../domain/model/game-state';
import { Money } from '../../shared/ui/Money';

interface FinancePanelProps {
  economy: Readonly<Pick<EconomyState, 'cash' | 'unpaidWages' | 'unpaidEssentialCosts'>>;
}

export function FinancePanel({ economy }: FinancePanelProps) {
  const id = useId();
  return (
    <section className="paper-card" aria-labelledby={id}>
      <div className="section-heading">
        <h2 id={id}>Hành trang tài chính</h2>
        <span className="small-label">Đơn vị: JPY</span>
      </div>
      <div className="finance-grid">
        <div className="finance-item finance-item--primary">
          <span>Tiền đang có</span>
          <strong><Money amount={economy.cash} /></strong>
        </div>
        <div className="finance-item">
          <span>Lương chờ nhận</span>
          <strong><Money amount={economy.unpaidWages} /></strong>
        </div>
        <div className="finance-item">
          <span>Khoản chưa thanh toán</span>
          <strong><Money amount={economy.unpaidEssentialCosts} /></strong>
        </div>
      </div>
    </section>
  );
}
