import { promises as fs } from "fs";
import path from "path";
import { kvGetJson, kvSetJson, isKvAvailable } from "@/lib/kv-adapter";
import type {
  ErpData,
  ErpExpense,
  ErpOrder,
  ErpRecurringExpense,
  ErpSettings,
  ErpTodo,
  ErpTodoRecurring,
} from "./types";
import { applyRecurringExpenses, removeFutureRecurringExpenses } from "./recurring";
import { applyTodoRecurring } from "./todo-recurring";
import { applyOrderTodoReminders } from "./order-todo-reminders";
import { applyRecurringExpenseTodos } from "./recurring-todo-reminders";
import {
  type ErpImportMode,
  type ErpImportPayload,
  type ErpImportResult,
  normalizeExpenseForImport,
  normalizeOrderForImport,
} from "./import";
import {
  DEF_EXP_CATS,
  DEF_ORDER_CATS,
  DEF_SALARY_ALLOCATION,
  parseOrderDurum,
} from "./utils";

const DATA_DIR = path.join(process.cwd(), "lib", "data");
const ORDERS_FILE = path.join(DATA_DIR, "erp-orders.json");
const EXPENSES_FILE = path.join(DATA_DIR, "erp-expenses.json");
const SETTINGS_FILE = path.join(DATA_DIR, "erp-settings.json");
const RECURRING_FILE = path.join(DATA_DIR, "erp-recurring.json");
const TODOS_FILE = path.join(DATA_DIR, "erp-todos.json");
const TODO_RECURRING_FILE = path.join(DATA_DIR, "erp-todo-recurring.json");

const KV_ORDERS = "luxury_gallery:erp_orders";
const KV_EXPENSES = "luxury_gallery:erp_expenses";
const KV_SETTINGS = "luxury_gallery:erp_settings";
const KV_RECURRING = "luxury_gallery:erp_recurring";
const KV_TODOS = "luxury_gallery:erp_todos";
const KV_TODO_RECURRING = "luxury_gallery:erp_todo_recurring";
const KV_NEXT_ID = "luxury_gallery:erp_next_id";

function defaultSettings(): ErpSettings {
  return {
    orderCats: [...DEF_ORDER_CATS],
    expCats: [...DEF_EXP_CATS],
    expSubCats: {},
    salaryAllocation: {
      productionNames: [...DEF_SALARY_ALLOCATION.productionNames],
      managementNames: [...DEF_SALARY_ALLOCATION.managementNames],
    },
  };
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function normalizeOrder(raw: unknown): ErpOrder | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "number" ? o.id : Number(o.id);
  if (!Number.isFinite(id)) return null;
  return {
    id,
    ad: String(o.ad ?? ""),
    soyad: String(o.soyad ?? ""),
    tel: String(o.tel ?? ""),
    tarih: String(o.tarih ?? ""),
    bitis: String(o.bitis ?? ""),
    cat: String(o.cat ?? ""),
    tur: String(o.tur ?? "PLX"),
    adet: Number(o.adet) || 1,
    toplam: Number(o.toplam) || 0,
    kapora: Number(o.kapora) || 0,
    tahsilat: Number(o.tahsilat) || 0,
    closedAt: o.closedAt != null && String(o.closedAt).trim() ? String(o.closedAt).trim() : undefined,
    not_icerik: String(o.not_icerik ?? ""),
    bilgi: String(o.bilgi ?? ""),
    adres: String(o.adres ?? ""),
    mapsUrl: String(o.mapsUrl ?? o.maps_konum ?? ""),
    durum: parseOrderDurum(o.durum),
    created_at: typeof o.created_at === "string" ? o.created_at : new Date().toISOString(),
  };
}

