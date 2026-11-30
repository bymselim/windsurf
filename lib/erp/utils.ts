import type { ErpExpense, ErpOrder } from "./types";

export const DEF_ORDER_CATS = [
  "Tablo",
  "Portre",
  "Ayna",
  "Dekor Panel",
  "Harf / Logo",
  "Özel Tasarım",
  "Diğer",
];

export const DEF_EXP_CATS = [
  "Hammadde",
  "Kargo / Nakliye",
  "Ekipman",
  "Personel / Maaş",
  "Kira",
  "Elektrik / Su / Gaz",
  "Reklam / Pazarlama",
  "Yazılım / Abonelik",
  "Diğer",
];

/** Varsayılan maaş ayrımı (düzenlenebilir — Tanımlamalar). */
export const DEF_SALARY_ALLOCATION = {
  productionNames: ["Muhsin", "Muhammed"],
  managementNames: ["Eda", "Elif"],
} as const;

const HOLIDAYS = ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"];

export function isWorkday(d: Date): boolean {
  const day = d.getDay();
  if (day === 0 || day === 6) return false;
  const k =
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0");
  return !HOLIDAYS.includes(k);
}

export function addWorkdays(start: string, n: number): Date {
  const d = new Date(start + "T00:00:00");
  let c = 0;
  while (c < n) {
    d.setDate(d.getDate() + 1);
    if (isWorkday(d)) c++;
  }
  return d;
}

export function fmtDate(s: string | null | undefined): string {
  if (!s) return "—";
  return new Date(s + "T00:00:00").toLocaleDateString("tr-TR");
}

export function fmtM(n: number | string | null | undefined): string {
  return "₺" + Math.round(Number(n) || 0).toLocaleString("tr-TR");
}

/** Dashboard: bin TL (son üç sıfır atılmış). */
export function fmtMK(n: number | string | null | undefined): string {
  return "₺" + Math.round((Number(n) || 0) / 1000).toLocaleString("tr-TR");
}

export function fmtPct(n: number): string {
  return Math.round(n * 10) / 10 + "%";
}

/** Yerel takvim günü YYYY-MM-DD (UTC kayması yok). */
export function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Dün (yerel takvim) YYYY-MM-DD. */
export function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Tarihten YYYY-MM ay anahtarı; ISO ve DD.MM.YYYY destekler. */
export function dateMonthKey(tarih: string | null | undefined): string {
  const s = String(tarih ?? "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7);
  const dot = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dot) {
    return `${dot[3]}-${dot[2].padStart(2, "0")}`;
  }
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slash) {
    return `${slash[3]}-${slash[2].padStart(2, "0")}`;
  }
  return "";
}

export function isInMonth(
  tarih: string | null | undefined,
  ym: string
): boolean {
  return dateMonthKey(tarih) === ym;
}

/** Gider / sipariş tarihi → YYYY-MM-DD (`<input type="date">`). */
export function toInputDateValue(tarih: string | null | undefined): string {
  const s = String(tarih ?? "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dot = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dot) {
    return `${dot[3]}-${dot[2].padStart(2, "0")}-${dot[1].padStart(2, "0")}`;
  }
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    return `${slash[3]}-${slash[2].padStart(2, "0")}-${slash[1].padStart(2, "0")}`;
  }
  return "";
}

export function daysLeft(end: string): number {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((new Date(end + "T00:00:00").getTime() - t.getTime()) / 864e5);
}

/** Yerel takvim ayı YYYY-MM (UTC kayması yok). */
export function monthStr(offset = 0): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export const STATUS_LABELS: Record<string, string> = {
  biten: "Tamamlandı",
  bekleyen: "Bekliyor",
  geciken: "Gecikti",
  askida: "Askıda",
};

export const STATUS_COLORS: Record<string, string> = {
  biten: "green",
  bekleyen: "amber",
  geciken: "red",
  askida: "purple",
};

