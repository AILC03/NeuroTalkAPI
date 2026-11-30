import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { parseRange } from "./time.js";

export const ELIGIBLE_DEFINITION = "Práctica propia finalizada con al menos un mensaje del usuario";

export type ProviderName = "SIMULATED" | "GEMINI";

export interface StatisticsInput {
  provider: ProviderName;
  from?: string;
  to?: string;
}

export interface StatisticsResponse {
  period: { from: string; to: string; timeZone: string };
  provider: ProviderName;
  eligibleDefinition: string;
  totals: { practices: number; seconds: number };
  activity: Array<{ date: string; practices: number; seconds: number }>;
  byCategory: Array<{ category: string; practices: number; seconds: number }>;
  byDifficulty: Array<{ difficulty: string; practices: number; seconds: number }>;
  frequentScenario: { scenarioId: string; title: string; practices: number } | null;
  frequentScenarioTie: boolean;
}

/**
 * Agregaciones de actividad propia. La duración se calcula con los intervalos de
 * actividad para excluir pausas y espera de feedback (RN-20).
 */
export class StatisticsService {
  constructor(private readonly db: PrismaClient, private readonly clock: () => Date = () => new Date()) {}

  /** CTE con una fila por práctica elegible y su duración en segundos. */
  private eligible(userId: string, provider: ProviderName, from: Date, to: Date) {
    const now = this.clock();
    return Prisma.sql`WITH eligible AS (
      SELECT s.id, s."startedAt", s."lastInteractionAt", s.difficulty, s.provider,
             sv."scenarioId", sv.title, sv.category
      FROM "PracticeSession" s
      JOIN "ScenarioVersion" sv ON sv."id" = s."scenarioVersionId"
      WHERE s."userId" = ${userId}::uuid
        AND s."status" = 'COMPLETED'
        AND s."provider" = ${provider}::"ConversationProvider"
        AND s."startedAt" >= ${from}
        AND s."startedAt" < ${to}
        AND EXISTS (SELECT 1 FROM "Message" m WHERE m."sessionId" = s."id" AND m."role" = 'USER')
    ), sessions AS (
      SELECT e.*, COALESCE(SUM(GREATEST(0, EXTRACT(EPOCH FROM (
        COALESCE(a."endedAt", LEAST(${now}::timestamptz, e."lastInteractionAt" + interval '15 minutes')) - a."startedAt"
      )))), 0) AS seconds
      FROM eligible e
      LEFT JOIN "PracticeActivity" a ON a."sessionId" = e."id"
      GROUP BY e.id, e."startedAt", e."lastInteractionAt", e.difficulty, e.provider, e."scenarioId", e.title, e.category
    )`;
  }

  async get(userId: string, input: StatisticsInput): Promise<StatisticsResponse> {
    const profile = await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } });
    const range = parseRange({ from: input.from, to: input.to, timeZone: profile.timeZone, now: this.clock() });
    const cte = this.eligible(userId, input.provider, range.from, range.to);

    const totals = await this.db.$queryRaw<Array<{ practices: bigint; seconds: number | string }>>(Prisma.sql`
      ${cte}
      SELECT COUNT(*)::bigint AS practices, COALESCE(SUM(seconds), 0)::int AS seconds FROM sessions
    `);
    const row = totals[0] ?? { practices: 0n, seconds: 0 };

    // Actividad por día local del perfil; solo días con práctica.
    const activity = await this.db.$queryRaw<Array<{ date: string; practices: number; seconds: number }>>(Prisma.sql`
      ${cte}
      SELECT to_char((s."startedAt" AT TIME ZONE ${profile.timeZone})::date, 'YYYY-MM-DD') AS date,
             COUNT(*)::int AS practices, COALESCE(SUM(s.seconds), 0)::int AS seconds
      FROM sessions s
      GROUP BY 1
      ORDER BY 1
    `);

    const byCategory = await this.db.$queryRaw<Array<{ category: string; practices: number; seconds: number }>>(Prisma.sql`
      ${cte}
      SELECT s.category::text AS category, COUNT(*)::int AS practices, COALESCE(SUM(s.seconds), 0)::int AS seconds
      FROM sessions s
      GROUP BY 1
      ORDER BY 1
    `);

    const byDifficulty = await this.db.$queryRaw<Array<{ difficulty: string; practices: number; seconds: number }>>(Prisma.sql`
      ${cte}
      SELECT s.difficulty::text AS difficulty, COUNT(*)::int AS practices, COALESCE(SUM(s.seconds), 0)::int AS seconds
      FROM sessions s
      GROUP BY 1
      ORDER BY 1
    `);

    // Escenario más frecuente; se piden dos filas para detectar empate con orden estable.
    const scenarios = await this.db.$queryRaw<Array<{ scenarioId: string; title: string; practices: number }>>(Prisma.sql`
      ${cte}
      SELECT s."scenarioId"::text AS "scenarioId", s.title, COUNT(*)::int AS practices
      FROM sessions s
      GROUP BY 1, 2
      ORDER BY practices DESC, s.title ASC
      LIMIT 2
    `);

    return {
      period: { from: range.from.toISOString(), to: range.to.toISOString(), timeZone: profile.timeZone },
      provider: input.provider,
      eligibleDefinition: ELIGIBLE_DEFINITION,
      totals: { practices: Number(row.practices), seconds: Number(row.seconds) },
      activity,
      byCategory,
      byDifficulty,
      frequentScenario: scenarios[0]
        ? { scenarioId: scenarios[0].scenarioId, title: scenarios[0].title, practices: scenarios[0].practices }
        : null,
      // Empate explícito: dos escenarios con el mismo número de prácticas.
      frequentScenarioTie: scenarios.length > 1 && scenarios[0]!.practices === scenarios[1]!.practices,
    };
  }
}
