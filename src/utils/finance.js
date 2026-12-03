export const money = (value) =>
  new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

export const monthKey = (date) => String(date || "").slice(0, 7);

// Card cycles are optional. Calendar-month reporting remains the default.
export function cardCycleKey(date, settings = {}) {
  if (String(date || "").length !== 10 || String(date)[4] !== "-" || String(date)[7] !== "-") return "";
  const [year, month, day] = date.split("-").map(Number);
  const startDay = settings.cardBillingMode === "custom"
    ? Math.min(28, Math.max(1, Number(settings.cardCycleStartDay) || 20))
    : 1;
  const closingMonth = new Date(year, month - 1 + (day >= startDay && startDay > 1 ? 1 : 0), 1);
  return `${closingMonth.getFullYear()}-${String(closingMonth.getMonth() + 1).padStart(2, "0")}`;
}
export function cardCycleRange(cycle, settings = {}) {
  const [year, month] = cycle.split("-").map(Number);
  if (settings.cardBillingMode !== "custom") {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    const due = new Date(year, month, Math.min(28, Math.max(1, Number(settings.cardPaymentDueDay) || 10)));
    const format = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { start: format(start), end: format(end), due: format(due) };
  }
  const startDay = Math.min(28, Math.max(1, Number(settings.cardCycleStartDay) || 20));
  const dueDay = Math.min(28, Math.max(1, Number(settings.cardPaymentDueDay) || 10));
  const start = new Date(year, month - 2, startDay);
  const end = new Date(year, month - 1, startDay - 1);
  const due = new Date(year, month, dueDay);
  const format = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { start: format(start), end: format(end), due: format(due) };
}
export function cardCycleLabel(cycle, options = {}, settings = {}) {
  const { start, end, due } = cardCycleRange(cycle, settings);
  const fmt = (value, includeYear = false) => new Date(`${value}T12:00:00`).toLocaleDateString("en-PK", { day: "numeric", month: "short", ...(includeYear ? { year: "numeric" } : {}) });
  if (settings.cardBillingMode !== "custom") {
    return options.withDueDate ? `${fmt(start)} – ${fmt(end, true)} · due ${fmt(due, true)}` : new Date(`${start}T12:00:00`).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
  }
  return options.withDueDate ? `${fmt(start)} – ${fmt(end, true)} · due ${fmt(due, true)}` : `${fmt(start)} – ${fmt(end, true)}`;
}
export const inMonth = (tx, month, settings = {}) => cardCycleKey(tx.date, settings) === month;

// Expense categories only. Repayments and committee contributions are not consumption.
export function signedExpense(tx) {
  const amount = Number(tx.amount) || 0;
  if (tx.type === "expense") return amount;
  if (tx.type === "refund") return -amount;
  if (tx.type === "interest") return amount;
  return 0;
}
export function totalSpent(transactions, month, settings = {}) {
  return transactions
    .filter((t) => inMonth(t, month, settings))
    .reduce((sum, t) => sum + signedExpense(t), 0);
}
export function categoryTotals(transactions, month, settings = {}) {
  return transactions
    .filter(
      (t) =>
        inMonth(t, month, settings) && ["expense", "interest", "refund"].includes(t.type),
    )
    .reduce((acc, t) => {
      const key = t.category || "Other";
      acc[key] = (acc[key] || 0) + signedExpense(t);
      return acc;
    }, {});
}
export function smallPurchaseStats(transactions, month, threshold = 1000, settings = {}) {
  const items = transactions.filter(
    (t) =>
      inMonth(t, month, settings) && t.type === "expense" && Number(t.amount) < threshold,
  );
  return {
    count: items.length,
    total: items.reduce((s, t) => s + Number(t.amount), 0),
    items,
  };
}
export function monthComparison(transactions, month, settings = {}) {
  const [year, m] = month.split("-").map(Number);
  const previous = new Date(year, m - 2, 1);
  const prevKey = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
  const current = totalSpent(transactions, month, settings);
  const prior = totalSpent(transactions, prevKey, settings);
  return {
    current,
    prior,
    delta: current - prior,
    percent: prior ? ((current - prior) / prior) * 100 : null,
    previousMonth: prevKey,
  };
}
export function id() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}
