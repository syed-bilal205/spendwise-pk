import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Download, HandCoins, LayoutDashboard, Plus, ReceiptText, TrendingUp, Upload, Users, WalletCards, Wallet, Moon, Sun, CalendarDays } from "lucide-react";
import { useApp } from "./state/AppContext";
import { money, totalSpent, categoryTotals, smallPurchaseStats, monthComparison, signedExpense, inMonth, cardCycleKey, cardCycleLabel } from "./utils/finance";
import { exportFinancialReport } from "./utils/pdfReport";
import TransactionForm from "./components/TransactionForm";
import Income from "./components/Income";
import Committee from "./components/Committee";
import Debt from "./components/Debt";
import CashFlowPlan from "./components/CashFlowPlan";
import DebtCoach from "./components/DebtCoach";
import AuthScreen from "./components/AuthScreen";

const COLORS = ["#4f46e5", "#0d9488", "#f59e0b", "#ec4899", "#64748b", "#8b5cf6", "#06b6d4", "#84cc16"];
const CATEGORY_TABS = ["All", "Shopping", "Fuel", "Groceries", "Food & dining", "Transport", "Bills", "Electricity", "Pharmacy", "Mobile", "Netflix", "Other"];
const recentTimestamp = (item) => new Date(item.created_at || item.createdAt || `${item.date || "1970-01-01"}T00:00:00`).getTime();
const sortRecent = (a, b) => recentTimestamp(b) - recentTimestamp(a);
const displayTime = (item) => {
  const value = item.created_at || item.createdAt;
  return value ? new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Time unavailable";
};
const now = new Date();
const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const monthName = (key) => new Date(Number(key.slice(0,4)), Number(key.slice(5,7))-1, 1).toLocaleString("en", { month: "short", year: "2-digit" });
const outstanding = (debt) => Math.max(0, Number(debt.amount || 0) - (debt.payments || []).reduce((sum,p) => sum + Number(p.amount || 0), 0));

export default function App() {
  const { user, authLoading, dataLoading, supabaseConfigured } = useApp();
  if (authLoading || (user && dataLoading)) return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4"><div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"><div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 p-2.5 text-white"><WalletCards size={21}/></div><div><p className="text-sm font-semibold text-slate-800">SpendWise PK</p><p className="mt-0.5 text-xs text-slate-500">Preparing your account…</p></div><span className="ml-2 h-4 w-4 animate-spin rounded-full border-2 border-indigo-100 border-t-indigo-600" aria-label="Loading"/></div></main>;
  if (!supabaseConfigured || !user) return <AuthScreen />;
  return <Dashboard />;
}

