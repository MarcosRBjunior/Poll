import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestInput, RequestStatus } from "./schemas";

const mineSelect = {
  id: true,
  topic: true,
  status: true,
  adminNote: true,
  createdAt: true,
  survey: { select: { slug: true, status: true, deletedAt: true } },
} satisfies Prisma.SurveyRequestSelect;

export type MyRequestRow = Prisma.SurveyRequestGetPayload<{ select: typeof mineSelect }>;

/**
 * Grava a solicitação se o usuário ainda não chegou a `limit` desde `since`; senão devolve
 * `null`. Contar e inserir acontecem sob uma trava por usuário (`pg_advisory_xact_lock`,
 * solta no fim da transação): pedidos simultâneos esperam um ao outro em vez de lerem a
 * mesma contagem e passarem juntos do limite (docs/estados.md, E5).
 * `createdAt` vem do serviço: o mesmo instante usado para calcular o dia.
 */
export function insertRequestWithinLimit(
  requesterId: string,
  data: RequestInput,
  createdAt: Date,
  limit: { since: Date; max: number },
): Promise<MyRequestRow | null> {
  return getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`survey-request:${requesterId}`}))`;
    const count = await tx.surveyRequest.count({
      where: { requesterId, createdAt: { gte: limit.since } },
    });
    if (count >= limit.max) return null;
    return tx.surveyRequest.create({
      data: { ...data, requesterId, createdAt },
      select: mineSelect,
    });
  });
}

/** Solicitações de um usuário, da mais nova para a mais antiga (só as próprias, RN-22). */
export async function findMyRequests(
  requesterId: string,
  page: { skip: number; take: number },
): Promise<{ data: MyRequestRow[]; total: number }> {
  const where = { requesterId };
  const [data, total] = await Promise.all([
    getDb().surveyRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.skip,
      take: page.take,
      select: mineSelect,
    }),
    getDb().surveyRequest.count({ where }),
  ]);
  return { data, total };
}

const queueSelect = {
  id: true,
  topic: true,
  goal: true,
  suggestedQuestions: true,
  audience: true,
  status: true,
  adminNote: true,
  surveyId: true,
  createdAt: true,
  requester: { select: { name: true, email: true } },
} satisfies Prisma.SurveyRequestSelect;

export type QueueRow = Prisma.SurveyRequestGetPayload<{ select: typeof queueSelect }>;

/** Fila do administrador: das mais antigas para as mais novas (RF-22, critério 1). */
export async function findRequestQueue(filters: {
  status?: RequestStatus;
  skip: number;
  take: number;
}): Promise<{ data: QueueRow[]; total: number }> {
  const where = filters.status ? { status: filters.status } : {};
  const [data, total] = await Promise.all([
    getDb().surveyRequest.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: filters.skip,
      take: filters.take,
      select: queueSelect,
    }),
    getDb().surveyRequest.count({ where }),
  ]);
  return { data, total };
}

export function findRequest(id: string): Promise<QueueRow | null> {
  return getDb().surveyRequest.findUnique({ where: { id }, select: queueSelect });
}

/**
 * Muda status e/ou nota só se o status ainda for `from` (outra aba pode ter mudado).
 * Devolve `null` se não mudou nada.
 */
export async function updateRequest(
  id: string,
  from: RequestStatus,
  data: { status?: RequestStatus; adminNote?: string | null },
): Promise<QueueRow | null> {
  const { count } = await getDb().surveyRequest.updateMany({ where: { id, status: from }, data });
  return count === 1 ? findRequest(id) : null;
}