function normalizeExpense(raw: unknown): ErpExpense | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const id = typeof e.id === "number" ? e.id : Number(e.id);
  if (!Number.isFinite(id)) return null;
  return {
    id,
    tarih: String(e.tarih ?? ""),
    kat: String(e.kat ?? ""),
    subkat: e.subkat != null ? String(e.subkat) : "",
    acik: String(e.acik ?? ""),
    tutar: Number(e.tutar) || 0,
    fatno: String(e.fatno ?? ""),
    dosya: e.dosya != null ? String(e.dosya) : null,
    dosya_url: e.dosya_url != null ? String(e.dosya_url) : null,
    recurringId: typeof e.recurringId === "number" ? e.recurringId : undefined,
    created_at: typeof e.created_at === "string" ? e.created_at : new Date().toISOString(),
  };
}

function normalizeRecurring(raw: unknown): ErpRecurringExpense | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "number" ? r.id : Number(r.id);
  if (!Number.isFinite(id)) return null;
  const freq = r.freq === "weekly" ? "weekly" : "monthly";
  return {
    id,
    kat: String(r.kat ?? ""),
    subkat: r.subkat != null ? String(r.subkat) : "",
    acik: String(r.acik ?? ""),
    tutar: Number(r.tutar) || 0,
    freq,
    startDate: String(r.startDate ?? ""),
    endDate: String(r.endDate ?? ""),
    active: r.active !== false,
    created_at: typeof r.created_at === "string" ? r.created_at : new Date().toISOString(),
  };
}

function normalizeTodo(raw: unknown): ErpTodo | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const id = typeof t.id === "number" ? t.id : Number(t.id);
  if (!Number.isFinite(id)) return null;
  const title = String(t.title ?? "").trim();
  if (!title) return null;
  const status = t.status === "biten" ? "biten" : "bekleyen";
  return {
    id,
    title,
    note: String(t.note ?? ""),
    status,
    sortOrder: Number.isFinite(Number(t.sortOrder)) ? Number(t.sortOrder) : id,
    createdAt:
      typeof t.createdAt === "string"
        ? t.createdAt
        : typeof t.created_at === "string"
          ? t.created_at
          : new Date().toISOString(),
    completedAt:
      typeof t.completedAt === "string"
        ? t.completedAt
        : status === "biten"
          ? new Date().toISOString()
          : undefined,
    recurringId: typeof t.recurringId === "number" ? t.recurringId : undefined,
    periodKey: typeof t.periodKey === "string" ? t.periodKey : undefined,
    dueDate: typeof t.dueDate === "string" ? t.dueDate : undefined,
  };
}

function normalizeTodoRecurring(raw: unknown): ErpTodoRecurring | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "number" ? r.id : Number(r.id);
  if (!Number.isFinite(id)) return null;
  const title = String(r.title ?? "").trim();
  if (!title) return null;
  const freq = r.freq === "weekly" ? "weekly" : "monthly";
  const dayOfWeek =
    r.dayOfWeek !== undefined && r.dayOfWeek !== ""
      ? Math.min(6, Math.max(0, Number(r.dayOfWeek)))
      : undefined;
  const dayOfMonth =
    r.dayOfMonth !== undefined && r.dayOfMonth !== ""
      ? Math.min(31, Math.max(1, Number(r.dayOfMonth)))
      : undefined;
  return {
    id,
    title,
    note: String(r.note ?? ""),
    active: r.active !== false,
    freq,
    dayOfWeek: freq === "weekly" ? (dayOfWeek ?? 5) : undefined,
    dayOfMonth: freq === "monthly" ? (dayOfMonth ?? 1) : undefined,
    startDate: String(r.startDate ?? ""),
    endDate: r.endDate ? String(r.endDate) : undefined,
    createdAt:
      typeof r.createdAt === "string"
        ? r.createdAt
        : typeof r.created_at === "string"
          ? r.created_at
          : new Date().toISOString(),
  };
}

