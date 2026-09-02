import { afterEach, describe, expect, it } from "vitest";
import { onRequestGet, onRequestPatch } from "../functions/api/admin/promo";
import { apiError } from "../functions/lib/http";
import {
  getPromoPlan,
  getPromoTaskById,
  getPromoTasksForDate,
  getUpcomingPromoDays,
  PROMO_TYPE_LABELS,
  resolvePromoDate
} from "../functions/lib/promo";
import {
  createMigratedDatabase,
  type SqliteD1Database
} from "./helpers/d1-sqlite";

let database: SqliteD1Database | null = null;

afterEach(() => {
  database?.close();
  database = null;
});

function createContext(
  db: SqliteD1Database,
  request: Request
): Parameters<typeof onRequestGet>[0] {
  return {
    request,
    env: { DB: db as unknown as D1Database, ENVIRONMENT: "development" },
    data: { admin: { email: "admin@example.com", subject: "test" } },
    params: {},
    functionPath: "/api/admin/promo",
    waitUntil: () => undefined,
    passThroughOnException: () => undefined,
    next: async () => new Response(null)
  } as unknown as Parameters<typeof onRequestGet>[0];
}

/** Reproduce el middleware raíz, que convierte los HttpError en respuesta. */
async function invoke(
  handler: typeof onRequestGet,
  db: SqliteD1Database,
  request: Request
): Promise<Response> {
  try {
    return (await handler(createContext(db, request))) as Response;
  } catch (error) {
    return apiError(error);
  }
}

function promoRequest(query = ""): Request {
  return new Request(`https://afropxmusic.com/api/admin/promo${query}`);
}

function promoPatch(body: unknown): Request {
  return new Request("https://afropxmusic.com/api/admin/promo", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

describe("plan de promoción", () => {
  it("valida el volcado del calendario y lo ordena por fecha y hora", () => {
    const plan = getPromoPlan();

    expect(plan.timezone).toBe("Europe/Madrid");
    expect(plan.tasks.length).toBeGreaterThan(0);
    expect(new Set(plan.tasks.map((task) => task.id)).size).toBe(
      plan.tasks.length
    );

    const keys = plan.tasks.map((task) => `${task.date}T${task.time}`);
    expect([...keys].sort()).toEqual(keys);

    for (const task of plan.tasks) {
      expect(PROMO_TYPE_LABELS[task.type]).toBeTruthy();
      expect(task.date >= plan.rangeStart && task.date <= plan.rangeEnd).toBe(
        true
      );
    }
  });

  it("agrupa las tareas de un día concreto", () => {
    const plan = getPromoPlan();
    const tasks = getPromoTasksForDate(plan, "2026-09-02");

    expect(tasks.map((task) => task.time)).toEqual(["18:30", "21:15"]);
    expect(getPromoTasksForDate(plan, "2026-09-01")).toEqual([]);
  });

  it("lista los próximos días con contenido, sin repetir el día elegido", () => {
    const plan = getPromoPlan();
    const upcoming = getUpcomingPromoDays(plan, "2026-09-02", 3);

    expect(upcoming.map((day) => day.date)).toEqual([
      "2026-09-03",
      "2026-09-04",
      "2026-09-05"
    ]);
    expect(upcoming[0].tasks).toHaveLength(2);
    expect(getUpcomingPromoDays(plan, "2026-09-30", 3)).toEqual([]);
  });

  it("descarta fechas no válidas y usa el día de hoy", () => {
    expect(resolvePromoDate("2026-09-05", "2026-09-02")).toBe("2026-09-05");
    expect(resolvePromoDate("2026-02-30", "2026-09-02")).toBe("2026-09-02");
    expect(resolvePromoDate("mañana", "2026-09-02")).toBe("2026-09-02");
    expect(resolvePromoDate(null, "2026-09-02")).toBe("2026-09-02");
  });
});

describe("API privada de promoción", () => {
  it("devuelve el día pedido con sus próximos días", async () => {
    database = createMigratedDatabase();
    const response = await invoke(
      onRequestGet,
      database,
      promoRequest("?date=2026-09-04")
    );
    const payload = (await response.json()) as Record<string, any>;

    expect(response.status).toBe(200);
    expect(payload.selectedDate).toBe("2026-09-04");
    expect(payload.stateAvailable).toBe(true);
    expect(payload.tasks).toHaveLength(1);
    expect(payload.tasks[0].done).toBe(false);
    expect(payload.upcoming[0].date).toBe("2026-09-05");
    expect(payload.progress.done).toBe(0);
  });

  it("guarda y revierte una tarea marcada como hecha", async () => {
    database = createMigratedDatabase();
    const taskId = "2026-09-04-publicar-reel-iceberg";
    expect(getPromoTaskById(getPromoPlan(), taskId)).not.toBeNull();

    const readDay = async () =>
      (await (
        await invoke(onRequestGet, database!, promoRequest("?date=2026-09-04"))
      ).json()) as Record<string, any>;

    expect(
      (
        await invoke(
          onRequestPatch,
          database,
          promoPatch({ taskId, done: true })
        )
      ).status
    ).toBe(200);

    let payload = await readDay();
    expect(payload.tasks[0].done).toBe(true);
    expect(payload.progress.done).toBe(1);

    // El segundo PATCH sobre la misma tarea debe actualizar, no duplicar.
    expect(
      (
        await invoke(
          onRequestPatch,
          database,
          promoPatch({ taskId, done: false })
        )
      ).status
    ).toBe(200);

    payload = await readDay();
    expect(payload.tasks[0].done).toBe(false);
    expect(payload.progress.done).toBe(0);

    const rows = database.sqlite
      .prepare("SELECT COUNT(*) AS total FROM promo_task_state")
      .get() as { total: number };
    expect(rows.total).toBe(1);
  });

  it("rechaza una tarea que no está en el plan", async () => {
    database = createMigratedDatabase();
    const response = await invoke(
      onRequestPatch,
      database,
      promoPatch({ taskId: "tarea-inventada", done: true })
    );

    expect(response.status).toBe(422);
  });

  it("rechaza un estado que no es booleano", async () => {
    database = createMigratedDatabase();
    const response = await invoke(
      onRequestPatch,
      database,
      promoPatch({ taskId: "2026-09-04-publicar-reel-iceberg", done: "sí" })
    );

    expect(response.status).toBe(422);
  });
});
