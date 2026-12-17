import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "../api/config.js";
import { CONDITIONS } from "./fishConditions.js";

const peso = (n) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? "—"
    : `${n < 0 ? "-" : ""}₱${Math.abs(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Forecast change (in %) that counts as "prices are moving".
const TREND_THRESHOLD = 3;

const num = (value) => {
  if (String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
};

// The vendor's costs besides the fish itself, each entered for this batch.
const COST_ITEMS = [
  { key: "ice", label: "Ice" },
  { key: "transport", label: "Transport from the fish port" },
  { key: "stall", label: "Stall rent / market fee" },
  { key: "labor", label: "Helper / labor" },
  { key: "packaging", label: "Plastic bags / packaging" },
  { key: "utilities", label: "Electricity / water" },
  { key: "other", label: "Other" },
];
const NO_COSTS = Object.fromEntries(COST_ITEMS.map((c) => [c.key, ""]));

// Used until the Administrator's settings load (System Configuration).
const DEFAULT_MARKUP = { fair: 20, high: 30, basis: "" };

/*
 * NOTES FOR THE TEAM (why the Profit Helper exists):
 * - Fair pricing: the "fair" price is built from the vendor's REAL costs
 *   (fish + ice + transport + stall + ...) plus a fair markup set by the
 *   Administrator (default 20%), capped at the LGU price for selling.
 * - Transparency: every number is shown (cost per kg, markup %, where the
 *   money goes), and "Use ... as my suggested price" sends the price to the
 *   LGU WITH the cost breakdown, so the LGU sees why the vendor asks for it.
 * - Market information: the 7-day SARIMAX forecast (backend/api/forecasting.py)
 *   tells the vendor whether prices are expected to rise or fall.
 * Markup vs margin: a 20% markup on cost is a 16.7% margin on sales.
 */

/**
 * Work out profit for a batch of fish bought at the fish port (bagsakan).
 * Pure function so it can be tested and reused.
 *
 *   cost per kg (break-even) = total cost / kilos that can be sold
 *   markup %                 = (selling price - cost per kg) / cost per kg x 100
 *   margin %                 = profit / sales x 100
 *   suggested price          = cost per kg x (1 + fair markup %), no higher than the LGU price
 */
export function computeProfit({ boughtKg, buyPerKg, otherCosts = 0, unsoldPct = 0, sellPerKg, lguPrice, fairMarkup = DEFAULT_MARKUP.fair }) {
  const fishCost = boughtKg * buyPerKg;
  const totalCost = fishCost + otherCosts;
  const sellableKg = boughtKg * (1 - unsoldPct / 100);
  const breakEven = sellableKg > 0 ? totalCost / sellableKg : null;
  const revenue = sellableKg * sellPerKg;
  const profit = revenue - totalCost;
  // Highest buying price per kg that still breaks even at the LGU price.
  const maxBuyPerKg = lguPrice && boughtKg > 0 ? (lguPrice * sellableKg - otherCosts) / boughtKg : null;
  const fairPrice = breakEven !== null ? breakEven * (1 + fairMarkup / 100) : null;
  // Cost + the fair markup, capped at the LGU price (but never below cost).
  let suggestedPrice = fairPrice;
  if (fairPrice !== null && lguPrice && fairPrice > lguPrice) suggestedPrice = Math.max(lguPrice, breakEven);
  return {
    fishCost,
    totalCost,
    sellableKg,
    breakEven,
    revenue,
    profit,
    profitPerKg: sellableKg > 0 ? profit / sellableKg : null,
    margin: revenue > 0 ? (profit / revenue) * 100 : null,
    markup: breakEven > 0 ? ((sellPerKg - breakEven) / breakEven) * 100 : null,
    fairPrice,
    suggestedPrice,
    suggestedMarkup: breakEven > 0 && suggestedPrice !== null ? ((suggestedPrice - breakEven) / breakEven) * 100 : null,
    maxBuyPerKg,
  };
}

/** "loss" below cost, "fair" up to the fair markup, "high" up to the limit, then "too_high". */
function rateMarkup(markup, { fair, high } = DEFAULT_MARKUP) {
  if (markup === null || !Number.isFinite(markup)) return null;
  if (markup < -0.005) return "loss";
  if (markup <= fair + 0.005) return "fair";
  if (markup <= high + 0.005) return "high";
  return "too_high";
}


function useExpectedUnsold(speciesId, condition, version) {
  const fallback = CONDITIONS.find((c) => c.key === condition)?.fallback ?? 5;
  const [state, setState] = useState({ key: "", data: null });
  const key = speciesId ? `${speciesId}-${condition}-${version}` : "";
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const params = new URLSearchParams({ species: speciesId, condition });
    fetch(`${API_BASE_URL}/spoilage-rate/?${params}`, { headers: { Authorization: `Token ${localStorage.getItem("authToken")}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled) setState({ key, data: d && Number.isFinite(Number(d.percent)) ? d : null }); })
      .catch(() => { if (!cancelled) setState({ key, data: null }); });
    return () => { cancelled = true; };
  }, [key, speciesId, condition]);
  const data = state.key === key ? state.data : null;
  return data ? { percent: Number(data.percent), source: data.source, records: data.records, days: data.days }
    : { percent: fallback, source: "default", records: 0, days: 60 };
}