function normalizeSettings(raw: unknown): ErpSettings {
  if (!raw || typeof raw !== "object") return defaultSettings();
  const s = raw as Record<string, unknown>;
  const orderCats = Array.isArray(s.orderCats)
    ? s.orderCats.map(String).filter(Boolean)
    : [...DEF_ORDER_CATS];
  const expCats = Array.isArray(s.expCats)
    ? s.expCats.map(String).filter(Boolean)
    : [...DEF_EXP_CATS];
  const expSubCats =
    s.expSubCats && typeof s.expSubCats === "object" && !Array.isArray(s.expSubCats)
      ? Object.fromEntries(
          Object.entries(s.expSubCats as Record<string, unknown>).map(([k, v]) => [
            String(k),
            Array.isArray(v) ? v.map(String).filter(Boolean) : [],
          ])
        )
      : {};
  const rawAlloc =
    s.salaryAllocation && typeof s.salaryAllocation === "object"
      ? (s.salaryAllocation as Record<string, unknown>)
      : null;
  const productionNames = Array.isArray(rawAlloc?.productionNames)
    ? rawAlloc!.productionNames.map(String).map((x) => x.trim()).filter(Boolean)
    : [...DEF_SALARY_ALLOCATION.productionNames];
  const managementNames = Array.isArray(rawAlloc?.managementNames)
    ? rawAlloc!.managementNames.map(String).map((x) => x.trim()).filter(Boolean)
    : [...DEF_SALARY_ALLOCATION.managementNames];
  return {
    orderCats: orderCats.length ? orderCats : [...DEF_ORDER_CATS],
    expCats: expCats.length ? expCats : [...DEF_EXP_CATS],
    expSubCats,
    salaryAllocation: { productionNames, managementNames },
    muhMultiplier: normalizeMuhMultiplier(s.muhMultiplier),
  };
}

export const DEFAULT_MUH_MULTIPLIER = 1.5;

export function normalizeMuhMultiplier(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MUH_MULTIPLIER;
  return Math.min(100, Math.round(n * 10000) / 10000);
}

/** Yansıma (/muh): sipariş gelir alanlarını katsayıyla çarpar; kaynak veriye dokunmaz. */
export function applyMuhMirror(data: ErpData): ErpData {
  const k = normalizeMuhMultiplier(data.settings.muhMultiplier);
  const mul = (v: number) => Math.round(v * k * 100) / 100;
  return {
    ...data,
    orders: data.orders.map((o) => ({
      ...o,
      toplam: mul(o.toplam),
      kapora: mul(o.kapora),
      tahsilat: mul(o.tahsilat),
    })),
  };
}

async function readOrders(): Promise<ErpOrder[]> {
  const kv = await kvGetJson<ErpOrder[]>(KV_ORDERS);
  if (Array.isArray(kv)) {
    return kv.map(normalizeOrder).filter((x): x is ErpOrder => x !== null);
  }
  const file = await readJsonFile<unknown[]>(ORDERS_FILE, []);
  const list = file.map(normalizeOrder).filter((x): x is ErpOrder => x !== null);
  if (await isKvAvailable()) await kvSetJson(KV_ORDERS, list);
  return list;
}

async function writeOrders(orders: ErpOrder[]): Promise<void> {
  if (await isKvAvailable()) {
    await kvSetJson(KV_ORDERS, orders);
    return;
  }
  await writeJsonFile(ORDERS_FILE, orders);
}

async function readExpenses(): Promise<ErpExpense[]> {
  const kv = await kvGetJson<ErpExpense[]>(KV_EXPENSES);
  if (Array.isArray(kv)) {
    return kv.map(normalizeExpense).filter((x): x is ErpExpense => x !== null);
  }
  const file = await readJsonFile<unknown[]>(EXPENSES_FILE, []);
  const list = file.map(normalizeExpense).filter((x): x is ErpExpense => x !== null);
  if (await isKvAvailable()) await kvSetJson(KV_EXPENSES, list);
  return list;
}

async function writeExpenses(expenses: ErpExpense[]): Promise<void> {
  if (await isKvAvailable()) {
    await kvSetJson(KV_EXPENSES, expenses);
    return;
  }
  await writeJsonFile(EXPENSES_FILE, expenses);
}

async function readSettings(): Promise<ErpSettings> {
  const kv = await kvGetJson<ErpSettings>(KV_SETTINGS);
  if (kv && typeof kv === "object") return normalizeSettings(kv);
  const file = await readJsonFile<unknown>(SETTINGS_FILE, null);
  const settings = normalizeSettings(file);
  if (await isKvAvailable()) await kvSetJson(KV_SETTINGS, settings);
  return settings;
}