export type OrderDisplayStatus = "biten" | "bekleyen" | "geciken" | "askida";

export function getOrderStatus(o: ErpOrder): OrderDisplayStatus {
  if (o.durum === "askida") return "askida";
  if (o.durum === "biten") return "biten";
  return daysLeft(o.bitis) < 0 ? "geciken" : "bekleyen";
}

/** Teslim takibi listelerinde gösterilir (biten ve askıda hariç). */
export function isOrderDueTracked(o: ErpOrder): boolean {
  return o.durum !== "biten" && o.durum !== "askida";
}

export function parseOrderDurum(raw: unknown): ErpOrder["durum"] {
  const d = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (d === "biten" || d === "tamamlandı" || d === "tamamlandi") return "biten";
  if (d === "askida" || d === "askıda") return "askida";
  return "bekleyen";
}

export type OrderSortKey =
  | "num"
  | "tarih"
  | "gun"
  | "cat"
  | "not_icerik"
  | "kapora"
  | "toplam"
  | "ad"
  | "bitis";

export function compareOrders(
  a: ErpOrder,
  b: ErpOrder,
  key: OrderSortKey,
  displayNum: (id: number) => number
): number {
  switch (key) {
    case "num":
      return displayNum(a.id) - displayNum(b.id);
    case "tarih":
      return (a.tarih || "").localeCompare(b.tarih || "");
    case "gun":
      return daysLeft(a.bitis) - daysLeft(b.bitis);
    case "cat":
      return (a.cat || "").localeCompare(b.cat || "", "tr");
    case "not_icerik":
      return (a.not_icerik || "").localeCompare(b.not_icerik || "", "tr");
    case "kapora":
      return (+a.kapora || 0) - (+b.kapora || 0);
    case "toplam":
      return (+a.toplam || 0) - (+b.toplam || 0);
    case "ad": {
      const na = `${a.ad} ${a.soyad}`.trim();
      const nb = `${b.ad} ${b.soyad}`.trim();
      return na.localeCompare(nb, "tr");
    }
    case "bitis":
      return (a.bitis || "").localeCompare(b.bitis || "");
    default:
      return 0;
  }
}

/** Sipariş listesinde açık siparişler: toplam − kapora */
export function orderKalanBakiye(o: ErpOrder): number {
  const v = (+o.toplam || 0) - (+o.kapora || 0);
  return v > 0 ? v : 0;
}

/**
 * Listede gösterilen kalan:
 * - Tamamlanan (tahsilat kapandı): 0
 * - Diğer: toplam − kapora
 * Kapora alanı geçmiş kayıt için korunur; tahsilat kapatınca sıfırlanmaz.
 */
export function orderListKalan(o: ErpOrder): number {
  if (getOrderStatus(o) === "biten") return 0;
  return orderKalanBakiye(o);
}

/** Sipariş listesindeki kalan bakiye (yalnızca pozitif; vadeli alacak). */
export function orderKalan(o: ErpOrder): number {
  const v = (+o.toplam || 0) - (+o.tahsilat || 0);
  return v > 0 ? v : 0;
}

/** Tüm siparişlerin toplam tutarı (ciro). */
export function computeToplamCiro(orders: ErpOrder[]): number {
  return orders.reduce((s, o) => s + (+o.toplam || 0), 0);
}

/** Kapanmış siparişlerin tahsilatı + açık siparişlerde alınan kapora. */
export function computeTahsilat(orders: ErpOrder[]): number {
  return orders.reduce((s, o) => {
    if (o.durum === "biten") return s + (+o.tahsilat || 0);
    if (o.durum === "askida") return s;
    return s + (+o.kapora || 0);
  }, 0);
}

/**
 * Tahsilat olayları:
 * - Kapora → sipariş tarihi (tarih)
 * - Kapanışta kalan (tahsilat − kapora) → kapama günü (closedAt; yoksa tarih)
 */
