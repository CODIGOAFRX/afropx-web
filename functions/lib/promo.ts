import { PROMO_PLAN } from "../../config/promo-plan.js";
import { isIsoDate, isTime } from "./time";

export type PromoTaskType =
  | "publicacion"
  | "cta"
  | "stories"
  | "descanso"
  | "revision";

export interface PromoTask {
  id: string;
  date: string;
  time: string;
  endTime: string;
  type: PromoTaskType;
  title: string;
  description: string;
}

export interface PromoPlan {
  id: string;
  album: string;
  calendarName: string;
  timezone: string;
  syncedAt: string;
  rangeStart: string;
  rangeEnd: string;
  tasks: PromoTask[];
}

export interface PromoDay {
  date: string;
  tasks: PromoTask[];
}

export const PROMO_TYPE_LABELS: Record<PromoTaskType, string> = {
  publicacion: "Publicar",
  cta: "Story / CTA",
  stories: "Stories",
  descanso: "Día limpio",
  revision: "Revisión"
};

const PROMO_TYPES = new Set(Object.keys(PROMO_TYPE_LABELS));
const ID_RE = /^[a-z0-9-]{4,80}$/u;

function sortKey(task: PromoTask): string {
  return `${task.date}T${task.time}`;
}

/**
 * Valida el volcado del calendario. Un plan mal editado a mano debe fallar
 * de forma evidente y no publicar tareas incompletas en el panel.
 */
function validatePlan(raw: unknown): PromoPlan {
  const plan = raw as PromoPlan;
  if (!plan || !Array.isArray(plan.tasks) || !plan.tasks.length) {
    throw new Error("PROMO_PLAN_EMPTY");
  }
  if (!isIsoDate(plan.rangeStart) || !isIsoDate(plan.rangeEnd)) {
    throw new Error("PROMO_PLAN_INVALID_RANGE");
  }

  const seen = new Set<string>();
  for (const task of plan.tasks) {
    if (!ID_RE.test(task.id) || seen.has(task.id)) {
      throw new Error(`PROMO_PLAN_INVALID_ID:${task.id}`);
    }
    seen.add(task.id);

    if (!isIsoDate(task.date)) {
      throw new Error(`PROMO_PLAN_INVALID_DATE:${task.id}`);
    }
    if (!isTime(task.time) || !isTime(task.endTime)) {
      throw new Error(`PROMO_PLAN_INVALID_TIME:${task.id}`);
    }
    if (!PROMO_TYPES.has(task.type)) {
      throw new Error(`PROMO_PLAN_INVALID_TYPE:${task.id}`);
    }
    if (!task.title.trim() || !task.description.trim()) {
      throw new Error(`PROMO_PLAN_INCOMPLETE:${task.id}`);
    }
  }

  return {
    ...plan,
    tasks: [...plan.tasks].sort((first, second) =>
      sortKey(first).localeCompare(sortKey(second))
    )
  };
}

let cachedPlan: PromoPlan | null = null;

export function getPromoPlan(): PromoPlan {
  if (!cachedPlan) cachedPlan = validatePlan(PROMO_PLAN);
  return cachedPlan;
}

export function getPromoTasksForDate(
  plan: PromoPlan,
  date: string
): PromoTask[] {
  return plan.tasks.filter((task) => task.date === date);
}

export function getPromoTaskById(
  plan: PromoPlan,
  id: string
): PromoTask | null {
  return plan.tasks.find((task) => task.id === id) || null;
}

/**
 * Días posteriores a `fromDate` que todavía tienen tareas, agrupados por
 * fecha. `limit` cuenta días con contenido, no días naturales.
 */
export function getUpcomingPromoDays(
  plan: PromoPlan,
  fromDate: string,
  limit = 6
): PromoDay[] {
  const days: PromoDay[] = [];

  for (const task of plan.tasks) {
    if (task.date <= fromDate) continue;
    const current = days[days.length - 1];
    if (current && current.date === task.date) {
      current.tasks.push(task);
      continue;
    }
    if (days.length >= limit) break;
    days.push({ date: task.date, tasks: [task] });
  }

  return days;
}

/**
 * Fecha pedida por el panel. Cualquier valor no válido cae en `fallback`
 * para que el panel nunca se quede sin día que mostrar.
 */
export function resolvePromoDate(
  value: string | null,
  fallback: string
): string {
  return value && isIsoDate(value) ? value : fallback;
}
