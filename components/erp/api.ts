import { adminFetch as rawAdminFetch, getAdminAuthHeaders } from "@/lib/admin-auth-client";
import type { ErpImportMode, ErpImportResult } from "@/lib/erp/import";
import type {
  ErpData,
  ErpExpense,
  ErpOrder,
  ErpRecurringExpense,
  ErpSettings,
  ErpTodo,
  ErpTodoRecurring,
} from "@/lib/erp/types";
import type { ErpEmailSettings, ErpEmailSectionKey } from "@/lib/erp/email-types";
import type { ErpLabelSettings } from "@/lib/erp/label-types";

let erpReadOnly = false;

/** /muh yansıma ekranı: yazma isteklerini engeller (çarpılmış veri kaydedilmesin). */
export function setErpReadOnly(value: boolean): void {
  erpReadOnly = value;
}

const adminFetch: typeof rawAdminFetch = (input, init) => {
  const method = String(init?.method ?? "GET").toUpperCase();
  if (erpReadOnly && method !== "GET" && method !== "HEAD") {
    return Promise.reject(new Error("Yansıma ekranı salt okunur — değişiklik yapılamaz."));
  }
  return rawAdminFetch(input, init);
};

function headers(json = true): HeadersInit {
  const h: Record<string, string> = { ...getAdminAuthHeaders() };
  if (json) h["Content-Type"] = "application/json";
  return h;
}

export async function fetchErpData(options?: { mirror?: boolean }): Promise<ErpData> {
  const res = await adminFetch(
    options?.mirror ? "/api/admin/erp?mirror=1" : "/api/admin/erp",
    { headers: headers() }
  );
  if (!res.ok) throw new Error("Veriler yüklenemedi");
  return res.json();
}

export async function createErpOrder(payload: Record<string, unknown>): Promise<ErpOrder> {
  const res = await adminFetch("/api/admin/erp/orders", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kayıt başarısız");
  return json.order;
}

export async function updateErpOrder(
  id: number,
  payload: Record<string, unknown>
): Promise<ErpOrder> {
  const res = await adminFetch(`/api/admin/erp/orders/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json.order;
}

export async function toggleErpOrderDone(id: number): Promise<ErpOrder> {
  return updateErpOrder(id, { toggleDone: true });
}

export async function deleteErpOrder(id: number): Promise<void> {
  const res = await adminFetch(`/api/admin/erp/orders/${id}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error ?? "Silinemedi");
  }
}