export function orderTahsilatEvents(
  o: ErpOrder
): { date: string; amount: number; kind: "kapora" | "kapama" }[] {
  if (o.durum === "askida") return [];
  const events: { date: string; amount: number; kind: "kapora" | "kapama" }[] =
    [];
  const kapora = Math.max(0, +o.kapora || 0);
  const orderDate = toInputDateValue(o.tarih) || String(o.tarih || "").slice(0, 10);
  if (kapora > 0 && orderDate) {
    events.push({ date: orderDate, amount: kapora, kind: "kapora" });
  }
  if (o.durum === "biten") {
    const tahsilat = Math.max(0, +o.tahsilat || 0);
    const remaining = Math.max(0, tahsilat - kapora);
    if (remaining > 0) {
      const closeDate =
        toInputDateValue(o.closedAt) ||
        String(o.closedAt || "").slice(0, 10) ||
        orderDate;
      if (closeDate) {
        events.push({ date: closeDate, amount: remaining, kind: "kapama" });
      }
    }
  }
  return events;
}

/** Belirli bir aya (YYYY-MM) düşen tahsilat (kapora + kapama kalanı). */
export function computeTahsilatForMonth(
  orders: ErpOrder[],
  ym: string
): number {
  return orders.reduce((s, o) => {
    return (
      s +
      orderTahsilatEvents(o)
        .filter((e) => isInMonth(e.date, ym))
        .reduce((a, e) => a + e.amount, 0)
    );
  }, 0);
}

/** Tarih aralığı / dönem filtresine uyan tahsilat olayları toplamı. */
export function computeTahsilatMatching(
  orders: ErpOrder[],
  matchDate: (date: string) => boolean
): number {
  return orders.reduce((s, o) => {
    return (
      s +
      orderTahsilatEvents(o)
        .filter((e) => matchDate(e.date))
        .reduce((a, e) => a + e.amount, 0)
    );
  }, 0);
}

/** Aylık tahsilat serisi (kapora + kapama ayına göre). */
export function buildMonthlyTahsilatMap(
  orders: ErpOrder[]
): Record<string, number> {
  const months: Record<string, number> = {};
  for (const o of orders) {
    for (const e of orderTahsilatEvents(o)) {
      const m = dateMonthKey(e.date);
      if (!m) continue;
      months[m] = (months[m] || 0) + e.amount;
    }
  }
  return months;
}

/** Tahsil edilmemiş kalan bakiyelerin toplamı. */
export function computeAlacak(orders: ErpOrder[]): number {
  return orders.reduce((s, o) => s + orderKalan(o), 0);
}

/**
 * Sipariş açılış → kapama süresi (takvim günü).
 * Sadece biten + closedAt dolu kayıtlarda; yoksa null.
 */
export function orderLeadTimeDays(o: ErpOrder): number | null {
  if (o.durum !== "biten") return null;
  const start =
    toInputDateValue(o.tarih) || String(o.tarih || "").trim().slice(0, 10);
  const end =
    toInputDateValue(o.closedAt) ||
    String(o.closedAt || "").trim().slice(0, 10);
  if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return null;
  }
  const a = new Date(start + "T12:00:00").getTime();
  const b = new Date(end + "T12:00:00").getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const days = Math.round((b - a) / 864e5);
  if (days < 0) return null;
  return days;
}

export type LeadTimeStats = {
  count: number;
  avgDays: number | null;
  medianDays: number | null;
  minDays: number | null;
  maxDays: number | null;
};

export function computeLeadTimeStats(orders: ErpOrder[]): LeadTimeStats {
  const days = orders
    .map((o) => orderLeadTimeDays(o))
    .filter((d): d is number => d != null)
    .sort((a, b) => a - b);
  if (!days.length) {
    return {
      count: 0,
      avgDays: null,
      medianDays: null,
      minDays: null,
      maxDays: null,
    };
  }
  const sum = days.reduce((s, d) => s + d, 0);
  const mid = Math.floor(days.length / 2);
  const median =
    days.length % 2 === 0
      ? (days[mid - 1] + days[mid]) / 2
      : days[mid];
  return {
    count: days.length,
    avgDays: sum / days.length,
    medianDays: median,
    minDays: days[0],
    maxDays: days[days.length - 1],
  };
}

