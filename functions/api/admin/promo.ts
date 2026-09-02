import { writeAudit } from "../../lib/audit";
import { requireDatabase } from "../../lib/env";
import {
  HttpError,
  json,
  methodNotAllowed,
  readJsonBody
} from "../../lib/http";
import {
  getPromoPlan,
  getPromoTaskById,
  getPromoTasksForDate,
  getUpcomingPromoDays,
  PROMO_TYPE_LABELS,
  resolvePromoDate,
  type PromoPlan,
  type PromoTask
} from "../../lib/promo";
import { formatInTimeZone } from "../../lib/time";
import type { AdminIdentity, Env } from "../../lib/types";

type AdminData = { admin: AdminIdentity };

interface DoneRow {
  task_id: string;
}

function isMissingTableError(error: unknown): boolean {
  return (
    error instanceof Error && /no such table:\s*promo_task_state/iu.test(error.message)
  );
}

/**
 * Las tareas hechas viven en D1. Si la migración 0002 todavía no está
 * aplicada, el panel debe seguir mostrando el plan en modo solo lectura en
 * lugar de romperse entero.
 */
async function readDoneIds(
  db: D1Database,
  planId: string
): Promise<{ doneIds: Set<string>; stateAvailable: boolean }> {
  try {
    const result = await db
      .prepare(
        `SELECT task_id
         FROM promo_task_state
         WHERE plan_id = ?1
           AND done_at IS NOT NULL`
      )
      .bind(planId)
      .all();

    return {
      doneIds: new Set(
        ((result.results || []) as unknown as DoneRow[]).map(
          (row) => row.task_id
        )
      ),
      stateAvailable: true
    };
  } catch (error) {
    if (isMissingTableError(error)) {
      console.warn("promo_task_state no existe todavía: falta migrar D1.");
      return { doneIds: new Set<string>(), stateAvailable: false };
    }
    throw error;
  }
}

function serializeTask(task: PromoTask, doneIds: Set<string>) {
  return { ...task, done: doneIds.has(task.id) };
}

function serializePlan(plan: PromoPlan) {
  return {
    id: plan.id,
    album: plan.album,
    calendarName: plan.calendarName,
    timezone: plan.timezone,
    syncedAt: plan.syncedAt,
    rangeStart: plan.rangeStart,
    rangeEnd: plan.rangeEnd,
    taskCount: plan.tasks.length
  };
}

export const onRequestGet: PagesFunction<Env, string, AdminData> = async (
  context
) => {
  const db = requireDatabase(context.env);
  const plan = getPromoPlan();
  const today = formatInTimeZone(new Date(), plan.timezone).date;
  const selectedDate = resolvePromoDate(
    new URL(context.request.url).searchParams.get("date"),
    today
  );
  const { doneIds, stateAvailable } = await readDoneIds(db, plan.id);

  return json({
    ok: true,
    plan: serializePlan(plan),
    types: PROMO_TYPE_LABELS,
    today,
    selectedDate,
    stateAvailable,
    tasks: getPromoTasksForDate(plan, selectedDate).map((task) =>
      serializeTask(task, doneIds)
    ),
    upcoming: getUpcomingPromoDays(plan, selectedDate).map((day) => ({
      date: day.date,
      tasks: day.tasks.map((task) => serializeTask(task, doneIds))
    })),
    progress: {
      total: plan.tasks.length,
      done: plan.tasks.filter((task) => doneIds.has(task.id)).length
    }
  });
};

interface PromoStateInput {
  taskId?: unknown;
  done?: unknown;
}

export const onRequestPatch: PagesFunction<Env, string, AdminData> = async (
  context
) => {
  const db = requireDatabase(context.env);
  const plan = getPromoPlan();
  const body = await readJsonBody<PromoStateInput>(context.request, 2_000);
  const taskId = typeof body.taskId === "string" ? body.taskId : "";
  const task = getPromoTaskById(plan, taskId);

  if (!task) {
    throw new HttpError(
      422,
      "PROMO_TASK_NOT_FOUND",
      "Esa tarea no existe en el plan de promoción."
    );
  }
  if (typeof body.done !== "boolean") {
    throw new HttpError(
      422,
      "INVALID_PROMO_STATE",
      "El estado de la tarea no es válido."
    );
  }

  const doneAt = body.done ? new Date().toISOString() : null;

  try {
    await db
      .prepare(
        `INSERT INTO promo_task_state
          (task_id, plan_id, task_date, done_at, updated_by, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT (task_id) DO UPDATE SET
           plan_id = excluded.plan_id,
           task_date = excluded.task_date,
           done_at = excluded.done_at,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(
        task.id,
        plan.id,
        task.date,
        doneAt,
        context.data.admin.email
      )
      .run();
  } catch (error) {
    if (isMissingTableError(error)) {
      throw new HttpError(
        503,
        "PROMO_STATE_UNAVAILABLE",
        "Falta aplicar la migración de promoción en la base de datos."
      );
    }
    throw error;
  }

  await writeAudit(
    db,
    context.data.admin.email,
    body.done ? "promo.task.done" : "promo.task.undone",
    "promo_task",
    task.id,
    { date: task.date, type: task.type }
  );

  return json({ ok: true, taskId: task.id, done: body.done });
};

export const onRequest: PagesFunction<Env, string, AdminData> = async () =>
  methodNotAllowed(["GET", "PATCH"]);