function useMarkupLimits() {
  const [limits, setLimits] = useState(DEFAULT_MARKUP);
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/system-settings/`, { headers: { Authorization: `Token ${localStorage.getItem("authToken")}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const fair = Number(d?.fair_markup_percent);
        const high = Number(d?.high_markup_percent);
        if (!cancelled && fair > 0 && high > fair) setLimits({ fair, high, basis: d.markup_basis || "" });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return limits;
}

const pct = (n) => `${Number(n.toFixed(1))}%`;
const kgs = (n) => Number(n.toFixed(2));

function useOutlook(speciesId, municipalityId, enabled) {
  const [state, setState] = useState({ key: "", loading: false, data: null, error: "" });
  const key = enabled && speciesId && municipalityId ? `${speciesId}-${municipalityId}` : "";

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    setState({ key, loading: true, data: null, error: "" });
    const params = new URLSearchParams({ species: speciesId, municipality: municipalityId, horizon: "7" });
    fetch(`${API_BASE_URL}/forecasts/?${params}`, { headers: { Authorization: `Token ${localStorage.getItem("authToken")}` } })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || data.not_enough_data || !Array.isArray(data.forecast) || data.forecast.length === 0) {
          throw new Error(data?.message || "No forecast yet.");
        }
        if (!cancelled) setState({ key, loading: false, data, error: "" });
      })
      .catch((err) => { if (!cancelled) setState({ key, loading: false, data: null, error: err.message }); });
    return () => { cancelled = true; };
  }, [key, speciesId, municipalityId]);

  return state.key === key ? state : { loading: Boolean(key), data: null, error: "" };
}

/**
 * Profit Helper: part of the Fair Price Calculator. The vendor enters what
 * they paid at the fish port, and it suggests a selling price within the LGU
 * price, shows the expected profit, and gives a buying tip from the forecast.
 */