export async function createErpExpense(form: FormData): Promise<ErpExpense> {
  const res = await adminFetch("/api/admin/erp/expenses", {
    method: "POST",
    headers: getAdminAuthHeaders(),
    body: form,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kayıt başarısız");
  return json.expense;
}

export async function deleteErpExpense(id: number): Promise<void> {
  const res = await adminFetch(`/api/admin/erp/expenses/${id}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error ?? "Silinemedi");
  }
}

export async function deleteErpExpensesBulk(ids: number[]): Promise<number> {
  const res = await adminFetch("/api/admin/erp/expenses/bulk-delete", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ ids }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Toplu silme başarısız");
  return Number(json.removed) || 0;
}

export async function updateErpExpense(
  id: number,
  body: Record<string, unknown> | FormData
): Promise<ErpExpense> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await adminFetch(`/api/admin/erp/expenses/${id}`, {
    method: "PATCH",
    headers: isForm ? getAdminAuthHeaders() : headers(),
    body: isForm ? body : JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json.expense;
}

export async function importErpJson(
  options: { mode: ErpImportMode; json?: string; files?: File[] }
): Promise<{ result: ErpImportResult; data: ErpData }> {
  const form = new FormData();
  form.set("mode", options.mode);
  if (options.json?.trim()) form.set("json", options.json.trim());
  for (const file of options.files ?? []) {
    form.append("files", file);
  }

  const res = await adminFetch("/api/admin/erp/import", {
    method: "POST",
    headers: getAdminAuthHeaders(),
    body: form,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error ?? "İçe aktarma başarısız");
  return body;
}

export async function saveErpSettings(settings: ErpSettings): Promise<ErpSettings> {
  const res = await adminFetch("/api/admin/erp/settings", {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify(settings),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Ayarlar kaydedilemedi");
  return json.settings;
}

export async function createErpRecurring(
  payload: Record<string, unknown>
): Promise<{ rule: ErpRecurringExpense; expenses: ErpExpense[] }> {
  const res = await adminFetch("/api/admin/erp/recurring", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kayıt başarısız");
  return json;
}

export async function deleteErpRecurring(id: number): Promise<void> {
  const res = await adminFetch(`/api/admin/erp/recurring/${id}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error ?? "Silinemedi");
  }
}

export async function updateErpRecurring(
  id: number,
  payload: Record<string, unknown>
): Promise<{ rule: ErpRecurringExpense; expenses: ErpExpense[] }> {
  const res = await adminFetch(`/api/admin/erp/recurring/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json;
}

export async function toggleErpRecurringActive(
  id: number,
  active: boolean
): Promise<{ rule: ErpRecurringExpense; expenses: ErpExpense[] }> {
  const res = await adminFetch(`/api/admin/erp/recurring/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify({ active }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json;
}

export async function fetchErpEmailSettings(): Promise<{
  settings: ErpEmailSettings;
  smtpConfigured: boolean;
  smtpHint: string;
  sectionLabels: Record<ErpEmailSectionKey, string>;
  dailySectionKeys: ErpEmailSectionKey[];
}> {
  const res = await adminFetch("/api/admin/erp/email-settings", {
    headers: headers(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Yüklenemedi");
  return json;
}

export async function saveErpEmailSettings(
  settings: Partial<ErpEmailSettings>
): Promise<ErpEmailSettings> {
  const res = await adminFetch("/api/admin/erp/email-settings", {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify(settings),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kaydedilemedi");
  return json.settings;
}

export async function sendErpEmailTest(
  kind: "daily" | "monthly" | "weekly",
  toEmail?: string
): Promise<void> {
  const res = await adminFetch("/api/admin/erp/email-test", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ kind, toEmail }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Test maili gönderilemedi");
}

export async function fetchErpLabelSettings(): Promise<{
  settings: ErpLabelSettings;
  fieldLabels: Record<string, string>;
  fieldOrder: string[];
}> {
  const res = await adminFetch("/api/admin/erp/label-settings", {
    headers: headers(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Etiket ayarları yüklenemedi");
  return json;
}

export async function saveErpLabelSettings(
  settings: ErpLabelSettings
): Promise<ErpLabelSettings> {
  const res = await adminFetch("/api/admin/erp/label-settings", {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify(settings),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Etiket ayarları kaydedilemedi");
  return json.settings;
}

export async function createErpTodo(payload: {
  title: string;
  note?: string;
}): Promise<{ todo: ErpTodo; todos: ErpTodo[] }> {
  const res = await adminFetch("/api/admin/erp/todos", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kayıt başarısız");
  return json;
}

export async function updateErpTodo(
  id: number,
  payload: Record<string, unknown>
): Promise<{ todo: ErpTodo; todos: ErpTodo[] }> {
  const res = await adminFetch(`/api/admin/erp/todos/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json;
}

export async function toggleErpTodoDone(
  id: number
): Promise<{ todo: ErpTodo; todos: ErpTodo[] }> {
  return updateErpTodo(id, { toggleDone: true });
}

export async function reorderErpTodo(
  id: number,
  direction: "up" | "down"
): Promise<{ todos: ErpTodo[] }> {
  const res = await adminFetch(`/api/admin/erp/todos/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify({ reorder: direction }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Sıralama başarısız");
  return json;
}

export async function deleteErpTodo(id: number): Promise<void> {
  const res = await adminFetch(`/api/admin/erp/todos/${id}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error ?? "Silinemedi");
  }
}

export async function createErpTodoRecurring(payload: Record<string, unknown>): Promise<{
  rule: ErpTodoRecurring;
  todos: ErpTodo[];
  recurringTodos: ErpTodoRecurring[];
}> {
  const res = await adminFetch("/api/admin/erp/todo-recurring", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Kayıt başarısız");
  return json;
}

export async function updateErpTodoRecurring(
  id: number,
  payload: Record<string, unknown>
): Promise<{
  rule: ErpTodoRecurring;
  todos: ErpTodo[];
  recurringTodos: ErpTodoRecurring[];
}> {
  const res = await adminFetch(`/api/admin/erp/todo-recurring/${id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? "Güncelleme başarısız");
  return json;
}

export async function deleteErpTodoRecurring(id: number): Promise<void> {
  const res = await adminFetch(`/api/admin/erp/todo-recurring/${id}`, {
    method: "DELETE",
    headers: headers(),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error ?? "Silinemedi");
  }
}
