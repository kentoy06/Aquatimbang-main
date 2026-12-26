import React from "react";

/*
 * NOTE: the computation behind a suggested price that came from the Profit
 * Helper (transparency). Shown to the vendor before sending and in My
 * Suggested Prices, and to the LGU and Administrator beside the suggestion.
 * `details` is computed by the server (backend/api/cost_suggestion.py):
 *   cost per kg = total cost ÷ kilos to sell
 *   price       = cost per kg × (1 + markup %)
 */
const COST_LABELS = {
  ice: "Ice", transport: "Transport from the fish port", stall: "Stall rent / market fee",
  labor: "Helper / labor", packaging: "Plastic bags / packaging", utilities: "Electricity / water", other: "Other",
};
const peso = (n) => `₱${Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// Used on staff pages, which have no translator of their own.
const plain = (text, vars = {}) => text.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));

/** Why the system picked this reason, in words. */
export function reasonWhy(reason, t = plain) {
  if (reason?.why === "storm") return t("a storm was recorded today or yesterday");
  if (reason?.why === "season") return t("the closed fishing season covers this fish");
  if (reason?.why === "fuel") return t("the fuel price rose {pct}% in the last 14 days", { pct: reason.percent });
  return t("the price comes from your own costs");
}

export function CostTable({ details: d, t = plain }) {
  return (
    <ul className="cost-table">
      <li><span>{t("Fish ({kg} kg × {price})", { kg: d.kilos, price: peso(d.buy_price) })}</span><b>{peso(d.fish_cost)}</b></li>
      {Object.entries(d.costs || {}).map(([key, amount]) => (
        <li key={key}><span>{t(COST_LABELS[key] || key)}{key === "other" && d.other_note ? `: ${d.other_note}` : ""}</span><b>{peso(amount)}</b></li>
      ))}
      <li className="total"><span>{t("Total cost")}</span><b>{peso(d.total_cost)}</b></li>
      <li><span>{t("Kilos you can sell")} ({d.kilos} kg − {d.unsold_percent}%)</span><b>{d.sellable_kg} kg</b></li>
      <li><span>{t("Cost per kg")} ({peso(d.total_cost)} ÷ {d.sellable_kg} kg)</span><b>{peso(d.cost_per_kg)}</b></li>
      <li><span>{t("Markup")} ({d.markup_percent}%)</span><b>+ {peso(d.price - d.cost_per_kg)}</b></li>
      <li className="total"><span>{t("Suggested price per kg")}</span><b>{peso(d.price)}</b></li>
    </ul>
  );
}

/** Folded table for lists. `price` = the suggestion's price now. */
export default function CostDetails({ details, price, t = plain }) {
  if (!details) return null;
  return (
    <details className="cost-details">
      <summary>{t("See the costs")}</summary>
      <CostTable details={details} t={t} />
      {price !== undefined && Math.abs(Number(price) - details.price) > 0.005 && (
        <small>{t("The vendor changed the price to {price} after this computation.", { price: peso(price) })}</small>
      )}
    </details>
  );
}
