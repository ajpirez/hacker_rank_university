# CodeArena

Plataforma de ejercicios de programación para practicar en un curso, instrumentada para un experimento con usuarios. El participante resuelve 4 ejercicios (fácil / medio × dos condiciones de retroalimentación) y el sistema registra tiempos, envíos, telemetría y cuestionarios.

Hay **dos variables independientes**: tipo de retroalimentación (BIN vs PROG) y nivel (N1 fácil vs N2 medio). El orden de las condiciones se contrabalancea (`SEC_A` / `SEC_B`) y no es una tercera VI.

- **Participante:** http://localhost:3000
- **Moderador:** http://localhost:3000/admin
- **API:** http://localhost:3001

## Requisitos

- Node.js 20 o superior
- pnpm 11
- Python 3 (para ejecutar el código de los participantes)

## Arranque

```bash
pnpm install
pnpm setup          # crea la base SQLite y registra P01..P12 + PILOT01..PILOT02
pnpm dev            # API en :3001 y web en :3000
```

Si `pnpm install` se queja de scripts de build ignorados, ya están autorizados en `pnpm-workspace.yaml`. Vuelve a instalar y, si hace falta:

```bash
cd apps/api
.\node_modules\.bin\prisma generate
.\node_modules\.bin\prisma db push --skip-generate
.\node_modules\.bin\tsx prisma/seed.ts
```

## Cómo correr una sesión

1. Entra a http://localhost:3000/admin con la clave `codearena-dev` (está en `apps/api/.env` como `ADMIN_KEY`).
2. Pulsa **Probar el juez** y espera `ok`.
3. Entrega al participante un código (`P01`, `P02`, …). Las secuencias ya están balanceadas: impares van por `SEC_A` (primero binaria, después formativa) y pares por `SEC_B` (al revés).
4. El participante entra en http://localhost:3000 con ese código.

La sesión dura ~50 minutos: antecedentes → calentamiento (3 min) → bloque 1 (fácil 6 min + medio 10 min) → NASA-TLX → pausa → bloque 2 (fácil + medio) → NASA-TLX → SUS.

Si cambiás el catálogo o la forma de la sesión, las filas ya creadas (`P01`…, `PILOT*`) siguen con los bloques viejos. Regenerá con `bun run db:reset`.

## Exportar datos

Desde el panel del moderador, o por terminal:

```bash
pnpm export
```

Genera `exports/attempts.csv` (una fila por participante × condición × nivel: tiempo hasta la solución, envíos, Paas, pistas usadas) y las tablas en bruto (`submissions`, `events`, `questionnaires`, `sessions`).

Los códigos `PILOT*` quedan fuera del export por defecto: calibraron el estudio y no entran al análisis.

## Verificar el juez antes de recolectar

```bash
pnpm verify:catalog
```

Comprueba que las 5 soluciones de referencia se aceptan, que las soluciones defectuosas producen el veredicto declarado, que la condición binaria no filtra pistas y que la escalera formativa entrega 1, 2 y 3 pistas en el orden correcto.

## Dos modos de ejecución de código

En `apps/api/.env`:

- `RUNNER=local` — subprocess de Python en esta máquina. Rápido. Úsalo en desarrollo o en sesiones presenciales supervisadas.
- `RUNNER=docker` — un contenedor descartable por envío, sin red y con límites de CPU/memoria. Requiere Docker Desktop.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Catálogo de ejercicios y pistas | `apps/api/src/catalog/exercises.ts` |
| Variable independiente (qué se revela tras un envío) | `apps/api/src/judge/feedback.service.ts` |
| Protocolo de la sesión | `apps/api/src/experiment/experiment.service.ts` |
| Métricas derivadas (TTFA, envíos, edición activa) | `apps/api/src/export/metrics.service.ts` |