function Dashboard() {
  const { state, dispatch, user, signOut, syncError, syncing } = useApp();
  const [month, setMonth] = useState(() => cardCycleKey(new Date().toISOString().slice(0,10), state.settings));
  const [page, setPage] = useState("overview");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [theme, setTheme] = useState(() => localStorage.getItem("spendwise-theme") || "light");
  useEffect(() => { localStorage.setItem("spendwise-theme", theme); }, [theme]);
  useEffect(() => { setMonth(cardCycleKey(new Date().toISOString().slice(0,10), state.settings)); }, [state.settings.cardBillingMode, state.settings.cardCycleStartDay]);
  const transactions = state.transactions || [];
  const incomes = state.incomes || [];
  const monthTx = transactions.filter((t) => inMonth(t, month, state.settings));
  const monthIncome = incomes.filter((i) => inMonth(i, month, state.settings));
  const spent = totalSpent(transactions, month, state.settings);
  const incomeTotal = monthIncome.reduce((sum,i) => sum + Number(i.amount || 0), 0);
  const salary = monthIncome.filter((i) => i.type === "salary").reduce((sum,i) => sum + Number(i.amount || 0), 0);
  const categories = categoryTotals(transactions, month, state.settings);
  const small = smallPurchaseStats(transactions, month, state.settings.smallPurchaseThreshold, state.settings);
  const compare = monthComparison(transactions, month, state.settings);
  const committeeOut = (state.committeePayments || []).filter((p) => p.paid && p.date?.slice(0,7) === month).reduce((sum,p) => sum + Number(p.amount || 0), 0);
  const debtPaid = (state.debts || []).filter((d) => (d.direction || "i_owe") === "i_owe").reduce((sum,d) => sum + (d.payments || []).filter((p) => p.date?.slice(0,7) === month).reduce((s,p) => s + Number(p.amount || 0),0),0);
  const debtReceived = (state.debts || []).filter((d) => d.direction === "they_owe").reduce((sum,d) => sum + (d.payments || []).filter((p) => p.date?.slice(0,7) === month).reduce((s,p) => s + Number(p.amount || 0),0),0);
  const cashFlow = incomeTotal - spent - committeeOut - debtPaid + debtReceived;
  const liabilities = (state.debts || []).filter((d) => (d.direction || "i_owe") === "i_owe").reduce((sum,d) => sum + outstanding(d),0);
  const receivables = (state.debts || []).filter((d) => d.direction === "they_owe").reduce((sum,d) => sum + outstanding(d),0);
  const filtered = monthTx
    .filter((t) => `${t.merchant} ${t.category} ${t.note}`.toLowerCase().includes(search.toLowerCase()))
    .filter((t) => categoryFilter === "All" || t.category === categoryFilter)
    .sort(sortRecent);
  const trend = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Number(month.slice(0,4)), Number(month.slice(5,7))-1-(5-index), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
    return { month: monthName(key), income: incomes.filter((i) => i.date?.slice(0,7) === key).reduce((s,i) => s + Number(i.amount || 0),0), expenses: totalSpent(transactions,key,state.settings) };
  }), [month,incomes,transactions,state.settings]);
  const categoryData = Object.entries(categories).filter(([,value]) => value > 0).map(([name,value]) => ({ name,value })).sort((a,b) => b.value-a.value);
  function restoreBackup(e) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => { try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.transactions) || !Array.isArray(data.committeePayments)) throw Error("Invalid backup");
      const saved = await dispatch({ type: "IMPORT_BACKUP", payload: data });
      if (!saved) throw Error("Cloud save failed");
      alert("Backup restored successfully.");
    } catch (error) { alert(error.message === "Cloud save failed" ? "Backup could not be saved to your cloud account. Check the sync error and try again." : "This backup file is invalid."); } };
    reader.readAsText(file); e.target.value = "";
  }
  const nav = [["overview",LayoutDashboard,"Overview"],["income",TrendingUp,"Income"],["transactions",ReceiptText,"Expenses"],["history",CalendarDays,"History"],["debt",HandCoins,"Debt"],["committee",Users,"Committee"],["coach",Activity,"AI Coach"]];
  const titles = { overview:"Financial overview", income:"Income & salary", transactions:"Expenses", history:"Monthly history", debt:"Debt tracker", committee:"Committee payments", coach:"AI debt coach" };
  return <div className={`app-shell min-h-screen ${theme === "dark" ? "dark" : ""}`}>
    <header className="app-header border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
      <div className="flex items-center gap-3"><div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 p-2.5 text-white shadow-lg shadow-indigo-500/20"><WalletCards size={22}/></div><div><h1 className="text-lg font-bold tracking-tight">SpendWise <span className="text-indigo-600">PK</span></h1><p className="text-xs text-slate-500">Your complete money picture.</p></div></div>
      <div className="flex flex-wrap items-center gap-2"><span className="hidden text-xs text-slate-500 sm:inline">{user.email}</span><button className="btn-secondary !px-3 !py-2.5" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun size={18}/> : <Moon size={18}/>}</button><button className="btn-secondary !px-3" onClick={() => signOut()}>Sign out</button><button className="btn-secondary !px-3" onClick={() => exportFinancialReport(state,month)}><Download size={16}/><span>Export PDF</span></button><label className="btn-secondary !px-3 cursor-pointer"><Upload size={16}/><span>Restore backup</span><input type="file" accept="application/json" className="hidden" onChange={restoreBackup}/></label></div>
    </div></header>
    <main className="mx-auto max-w-7xl px-4 py-6">
      {(syncError || syncing) && <div role="status" className={`mb-4 rounded-xl border p-3 text-sm ${syncError ? "border-rose-200 bg-rose-50 text-rose-700" : "border-indigo-100 bg-indigo-50 text-indigo-700"}`}>{syncError ? `Cloud save issue: ${syncError}` : "Saving changes to your secure account…"}</div> }
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold tracking-tight">{titles[page]}</h2><p className="mt-1 text-sm text-slate-500">Income, spending, savings and outstanding balances in one place.</p></div><div className="flex items-center gap-2"><label className="sr-only" htmlFor="report-month">Report month</label><div className="flex flex-col gap-1"><input id="report-month" aria-label="Select card billing cycle" className="field !w-auto" type="month" value={month} onChange={(e) => setMonth(e.target.value)}/><span className="text-right text-[11px] text-slate-500">{cardCycleLabel(month, { withDueDate: true }, state.settings)}</span></div>{(page === "overview" || page === "transactions") && <button className="btn" onClick={() => setShowForm((v) => !v)}><Plus size={17}/> Add expense</button>}</div></div>
      <nav aria-label="Main navigation" className="app-nav mb-6 flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white/70 p-2 shadow-sm backdrop-blur">{nav.map(([key,Icon,label]) => <button key={key} onClick={() => { setPage(key); setShowForm(false); }} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${page === key ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20" : "border border-transparent bg-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50"}`}><Icon size={16}/>{label}</button>)}</nav>
      {showForm && (page === "overview" || page === "transactions") && <div className="card mb-6 p-4"><div className="mb-4 flex justify-between"><h3 className="font-semibold">Add an expense or card transaction</h3><button className="text-sm text-slate-500" onClick={() => setShowForm(false)}>Close</button></div><TransactionForm onDone={() => setShowForm(false)}/></div>}
      {page === "coach" ? <DebtCoach/> : page === "income" ? <Income month={month}/> : page === "debt" ? <Debt/> : page === "committee" ? <Committee/> : page === "history" ? <MonthlyHistory transactions={transactions} incomes={incomes} settings={state.settings} setMonth={setMonth} setPage={setPage}/> : page === "transactions" ? <Transactions rows={filtered} monthRows={monthTx} search={search} setSearch={setSearch} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} dispatch={dispatch}/> : <>
        <CashFlowPlan/>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Income received" value={money(incomeTotal)} sub={`Salary: ${money(salary)}`} icon={<ArrowUpRight/>} positive/>
          <Metric title="Net expenses" value={money(spent)} sub={`Card budget: ${money(state.settings.monthlyCardBudget)}`} icon={<ArrowDownRight/>}/>
          <Metric title="Monthly cash flow" value={money(cashFlow)} sub={cashFlow >= 0 ? "Positive cash flow" : "More outflow than inflow"} icon={<Activity/>} warn={cashFlow < 0}/>
          <Metric title="Outstanding debt" value={money(liabilities)} sub={`Owed to you: ${money(receivables)}`} icon={<HandCoins/>}/>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-5">
          <section className="card p-4 lg:col-span-3"><div className="mb-3"><h3 className="font-semibold">Income vs. expenses</h3><p className="text-xs text-slate-500">Last six months · PKR</p></div><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="month"/><YAxis tick={{fontSize:11}}/><Tooltip formatter={(v) => money(v)}/><Legend/><Bar dataKey="income" name="Income" fill="#0d9488" radius={[5,5,0,0]}/><Bar dataKey="expenses" name="Expenses" fill="#6366f1" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></section>
          <section className="card p-4 lg:col-span-2"><h3 className="font-semibold">Spending by category</h3><p className="mb-2 text-xs text-slate-500">Selected month</p>{categoryData.length ? <><div className="h-56"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>{categoryData.map((item,index) => <Cell key={item.name} fill={COLORS[index % COLORS.length]}/>)}</Pie><Tooltip formatter={(v) => money(v)}/></PieChart></ResponsiveContainer></div><div className="space-y-2">{categoryData.slice(0,5).map((item,index) => <div key={item.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{background:COLORS[index % COLORS.length]}}/>{item.name}</span><b>{money(item.value)}</b></div>)}</div></> : <Empty>No expenses recorded for this month.</Empty>}</section>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <section className="card p-4"><h3 className="font-semibold">Monthly budget</h3><p className="mt-1 text-xs text-slate-500">Credit-card spending limit</p><p className="mt-4 text-2xl font-bold">{money(spent)}</p><p className="text-xs text-slate-500">of {money(state.settings.monthlyCardBudget)} used</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${spent > state.settings.monthlyCardBudget ? "bg-rose-500" : "bg-indigo-600"}`} style={{width:`${Math.min(100, state.settings.monthlyCardBudget ? spent/state.settings.monthlyCardBudget*100 : 0)}%`}}/></div><p className={`mt-2 text-sm font-semibold ${spent > state.settings.monthlyCardBudget ? "text-rose-600" : "text-emerald-700"}`}>{money(state.settings.monthlyCardBudget-spent)} {spent > state.settings.monthlyCardBudget ? "over budget" : "remaining"}</p></section>
          <section className="card p-4"><h3 className="font-semibold">Spending habits</h3><p className="mt-1 text-xs text-slate-500">Small purchases and planning</p><p className="mt-4 text-2xl font-bold">{money(small.total)}</p><p className="text-xs text-slate-500">{small.count} purchases below {money(state.settings.smallPurchaseThreshold)}</p><div className="mt-3 border-t border-slate-100 pt-3 text-sm"><div className="flex justify-between"><span>Unplanned spending</span><b>{money(monthTx.filter((t) => t.type === "expense" && !t.planned).reduce((s,t) => s+Number(t.amount),0))}</b></div><div className="mt-2 flex justify-between"><span>Committee paid</span><b>{money(committeeOut)}</b></div></div></section>
          <section className="card p-4"><h3 className="font-semibold">Quick settings</h3><label className="mt-3 block text-xs font-medium text-slate-600">Monthly card budget (PKR)<input className="field mt-1" type="number" min="0" value={state.settings.monthlyCardBudget} onChange={(e) => dispatch({type:"SET_BUDGET",payload:e.target.value})}/></label><label className="mt-3 block text-xs font-medium text-slate-600">Small purchase threshold (PKR)<input className="field mt-1" type="number" min="0" value={state.settings.smallPurchaseThreshold} onChange={(e) => dispatch({type:"SET_THRESHOLD",payload:e.target.value})}/></label><div className="mt-4 border-t border-slate-100 pt-3"><h4 className="text-sm font-semibold">Card billing cycle</h4><p className="mt-1 text-xs text-slate-500">Choose how your card expenses are grouped. You can change this anytime.</p><select className="field mt-2" value={state.settings.cardBillingMode || "calendar"} onChange={(e) => dispatch({type:"SET_CARD_BILLING",payload:{cardBillingMode:e.target.value}})}><option value="calendar">Calendar month (default)</option><option value="custom">My card has a custom billing cycle</option></select>{state.settings.cardBillingMode === "custom" && <div className="mt-3 grid grid-cols-2 gap-2"><label className="text-xs font-medium text-slate-600">Cycle starts on day<input className="field mt-1" type="number" min="1" max="28" value={state.settings.cardCycleStartDay || 20} onChange={(e) => dispatch({type:"SET_CARD_BILLING",payload:{cardCycleStartDay:Math.min(28,Math.max(1,Number(e.target.value)||1))}})}/></label><label className="text-xs font-medium text-slate-600">Payment due day<input className="field mt-1" type="number" min="1" max="28" value={state.settings.cardPaymentDueDay || 10} onChange={(e) => dispatch({type:"SET_CARD_BILLING",payload:{cardPaymentDueDay:Math.min(28,Math.max(1,Number(e.target.value)||1))}})}/></label><p className="col-span-2 text-xs text-indigo-700">Your statement runs from day {state.settings.cardCycleStartDay || 20} to the day before the next cycle. Payment is due on day {state.settings.cardPaymentDueDay || 10} of the month after the statement closes.</p></div>}</div></section>
        </div>
        <section className="card mt-4 p-4"><div className="mb-3 flex items-center justify-between"><div><h3 className="font-semibold">Recent activity</h3><p className="text-xs text-slate-500">Latest expenses · {cardCycleLabel(month, {}, state.settings)}</p></div><button className="text-sm font-semibold text-indigo-600" onClick={() => setPage("transactions")}>View all</button></div>{monthTx.length ? [...monthTx].sort(sortRecent).slice(0,6).map((t) => <TransactionRow key={t.id} item={t}/>) : <Empty>No transactions for this month yet.</Empty>}</section>
        <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-950"><b>Cash-flow note:</b> monthly cash flow subtracts recorded expenses, paid committee contributions and repayments you made, then adds debt repayments received. Credit-card repayments are excluded from expenses to avoid double-counting purchases.</div>
      </>}
      {state.settings.cardBillingSetupCompleted !== true && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><section role="dialog" aria-modal="true" aria-labelledby="billing-setup-title" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><CalendarDays size={24}/></div><h3 id="billing-setup-title" className="text-xl font-bold text-slate-900">How should we track your card?</h3><p className="mt-2 text-sm leading-6 text-slate-600">Some cards follow the calendar month. Others have their own statement date and payment deadline. Choose what matches your card.</p><div className="mt-5 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4"><p className="font-semibold text-slate-900">My card has a custom billing cycle</p><p className="mt-1 text-sm text-slate-600">Set the statement start day and the payment due day. You can change both later in Quick settings.</p><button className="btn mt-3 w-full" onClick={() => dispatch({type:"SET_CARD_BILLING",payload:{cardBillingMode:"custom",cardCycleStartDay:state.settings.cardCycleStartDay || 20,cardPaymentDueDay:state.settings.cardPaymentDueDay || 10,cardBillingSetupCompleted:true}})}>Set up my card cycle</button></div><div className="mt-3 rounded-2xl border border-slate-200 p-4"><p className="font-semibold text-slate-900">Use calendar months</p><p className="mt-1 text-sm text-slate-600">Track expenses from the 1st to the last day of each month. This is the default.</p><button className="btn-secondary mt-3 w-full" onClick={() => dispatch({type:"SET_CARD_BILLING",payload:{cardBillingMode:"calendar",cardBillingSetupCompleted:true}})}>Continue with calendar months</button></div><button className="mt-3 w-full py-2 text-sm text-slate-500 hover:text-slate-700" onClick={() => dispatch({type:"SET_CARD_BILLING",payload:{cardBillingSetupCompleted:true,cardBillingMode:"calendar"}})}>Skip for now</button></section></div>}
      <footer className="mt-8 text-center text-xs text-slate-400">SpendWise PK · Your records are stored in your private Supabase account. Export a PDF or keep a backup copy.</footer>
    </main>
  </div>;
}
function MonthlyHistory({transactions,incomes,settings,setMonth,setPage}) {
  const monthKeys = [...new Set([
    ...transactions.map((item) => cardCycleKey(item.date, settings)),
    ...incomes.map((item) => item.date?.slice(0,7)),
  ].filter((key) => /^\d{4}-\d{2}$/.test(key)))].sort((a,b) => b.localeCompare(a));
  return <section className="card p-4 sm:p-5">
    <div className="mb-4">
      <h3 className="font-semibold">Your monthly records</h3>
      <p className="mt-1 text-sm text-slate-500">{settings.cardBillingMode === "custom" ? "Card expenses are grouped by your custom statement cycle." : "Expenses are grouped by calendar month by default."} Choose a period to open its transactions and overview.</p>
    </div>
    {monthKeys.length ? <div className="divide-y divide-slate-100">
      {monthKeys.map((key) => {
        const monthTransactions = transactions.filter((item) => cardCycleKey(item.date, settings) === key);
        const expenseTotal = totalSpent(transactions,key,settings);
        const incomeTotal = incomes.filter((item) => item.date?.slice(0,7) === key).reduce((sum,item) => sum + Number(item.amount || 0),0);
        const label = monthTransactions.length ? cardCycleLabel(key, {}, settings) : new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1).toLocaleDateString("en-PK",{month:"long",year:"numeric"});
        return <div key={key} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div><p className="font-semibold">{label}</p><p className="mt-1 text-xs text-slate-500">{monthTransactions.length} transactions · Income {money(incomeTotal)}</p></div>
          <div className="flex items-center gap-3"><div className="text-right"><p className="text-xs text-slate-500">Net expenses</p><p className="font-bold">{money(expenseTotal)}</p></div><button className="btn-secondary !px-3 !py-2" onClick={() => {setMonth(key);setPage("transactions");}}>View month</button></div>
        </div>;
      })}
    </div> : <Empty>No monthly records yet. Add your first transaction and it will appear here.</Empty>}
  </section>;
}
function Metric({title,value,sub,icon,warn,positive}) { return <div className="card metric-card p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between text-slate-500"><span className="text-xs font-medium">{title}</span><span className="rounded-lg bg-slate-100 p-2">{icon}</span></div><p className={`mt-3 text-2xl font-bold tracking-tight ${warn ? "text-rose-600" : positive ? "text-emerald-700" : ""}`}>{value}</p><p className="mt-1 text-xs text-slate-500">{sub}</p></div>; }
function Empty({children}) { return <p className="py-8 text-center text-sm text-slate-400">{children}</p>; }
function TransactionRow({item:t}) { return <div className="flex items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="text-sm font-semibold">{t.merchant}</p><p className="text-xs text-slate-500">{t.date} · {displayTime(t)} · {t.category} · {t.type}</p></div><b className={`text-sm ${t.type === "refund" ? "text-emerald-600" : ""}`}>{t.type === "refund" ? "+" : "−"}{money(Math.abs(signedExpense(t) || t.amount))}</b></div>; }
function Transactions({rows,monthRows,search,setSearch,categoryFilter,setCategoryFilter,dispatch}) {
  const categories = [...new Set([...CATEGORY_TABS.slice(1), ...monthRows.map((t) => t.category).filter(Boolean)])];
  const totalFor = (category) => monthRows.filter((t) => category === "All" || t.category === category).reduce((sum,t) => sum + (t.type === "refund" ? -1 : t.type === "expense" || t.type === "interest" ? 1 : 0) * Number(t.amount || 0), 0);
  const countFor = (category) => monthRows.filter((t) => category === "All" || t.category === category).length;
  return <section className="card p-4">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h3 className="font-semibold">Expense categories</h3><p className="text-xs text-slate-500">Choose a category to see its transactions for the selected month.</p></div><p className="text-sm font-semibold">{money(totalFor(categoryFilter))}</p></div>
    <div className="mb-4 flex gap-2 overflow-x-auto pb-2">{["All",...categories.filter((c) => c !== "All")].map((category) => <button key={category} onClick={() => setCategoryFilter(category)} className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs ${categoryFilter === category ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`}><span className="block font-semibold">{category}</span><span className={categoryFilter === category ? "text-slate-300" : "text-slate-400"}>{countFor(category)} · {money(totalFor(category))}</span></button>)}</div>
    <input className="field mb-3" placeholder="Search merchant, category or note..." value={search} onChange={(e) => setSearch(e.target.value)}/>
    {rows.length ? rows.map((t) => <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="font-semibold">{t.merchant}</p><p className="text-xs text-slate-500">{t.date} · {displayTime(t)} · {t.category} · {t.type}{t.planned ? " · planned" : " · unplanned"}</p>{t.note && <p className="text-xs text-slate-400">{t.note}</p>}</div><div className="flex items-center gap-3"><b>{money(t.amount)}</b><button className="text-sm text-rose-600" onClick={() => {if(confirm("Delete this transaction?")) dispatch({type:"DELETE_TRANSACTION",payload:t.id});}}>Delete</button></div></div>) : <Empty>No matching transactions in this category.</Empty>}
  </section>;
}