export default function ProfitHelper({ t, speciesId, speciesName, municipalityId, municipality, lguPrice, onSuggestPrice, leftoverVersion = 0 }) {
  const [boughtKg, setBoughtKg] = useState("");
  const [buyPerKg, setBuyPerKg] = useState("");
  const [costs, setCosts] = useState(NO_COSTS);
  const [otherNote, setOtherNote] = useState("");
  const [condition, setCondition] = useState("fresh");
  // NOTE: no longer typed by the vendor; computed from the condition and
  // past end-of-day records (see useExpectedUnsold above).
  const unsold = useExpectedUnsold(speciesId, condition, leftoverVersion);
  const [sellPerKg, setSellPerKg] = useState("");

  const limits = useMarkupLimits();
  const costValues = Object.fromEntries(COST_ITEMS.map((c) => [c.key, num(costs[c.key]) ?? 0]));
  const costsValid = Object.values(costValues).every((v) => Number.isFinite(v) && v >= 0);
  const values = {
    boughtKg: num(boughtKg),
    buyPerKg: num(buyPerKg),
    otherCosts: costsValid ? Object.values(costValues).reduce((a, b) => a + b, 0) : NaN,
    unsoldPct: unsold.percent,
    sellPerKg: num(sellPerKg) ?? lguPrice,
  };
  const errors = [];
  if (Number.isNaN(values.boughtKg) || values.boughtKg !== null && values.boughtKg <= 0) errors.push(t("Kilos bought must be more than zero."));
  if (Number.isNaN(values.buyPerKg) || values.buyPerKg !== null && values.buyPerKg <= 0) errors.push(t("Buying price must be more than zero."));
  if (!costsValid) errors.push(t("Costs can't be negative."));
  if (Number.isNaN(values.sellPerKg) || values.sellPerKg !== null && values.sellPerKg !== undefined && values.sellPerKg <= 0) errors.push(t("Selling price must be more than zero."));

  const ready = errors.length === 0 && values.boughtKg > 0 && values.buyPerKg > 0 && values.sellPerKg > 0;
  const result = ready ? computeProfit({ ...values, lguPrice, fairMarkup: limits.fair }) : null;
  const rating = result ? rateMarkup(result.markup, limits) : null;
  const costLines = result
    ? [{ key: "fish", label: t("Fish ({kg} kg × {price})", { kg: values.boughtKg, price: peso(values.buyPerKg) }), amount: result.fishCost },
      ...COST_ITEMS.filter((c) => costValues[c.key] > 0).map((c) => ({
        key: c.key,
        label: c.key === "other" && otherNote.trim() ? `${t("Other")}: ${otherNote.trim()}` : t(c.label),
        amount: costValues[c.key],
      }))]
    : [];
  const outlook = useOutlook(speciesId, municipalityId, ready && Boolean(lguPrice));

  // Average forecast for the coming week compared with today's LGU price.
  let trend = null;
  if (outlook.data && lguPrice) {
    const prices = outlook.data.forecast.map((p) => Number(p.price)).filter(Number.isFinite);
    if (prices.length) {
      const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
      trend = { avg, pct: ((avg - lguPrice) / lguPrice) * 100 };
    }
  }

  const aboveLgu = result && lguPrice && values.sellPerKg > lguPrice + 0.005;
  const losing = result && result.profit < 0;
  const lguCoversCost = result && lguPrice && result.breakEven !== null && result.breakEven <= lguPrice;

  // "Use this as my suggested price": the vendor's cost per kg + the fair
  // markup (NOT capped at the LGU price, because the point is to tell the LGU
  // what price covers the vendor's real costs). It opens Submit Suggested
  // Price with the price and a short cost breakdown already filled in; the
  // vendor still picks a reason and presses Submit, so nothing is sent by
  // itself. The LGU sees the breakdown, which makes the suggestion
  // transparent and evidence-based instead of a guess.
  const sendToSuggestion = () => {
    if (!onSuggestPrice || !result?.fairPrice) return;
    const costs = costLines.slice(1).map((line) => `${line.label} ${peso(line.amount)}`).join(", ");
    const comment = [
      `Based on my costs: ${values.boughtKg} kg bought at ${peso(values.buyPerKg)}/kg`,
      costs ? `, ${costs}` : "",
      values.unsoldPct > 0 ? `, ${values.unsoldPct}% expected unsold or spoiled` : "",
      `. My cost is ${peso(result.breakEven)}/kg; with a ${pct(limits.fair)} markup the fair price is ${peso(result.fairPrice)}/kg.`,
    ].join("");
    onSuggestPrice({ speciesId, price: Number(result.fairPrice.toFixed(2)), comment });
  };

  const clear = () => { setBoughtKg(""); setBuyPerKg(""); setCosts(NO_COSTS); setOtherNote(""); setCondition("fresh"); setSellPerKg(""); };

  return (
    <div className="config-card profit-helper">
      <div className="config-header"><div className="config-icon orange">📈</div><div>
        <h3>{t("Profit Helper")}</h3>
        <p>{t("Enter what you paid at the fish port to see your profit and a fair selling price.")}</p>
      </div></div>

      <div className="profit-layout">
        <div className="profit-inputs">
          <p className="profit-fish">{speciesName}{municipality ? ` · ${municipality}` : ""}</p>
          <div className="profit-fields">
            <div className="form-group"><label htmlFor="ph-kg">{t("Kilos bought")}</label>
              <div className="input-with-unit"><input id="ph-kg" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={boughtKg} onChange={(e) => setBoughtKg(e.target.value)} /><span>kg</span></div>
            </div>
            <div className="form-group"><label htmlFor="ph-buy">{t("Buying price per kg")}</label>
              <div className="input-with-unit"><input id="ph-buy" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={buyPerKg} onChange={(e) => setBuyPerKg(e.target.value)} /><span>₱/kg</span></div>
            </div>
            <fieldset className="profit-costs profit-wide">
              <legend>{t("Other costs for this batch")} <small>({t("leave blank if none")})</small></legend>
              <div className="profit-cost-grid">
                {COST_ITEMS.map((c) => (
                  <div className="form-group" key={c.key}><label htmlFor={`ph-cost-${c.key}`}>{t(c.label)}</label>
                    <div className="input-with-unit"><input id={`ph-cost-${c.key}`} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={costs[c.key]} onChange={(e) => setCosts((prev) => ({ ...prev, [c.key]: e.target.value }))} /><span>₱</span></div>
                  </div>
                ))}
                {costValues.other > 0 && (
                  <div className="form-group"><label htmlFor="ph-cost-note">{t("What is the other cost?")}</label>
                    <input id="ph-cost-note" type="text" maxLength={60} placeholder={t("e.g. scale fee, cleaning")} value={otherNote} onChange={(e) => setOtherNote(e.target.value)} />
                  </div>
                )}
              </div>
            </fieldset>
            <div className="form-group profit-wide"><label htmlFor="ph-condition">{t("Condition of the fish when bought")}</label>
              <select id="ph-condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
                {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{t(c.label)}</option>)}
              </select>
              <div className="unsold-result" aria-live="polite">
                <span>{t("Expected unsold or spoiled")}</span>
                <strong>{pct(unsold.percent)}</strong>
                <small>
                  {unsold.source === "own" && t("From your last {n} end-of-day records of this fish in this condition (last {days} days).", { n: unsold.records, days: unsold.days })}
                  {unsold.source === "all_vendors" && t("Average of {n} end-of-day records from all vendors for this fish in this condition (last {days} days).", { n: unsold.records, days: unsold.days })}
                  {unsold.source === "default" && t("Starting value for fish in this condition, set by the Administrator. It learns from end-of-day records below.")}
                </small>
              </div>
            </div>
            <div className="form-group profit-wide"><label htmlFor="ph-sell">{t("Your selling price per kg")}</label>
              <div className="input-with-unit"><input id="ph-sell" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder={lguPrice ? lguPrice.toFixed(2) : "0.00"} value={sellPerKg} onChange={(e) => setSellPerKg(e.target.value)} /><span>₱/kg</span></div>
              <small className="profit-hint">{lguPrice ? t("Leave blank to use the LGU price ({price}).", { price: peso(lguPrice) }) : t("No LGU price for this fish yet, so enter your own selling price.")}</small>
            </div>
          </div>
          {errors.map((e) => <div className="error-box" key={e}>{e}</div>)}
          <button type="button" className="secondary-btn" onClick={clear}>{t("Clear")}</button>
        </div>

        <div className="profit-results">
          {!result ? (
            <div className="profit-empty">
              <span>🧾</span>
              <p>{t("Fill in the kilos and buying price to see your profit.")}</p>
            </div>
          ) : (
            <>
              <div className={`profit-headline ${losing ? "loss" : "gain"}`}>
                <span>{losing ? t("EXPECTED LOSS") : t("EXPECTED PROFIT")}</span>
                <strong>{peso(Math.abs(result.profit))}</strong>
                <small>
                  {t("{kg} kg sold at {price}/kg", { kg: kgs(result.sellableKg), price: peso(values.sellPerKg) })}
                  {result.margin !== null && ` · ${t("margin")} ${result.margin.toFixed(1)}%`}
                </small>
                {/* NOTE: the formulas are shown with the vendor's own numbers so
                    every result can be checked by hand (transparency). */}
                <small className="formula">= {t("{sales} expected sales − {cost} total cost", { sales: peso(result.revenue), cost: peso(result.totalCost) })}</small>
              </div>

              {rating && (
                <div className={`markup-badge ${rating}`} role="status">
                  <div>
                    <span>{t("Your markup")}</span>
                    <strong>{pct(result.markup)}</strong>
                    <small className="formula">({peso(values.sellPerKg)} − {peso(result.breakEven)}) ÷ {peso(result.breakEven)} × 100</small>
                  </div>
                  <p>
                    <b>
                      {rating === "fair" && `✅ ${t("Fair")}`}
                      {rating === "high" && `⚠ ${t("High")}`}
                      {rating === "too_high" && `⛔ ${t("Too high")}`}
                      {rating === "loss" && `❌ ${t("Below your cost")}`}
                    </b>
                    {rating === "fair" && t("Up to {fair} markup is fair.", { fair: pct(limits.fair) })}
                    {rating === "high" && t("Above the fair {fair}. Be ready to explain why (e.g. low catch, bad weather).", { fair: pct(limits.fair) })}
                    {rating === "too_high" && t("Above {high}: buyers and inspectors may see this as overpricing.", { high: pct(limits.high) })}
                    {rating === "loss" && t("You sell for less than your cost of {cost}/kg.", { cost: peso(result.breakEven) })}
                  </p>
                </div>
              )}

              <div className="profit-stats">
                <div><span>{t("Total cost")}</span><strong>{peso(result.totalCost)}</strong>
                  <small className="formula">= {t("{kg} kg × {price} fish + {other} other costs", { kg: kgs(values.boughtKg), price: peso(values.buyPerKg), other: peso(values.otherCosts) })}</small></div>
                <div><span>{t("Expected sales")}</span><strong>{peso(result.revenue)}</strong>
                  <small className="formula">= {t("{kg} kg you can sell × {price}", { kg: kgs(result.sellableKg), price: peso(values.sellPerKg) })}</small></div>
                <div><span>{t("Your cost per kg")}</span><strong>{peso(result.breakEven)}<small>/kg</small></strong>
                  <small className="formula">= {t("{cost} total cost ÷ {kg} kg you can sell", { cost: peso(result.totalCost), kg: kgs(result.sellableKg) })}</small></div>
                <div><span>{t("Profit per kg")}</span><strong>{peso(result.profitPerKg)}</strong>
                  <small className="formula">= {t("{price} selling price − {cost} cost per kg", { price: peso(values.sellPerKg), cost: peso(result.breakEven) })}</small></div>
              </div>

              <details className="profit-breakdown profit-formulas">
                <summary>📐 {t("How these numbers are calculated")}</summary>
                <ul>
                  <li><span><b>{t("Kilos you can sell")}</b> = {t("kilos bought − expected unsold or spoiled")}: {kgs(values.boughtKg)} kg − {pct(values.unsoldPct)} = {kgs(result.sellableKg)} kg</span></li>
                  <li><span><b>{t("Total cost")}</b> = {t("kilos bought × buying price + all other costs")}</span></li>
                  <li><span><b>{t("Expected sales")}</b> = {t("kilos you can sell × selling price")}</span></li>
                  <li><span><b>{t("Expected profit")}</b> = {t("expected sales − total cost")}</span></li>
                  <li><span><b>{t("Your cost per kg")}</b> = {t("total cost ÷ kilos you can sell (selling below this is a loss)")}</span></li>
                  <li><span><b>{t("Markup")}</b> = {t("(selling price − cost per kg) ÷ cost per kg × 100")}</span></li>
                  <li><span><b>{t("Margin")}</b> = {t("profit ÷ sales × 100 (a 20% markup is a 16.7% margin)")}</span></li>
                  <li><span><b>{t("Suggested selling price")}</b> = {t("cost per kg × (1 + fair markup), no higher than the LGU price")}</span></li>
                </ul>
              </details>

              <details className="profit-breakdown">
                <summary>{t("Where your money goes")}</summary>
                <ul>
                  {costLines.map((line) => (
                    <li key={line.key}>
                      <span>{line.label}</span>
                      <b>{peso(line.amount)}</b>
                      <small>{result.totalCost > 0 ? pct((line.amount / result.totalCost) * 100) : ""}</small>
                    </li>
                  ))}
                  <li className="total"><span>{t("Total cost")}</span><b>{peso(result.totalCost)}</b><small>100%</small></li>
                </ul>
              </details>

              <div className="profit-tips">
                {result.suggestedPrice !== null && (!lguPrice || lguCoversCost) && (
                  <div className="profit-tip good">
                    <b>💡 {t("Suggested selling price: {price}/kg", { price: peso(result.suggestedPrice) })}</b>
                    <p>
                      {lguPrice && result.fairPrice > lguPrice + 0.005
                        ? t("Your cost {cost}/kg + {fair} markup would be {fairPrice}, which is above the LGU price, so the LGU price is suggested (markup {markup}).", { cost: peso(result.breakEven), fair: pct(limits.fair), fairPrice: peso(result.fairPrice), markup: pct(result.suggestedMarkup) })
                        : t("Your cost {cost}/kg + a fair {fair} markup.", { cost: peso(result.breakEven), fair: pct(limits.fair) })}
                    </p>
                    {Math.abs(result.suggestedPrice - values.sellPerKg) > 0.005 && (
                      <button type="button" className="secondary-btn" onClick={() => setSellPerKg(result.suggestedPrice.toFixed(2))}>{t("Use this price")}</button>
                    )}
                  </div>
                )}
                {onSuggestPrice && result.fairPrice > 0 && (
                  <div className="profit-tip suggest">
                    <b>📨 {t("Suggest a price to the LGU")}</b>
                    <p>
                      {lguPrice && !lguCoversCost
                        ? t("The LGU price doesn't cover your costs. Tell the LGU: your cost {cost}/kg + {fair} markup = {price}/kg.", { cost: peso(result.breakEven), fair: pct(limits.fair), price: peso(result.fairPrice) })
                        : t("Your cost {cost}/kg + {fair} markup = {price}/kg. Send it as your suggested price, with your costs as the explanation.", { cost: peso(result.breakEven), fair: pct(limits.fair), price: peso(result.fairPrice) })}
                    </p>
                    <button type="button" className="primary-btn" onClick={sendToSuggestion}>
                      {t("Use {price} as my suggested price", { price: peso(result.fairPrice) })}
                    </button>
                  </div>
                )}
                {lguPrice && !lguCoversCost && (
                  <div className="profit-tip bad">
                    <b>⚠ {t("The LGU price doesn't cover your costs")}</b>
                    <p>
                      {result.maxBuyPerKg > 0
                        ? t("To break even at {price}/kg, buy at {max}/kg or less, or lower your other costs.", { price: peso(lguPrice), max: peso(result.maxBuyPerKg) })
                        : t("Your other costs are too high for this amount of fish. Buy more kilos or lower your costs.")}
                    </p>
                  </div>
                )}
                {aboveLgu && (
                  <div className="profit-tip warn">
                    <b>⚖ {t("Above the LGU price")}</b>
                    <p>{t("Your price is {diff}/kg higher than the LGU price. Buyers and inspectors may see this as overpricing.", { diff: peso(values.sellPerKg - lguPrice) })}</p>
                  </div>
                )}
                {lguPrice && (
                  <div className="profit-tip info">
                    <b>📊 {t("Price outlook (next 7 days)")}</b>
                    <p>
                      {outlook.loading && t("Checking the forecast…")}
                      {!outlook.loading && !trend && t("No forecast yet for this fish. It needs more price history.")}
                      {trend && trend.pct >= TREND_THRESHOLD && t("Prices are expected to rise about {pct}% (around {avg}/kg). A good time to stock up, since your fish may sell higher.", { pct: trend.pct.toFixed(1), avg: peso(trend.avg) })}
                      {trend && trend.pct <= -TREND_THRESHOLD && t("Prices are expected to drop about {pct}% (around {avg}/kg). Buy only what you can sell soon.", { pct: Math.abs(trend.pct).toFixed(1), avg: peso(trend.avg) })}
                      {trend && Math.abs(trend.pct) < TREND_THRESHOLD && t("Prices should stay about the same (around {avg}/kg).", { avg: peso(trend.avg) })}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <p className="profit-note">
        {t("Markup limits: fair up to {fair}, too high above {high}.", { fair: pct(limits.fair), high: pct(limits.high) })}{" "}
        {limits.basis ? t("Basis: {basis}", { basis: limits.basis }) : t("These are default values set by the Administrator.")}
        <br />{t("For planning only. Nothing here is saved or shared with the LGU.")}
      </p>
    </div>
  );
}