async function writeSettings(settings: ErpSettings): Promise<void> {
  const normalized = normalizeSettings(settings);
  if (await isKvAvailable()) {
    await kvSetJson(KV_SETTINGS, normalized);
    return;
  }
  await writeJsonFile(SETTINGS_FILE, normalized);
}

async function nextId(): Promise<number> {
  const kvNext = await kvGetJson<number>(KV_NEXT_ID);
  let current = typeof kvNext === "number" && kvNext > 0 ? kvNext : 0;
  if (!current) {
    const [orders, expenses, todos, todoRules] = await Promise.all([
      readOrders(),
      readExpenses(),
      readTodosRaw(),
      readTodoRecurring(),
    ]);
    const maxOrder = orders.reduce((m, o) => Math.max(m, o.id), 0);
    const maxExp = expenses.reduce((m, e) => Math.max(m, e.id), 0);
    const maxTodo = todos.reduce((m, t) => Math.max(m, t.id), 0);
    const maxTodoRule = todoRules.reduce((m, r) => Math.max(m, r.id), 0);
    current = Math.max(maxOrder, maxExp, maxTodo, maxTodoRule, 0);
  }
  const id = current + 1;
  if (await isKvAvailable()) await kvSetJson(KV_NEXT_ID, id);
  return id;
}

async function readTodosRaw(): Promise<ErpTodo[]> {
  const kv = await kvGetJson<ErpTodo[]>(KV_TODOS);
  if (Array.isArray(kv)) {
    return kv.map(normalizeTodo).filter((x): x is ErpTodo => x !== null);
  }
  const file = await readJsonFile<unknown[]>(TODOS_FILE, []);
  const list = file.map(normalizeTodo).filter((x): x is ErpTodo => x !== null);
  if (await isKvAvailable()) await kvSetJson(KV_TODOS, list);
  return list;
}

async function writeTodos(todos: ErpTodo[]): Promise<void> {
  if (await isKvAvailable()) {
    await kvSetJson(KV_TODOS, todos);
    return;
  }
  await writeJsonFile(TODOS_FILE, todos);
}

async function readTodoRecurring(): Promise<ErpTodoRecurring[]> {
  const kv = await kvGetJson<ErpTodoRecurring[]>(KV_TODO_RECURRING);
  if (Array.isArray(kv)) {
    return kv.map(normalizeTodoRecurring).filter((x): x is ErpTodoRecurring => x !== null);
  }
  const file = await readJsonFile<unknown[]>(TODO_RECURRING_FILE, []);
  const list = file.map(normalizeTodoRecurring).filter((x): x is ErpTodoRecurring => x !== null);
  if (await isKvAvailable()) await kvSetJson(KV_TODO_RECURRING, list);
  return list;
}

async function writeTodoRecurring(rules: ErpTodoRecurring[]): Promise<void> {
  if (await isKvAvailable()) {
    await kvSetJson(KV_TODO_RECURRING, rules);
    return;
  }
  await writeJsonFile(TODO_RECURRING_FILE, rules);
}

async function syncTodoRecurring(todos: ErpTodo[]): Promise<ErpTodo[]> {
  const rules = await readTodoRecurring();
  let cursor = 0;
  const peekMax =
    todos.reduce((m, t) => Math.max(m, t.id), 0) +
    rules.reduce((m, r) => Math.max(m, r.id), 0);
  const kvNext = await kvGetJson<number>(KV_NEXT_ID);
  cursor = typeof kvNext === "number" && kvNext > 0 ? kvNext : peekMax;
  let idSeq = cursor;
  const result = applyTodoRecurring(todos, rules, () => {
    cursor += 1;
    idSeq = cursor;
    return cursor;
  });
  if (result.created > 0) {
    await writeTodos(result.todos);
    if (await isKvAvailable()) await kvSetJson(KV_NEXT_ID, idSeq);
  }
  return result.todos;
}