/** Gün süresini rapor satırı için formatla. */
export function fmtLeadDays(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const rounded = Math.round(n * 10) / 10;
  const text =
    Number.isInteger(rounded) || Math.abs(rounded - Math.round(rounded)) < 0.05
      ? String(Math.round(rounded))
      : rounded.toLocaleString("tr-TR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
  return `${text} gün`;
}

export function isSalaryExpense(e: ErpExpense): boolean {
  const kat = String(e.kat || "");
  return kat.includes("Maaş") || kat.includes("Personel");
}

export type SalaryBucket = "production" | "management" | "unassigned";

function normalizeNameToken(s: string): string {
  return s.trim().toLocaleLowerCase("tr");
}

/** Gider açıklama + alt kategori metninde isim eşleşmesi. */
export function matchSalaryBucket(
  e: ErpExpense,
  allocation?: {
    productionNames?: string[];
    managementNames?: string[];
  } | null
): SalaryBucket {
  if (!isSalaryExpense(e)) return "unassigned";
  const hay = normalizeNameToken(`${e.acik || ""} ${e.subkat || ""}`);
  if (!hay) return "unassigned";
  const prod = allocation?.productionNames ?? DEF_SALARY_ALLOCATION.productionNames;
  const mgmt = allocation?.managementNames ?? DEF_SALARY_ALLOCATION.managementNames;
  for (const name of prod) {
    const n = normalizeNameToken(name);
    if (n && hay.includes(n)) return "production";
  }
  for (const name of mgmt) {
    const n = normalizeNameToken(name);
    if (n && hay.includes(n)) return "management";
  }
  return "unassigned";
}

export function sumSalaryBuckets(
  expenses: ErpExpense[],
  allocation?: {
    productionNames?: string[];
    managementNames?: string[];
  } | null
): {
  production: number;
  management: number;
  unassigned: number;
  total: number;
} {
  let production = 0;
  let management = 0;
  let unassigned = 0;
  for (const e of expenses) {
    if (!isSalaryExpense(e)) continue;
    const amount = +e.tutar || 0;
    const bucket = matchSalaryBucket(e, allocation);
    if (bucket === "production") production += amount;
    else if (bucket === "management") management += amount;
    else unassigned += amount;
  }
  return {
    production,
    management,
    unassigned,
    total: production + management + unassigned,
  };
}

export type ExpenseSortKey = "tarih" | "kat" | "acik" | "tutar" | "fatno" | "id";

export function compareExpenses(
  a: ErpExpense,
  b: ErpExpense,
  key: ExpenseSortKey
): number {
  switch (key) {
    case "tarih": {
      const ta = toInputDateValue(a.tarih) || a.tarih;
      const tb = toInputDateValue(b.tarih) || b.tarih;
      return ta.localeCompare(tb);
    }
    case "kat":
      return (a.kat || "").localeCompare(b.kat || "", "tr");
    case "acik":
      return (a.acik || "").localeCompare(b.acik || "", "tr");
    case "tutar":
      return (+a.tutar || 0) - (+b.tutar || 0);
    case "fatno":
      return (a.fatno || "").localeCompare(b.fatno || "", "tr");
    case "id":
      return a.id - b.id;
    default:
      return 0;
  }
}

export function assignOrderNums(orders: ErpOrder[]): Map<number, number> {
  const sorted = [...orders].sort((a, b) => a.id - b.id);
  const map = new Map<number, number>();
  sorted.forEach((o, i) => map.set(o.id, i + 1));
  return map;
}
