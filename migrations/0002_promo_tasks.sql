-- Estado de las tareas del plan de promoción en redes.
-- El contenido del plan vive en config/promo-plan.js (volcado del calendario
-- ALGBLPCM). Aquí solo se guarda qué tareas quedan marcadas como hechas, para
-- que el estado sea el mismo desde el móvil y desde el ordenador.

CREATE TABLE IF NOT EXISTS promo_task_state (
  task_id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  task_date TEXT NOT NULL,
  done_at TEXT,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_promo_task_state_date
ON promo_task_state (task_date);