async function syncOrderTodoReminders(
  todos: ErpTodo[],
  orders: ErpOrder[]
): Promise<ErpTodo[]> {
  let cursor = 0;
  const peekMax =
    todos.reduce((m, t) => Math.max(m, t.id), 0) +
    orders.reduce((m, o) => Math.max(m, o.id), 0);
  const kvNext = await kvGetJson<number>(KV_NEXT_ID);
  cursor = typeof kvNext === "number" && kvNext > 0 ? kvNext : peekMax;
  let idSeq = cursor;
  const result = applyOrderTodoReminders(todos, orders, () => {
    cursor += 1;
    idSeq = cursor;
    return cursor;
  });
  if (result.created > 0) {
    await writeTodos(result.todos);
    if (await isKvAvailable()) await kvSetJson(KV_NEXT_ID, idSeq);
  }
  return result.todos;
}

async function syncRecurringExpenseTodos(
  todos: ErpTodo[],
  rules: ErpRecurringExpense[]
): Promise<ErpTodo[]> {
  let cursor = 0;
  const peekMax =
    todos.reduce((m, t) => Math.max(m, t.id), 0) +
    rules.reduce((m, r) => Math.max(m, r.id), 0);
  const kvNext = await kvGetJson<number>(KV_NEXT_ID);
  cursor = typeof kvNext === "number" && kvNext > 0 ? kvNext : peekMax;
  let idSeq = cursor;
  const result = applyRecurringExpenseTodos(todos, rules, () => {
    cursor += 1;
    idSeq = cursor;
    return cursor;
  });
  if (result.created > 0) {
    await writeTodos(result.todos);
    if (await isKvAvailable()) await kvSetJson(KV_NEXT_ID, idSeq);
  }
  return result.todos;
}

async function readRecurring(): Promise<ErpRecurringExpense[]> {
  const kv = await kvGetJson<ErpRecurringExpense[]>(KV_RECURRING);
  if (Array.isArray(kv)) {
    return kv.map(normalizeRecurring).filter((x): x is ErpRecurringExpense => x !== null);
  }
  const file = await readJsonFile<unknown[]>(RECURRING_FILE, []);
  const list = file.map(normalizeRecurring).filter((x): x is ErpRecurringExpense => x !== null);
  if (await isKvAvailable()) await kvSetJson(KV_RECURRING, list);
  return list;
}

async function writeRecurring(rules: ErpRecurringExpense[]): Promise<void> {
  if (await isKvAvailable()) {
    await kvSetJson(KV_RECURRING, rules);
    return;
  }
  await writeJsonFile(RECURRING_FILE, rules);
}

async function syncRecurringExpenses(expenses: ErpExpense[]): Promise<ErpExpense[]> {
  const rules = await readRecurring();
  const { expenses: withoutFuture, removed } = removeFutureRecurringExpenses(expenses, rules);
  let idSeq = 0;
  const peekMax =
    withoutFuture.reduce((m, e) => Math.max(m, e.id), 0) +
    rules.reduce((m, r) => Math.max(m, r.id), 0);
  const kvNext = await kvGetJson<number>(KV_NEXT_ID);
  let cursor =
    typeof kvNext === "number" && kvNext > 0 ? kvNext : peekMax;
  const result = applyRecurringExpenses(withoutFuture, rules, () => {
    cursor += 1;
    idSeq = cursor;
    return cursor;
  });
  if (result.created > 0 || removed > 0) {
    await writeExpenses(result.expenses);
    if (await isKvAvailable()) await kvSetJson(KV_NEXT_ID, idSeq);
  }
  return result.expenses;
}

