import React from 'react';
import {CURRENCY_OPTIONS} from '../data/inventory';
import {CurrencyCode} from '../types/catalog';

interface CurrencySelectorProps {
  currency: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
}

export const CurrencySelector: React.FC<CurrencySelectorProps> = ({
  currency,
  onChangeCurrency,
}) => {
  return (
    <div className="inline-flex items-center rounded-md border border-[#E4E4E0] bg-white px-2.5 h-10">
      <label htmlFor="global-currency-select" className="mr-2 font-mono text-[11px] uppercase text-[#5A606A]">
        Currency
      </label>
      <select
        id="global-currency-select"
        aria-label="Select display currency"
        value={currency}
        onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
        className="bg-transparent font-mono text-xs font-semibold text-[#141619] focus:outline-none cursor-pointer"
      >
        {CURRENCY_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};