export async function readErpData(): Promise<ErpData> {
  const [orders, rawExpenses, settings, recurringExpenses, rawTodos, recurringTodos] =
    await Promise.all([
      readOrders(),
      readExpenses(),
      readSettings(),
      readRecurring(),
      readTodosRaw(),
      readTodoRecurring(),
    ]);
  const expenses = await syncRecurringExpenses(rawExpenses);
  let todos = await syncTodoRecurring(rawTodos);
  todos = await syncRecurringExpenseTodos(todos, recurringExpenses);
  todos = await syncOrderTodoReminders(todos, orders);
  orders.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  expenses.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  todos.sort((a, b) => {
    if (a.status !== b.status) return a.status === "bekleyen" ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return { orders, expenses, settings, recurringExpenses, todos, recurringTodos };
}

export async function createOrder(
  input: Omit<ErpOrder, "id" | "created_at" | "durum"> & { durum?: ErpOrder["durum"] }
): Promise<ErpOrder> {
  const orders = await readOrders();
  const order: ErpOrder = {
    ...input,
    id: await nextId(),
    durum: input.durum ?? "bekleyen",
    created_at: new Date().toISOString(),
  };
  orders.unshift(order);
  await writeOrders(orders);
  return order;
}

export async function updateOrder(
  id: number,
  patch: Partial<Omit<ErpOrder, "id" | "created_at">>
): Promise<ErpOrder | null> {
  const orders = await readOrders();
  const idx = orders.findIndex((o) => o.id === id);
  if (idx < 0) return null;
  orders[idx] = { ...orders[idx], ...patch };
  await writeOrders(orders);
  return orders[idx];
}

export async function deleteOrder(id: number): Promise<boolean> {
  const orders = await readOrders();
  const next = orders.filter((o) => o.id !== id);
  if (next.length === orders.length) return false;
  await writeOrders(next);
  return true;
}

export async function createExpense(
  input: Omit<ErpExpense, "id" | "created_at">
): Promise<ErpExpense> {
  const expenses = await readExpenses();
  const expense: ErpExpense = {
    ...input,
    id: await nextId(),
    created_at: new Date().toISOString(),
  };
  expenses.unshift(expense);
  await writeExpenses(expenses);
  return expense;
}

export async function updateExpense(
  id: number,
  patch: Partial<Omit<ErpExpense, "id" | "created_at">>
): Promise<ErpExpense | null> {
  const expenses = await readExpenses();
  const idx = expenses.findIndex((e) => e.id === id);
  if (idx < 0) return null;
  expenses[idx] = { ...expenses[idx], ...patch };
  await writeExpenses(expenses);
  return expenses[idx];
}

export async function deleteExpense(id: number): Promise<boolean> {
  const expenses = await readExpenses();
  const next = expenses.filter((e) => e.id !== id);
  if (next.length === expenses.length) return false;
  await writeExpenses(next);
  return true;
}

export async function deleteExpensesBulk(ids: number[]): Promise<number> {
  const idSet = new Set(ids.filter((id) => Number.isFinite(id)));
  if (!idSet.size) return 0;
  const expenses = await readExpenses();
  const next = expenses.filter((e) => !idSet.has(e.id));
  const removed = expenses.length - next.length;
  if (removed > 0) await writeExpenses(next);
  return removed;
}

export async function createRecurringExpense(
  input: Omit<ErpRecurringExpense, "id" | "created_at" | "active"> & { active?: boolean }
): Promise<ErpRecurringExpense> {
  const rules = await readRecurring();
  const rule: ErpRecurringExpense = {
    ...input,
    active: input.active !== false,
    id: await nextId(),
    created_at: new Date().toISOString(),
  };
  rules.unshift(rule);
  await writeRecurring(rules);
  await syncRecurringExpenses(await readExpenses());
  return rule;
}

export async function updateRecurringExpense(
  id: number,
  patch: Partial<Omit<ErpRecurringExpense, "id" | "created_at">>
): Promise<ErpRecurringExpense | null> {
  const rules = await readRecurring();
  const idx = rules.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  rules[idx] = { ...rules[idx], ...patch };
  await writeRecurring(rules);
  await syncRecurringExpenses(await readExpenses());
  return rules[idx];
}

export async function deleteRecurringExpense(id: number): Promise<boolean> {
  const rules = await readRecurring();
  const next = rules.filter((r) => r.id !== id);
  if (next.length === rules.length) return false;
  await writeRecurring(next);
  return true;
}

export async function createTodo(
  input: Omit<ErpTodo, "id" | "createdAt" | "status" | "sortOrder"> & {
    status?: ErpTodo["status"];
    sortOrder?: number;
  }
): Promise<ErpTodo> {
  const todos = await readTodosRaw();
  const pendingSort = todos
    .filter((t) => t.status === "bekleyen")
    .map((t) => t.sortOrder);
  const minSort = pendingSort.length ? Math.min(...pendingSort) : 0;
  const todo: ErpTodo = {
    title: input.title,
    note: input.note ?? "",
    recurringId: input.recurringId,
    periodKey: input.periodKey,
    dueDate: input.dueDate,
    completedAt: input.completedAt,
    id: await nextId(),
    status: input.status ?? "bekleyen",
    sortOrder: input.sortOrder ?? minSort - 1,
    createdAt: new Date().toISOString(),
  };
  todos.unshift(todo);
  await writeTodos(todos);
  return todo;
}

export async function updateTodo(
  id: number,
  patch: Partial<Omit<ErpTodo, "id" | "createdAt">>
): Promise<ErpTodo | null> {
  const todos = await readTodosRaw();
  const idx = todos.findIndex((t) => t.id === id);
  if (idx < 0) return null;
  const next: ErpTodo = { ...todos[idx], ...patch };
  if (patch.status === "bekleyen" || ("completedAt" in patch && patch.completedAt == null)) {
    delete next.completedAt;
  }
  todos[idx] = next;
  await writeTodos(todos);
  return todos[idx];
}

export async function deleteTodo(id: number): Promise<boolean> {
  const todos = await readTodosRaw();
  const next = todos.filter((t) => t.id !== id);
  if (next.length === todos.length) return false;
  await writeTodos(next);
  return true;
}

export async function reorderTodo(
  id: number,
  direction: "up" | "down"
): Promise<ErpTodo[] | null> {
  const todos = await readTodosRaw();
  const pending = todos
    .filter((t) => t.status === "bekleyen")
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const idx = pending.findIndex((t) => t.id === id);
  if (idx < 0) return null;
  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= pending.length) return todos;

  const a = pending[idx];
  const b = pending[swapWith];
  const orderA = a.sortOrder;
  const orderB = b.sortOrder;
  const map = new Map(todos.map((t) => [t.id, { ...t }]));
  const ta = map.get(a.id)!;
  const tb = map.get(b.id)!;
  if (orderA === orderB) {
    ta.sortOrder = direction === "up" ? orderA - 1 : orderA + 1;
  } else {
    ta.sortOrder = orderB;
    tb.sortOrder = orderA;
  }
  const next = Array.from(map.values());
  await writeTodos(next);
  return next;
}

export async function createTodoRecurring(
  input: Omit<ErpTodoRecurring, "id" | "createdAt" | "active"> & { active?: boolean }
): Promise<ErpTodoRecurring> {
  const rules = await readTodoRecurring();
  const rule: ErpTodoRecurring = {
    ...input,
    active: input.active !== false,
    id: await nextId(),
    createdAt: new Date().toISOString(),
  };
  rules.unshift(rule);
  await writeTodoRecurring(rules);
  await syncTodoRecurring(await readTodosRaw());
  return rule;
}

export async function updateTodoRecurring(
  id: number,
  patch: Partial<Omit<ErpTodoRecurring, "id" | "createdAt">>
): Promise<ErpTodoRecurring | null> {
  const rules = await readTodoRecurring();
  const idx = rules.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  rules[idx] = { ...rules[idx], ...patch };
  await writeTodoRecurring(rules);
  await syncTodoRecurring(await readTodosRaw());
  return rules[idx];
}

export async function deleteTodoRecurring(id: number): Promise<boolean> {
  const rules = await readTodoRecurring();
  const next = rules.filter((r) => r.id !== id);
  if (next.length === rules.length) return false;
  await writeTodoRecurring(next);
  return true;
}

export async function saveErpSettings(settings: ErpSettings): Promise<ErpSettings> {
  const normalized = normalizeSettings(settings);
  await writeSettings(normalized);
  return normalized;
}

async function persistNextId(maxId: number): Promise<void> {
  if (maxId > 0 && (await isKvAvailable())) {
    await kvSetJson(KV_NEXT_ID, maxId);
  }
}

function prepareOrders(raw: unknown[], startId: number): { items: ErpOrder[]; skipped: number } {
  let autoId = startId;
  const items: ErpOrder[] = [];
  let skipped = 0;
  for (const row of raw) {
    autoId++;
    const o = normalizeOrderForImport(row, autoId);
    if (!o) {
      skipped++;
      continue;
    }
    autoId = Math.max(autoId, o.id);
    items.push(o);
  }
  return { items, skipped };
}

function prepareExpenses(raw: unknown[], startId: number): { items: ErpExpense[]; skipped: number } {
  let autoId = startId;
  const items: ErpExpense[] = [];
  let skipped = 0;
  for (const row of raw) {
    autoId++;
    const e = normalizeExpenseForImport(row, autoId);
    if (!e) {
      skipped++;
      continue;
    }
    autoId = Math.max(autoId, e.id);
    items.push(e);
  }
  return { items, skipped };
}

function mergeById<T extends { id: number }>(
  existing: T[],
  incoming: T[],
  mode: ErpImportMode
): { list: T[]; added: number; updated: number } {
  if (mode === "replace") {
    return { list: incoming, added: incoming.length, updated: 0 };
  }
  const map = new Map(existing.map((x) => [x.id, x]));
  let added = 0;
  let updated = 0;
  for (const row of incoming) {
    if (map.has(row.id)) {
      map.set(row.id, row);
      updated++;
    } else {
      map.set(row.id, row);
      added++;
    }
  }
  return { list: Array.from(map.values()), added, updated };
}

export async function importErpData(
  payload: ErpImportPayload,
  mode: ErpImportMode
): Promise<ErpImportResult> {
  const [curOrders, curExpenses, curSettings] = await Promise.all([
    readOrders(),
    readExpenses(),
    readSettings(),
  ]);

  const maxId = Math.max(
    curOrders.reduce((m, o) => Math.max(m, o.id), 0),
    curExpenses.reduce((m, e) => Math.max(m, e.id), 0),
    0
  );

  const result: ErpImportResult = {
    orders: { added: 0, updated: 0, skipped: 0 },
    expenses: { added: 0, updated: 0, skipped: 0 },
    settingsUpdated: false,
  };

  let runningMax = maxId;
  if (payload.orders?.length) {
    const { items, skipped } = prepareOrders(payload.orders, runningMax);
    result.orders.skipped = skipped;
    const merged = mergeById(mode === "replace" ? [] : curOrders, items, mode);
    result.orders.added = merged.added;
    result.orders.updated = merged.updated;
    await writeOrders(merged.list);
    runningMax = merged.list.reduce((m, o) => Math.max(m, o.id), runningMax);
  }

  if (payload.expenses?.length) {
    const { items, skipped } = prepareExpenses(payload.expenses, runningMax);
    result.expenses.skipped = skipped;
    const merged = mergeById(
      mode === "replace" ? [] : curExpenses,
      items,
      mode
    );
    result.expenses.added = merged.added;
    result.expenses.updated = merged.updated;
    await writeExpenses(merged.list);
  }

  if (payload.settings) {
    const s = payload.settings;
    if (s && typeof s === "object") {
      const incoming = s as Record<string, unknown>;
      const orderCats = Array.isArray(incoming.orderCats)
        ? incoming.orderCats.map(String).filter(Boolean)
        : curSettings.orderCats;
      const expCats = Array.isArray(incoming.expCats)
        ? incoming.expCats.map(String).filter(Boolean)
        : curSettings.expCats;
      await saveErpSettings({ ...curSettings, orderCats, expCats });
      result.settingsUpdated = true;
    }
  }

  const final = await readErpData();
  const finalMax = Math.max(
    final.orders.reduce((m, o) => Math.max(m, o.id), 0),
    final.expenses.reduce((m, e) => Math.max(m, e.id), 0),
    0
  );
  await persistNextId(finalMax);

  return result;
}
