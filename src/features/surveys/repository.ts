import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

// Estrutura completa para edição: inclui itens arquivados e quantas respostas cada um tem,
// para o serviço decidir entre apagar e arquivar (RN-11).
const editSelect = {
  id: true,
  ownerId: true,
  title: true,
  description: true,
  slug: true,
  status: true,
  groupId: true,
  isListed: true,
  version: true,
  publishedAt: true,
  closedAt: true,
  deletedAt: true,
  request: { select: { id: true } },
  _count: { select: { responses: true } },
  questions: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      type: true,
      title: true,
      helpText: true,
      required: true,
      minSelections: true,
      maxSelections: true,
      archivedAt: true,
      _count: { select: { answers: true } },
      options: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          label: true,
          value: true,
          archivedAt: true,
          _count: { select: { selections: true } },
        },
      },
    },
  },
} satisfies Prisma.SurveySelect;

type EditRow = Prisma.SurveyGetPayload<{ select: typeof editSelect }>;

export type EditOption = {
  id: string;
  label: string;
  value: number | null;
  archivedAt: Date | null;
  selectionCount: number;
};

export type EditQuestion = Omit<EditRow["questions"][number], "_count" | "options"> & {
  answerCount: number;
  options: EditOption[];
};

export type EditSurveyRecord = Omit<EditRow, "_count" | "questions" | "request"> & {
  requestId: string | null;
  responseCount: number;
  questions: EditQuestion[];
};

type SurveyStatus = EditSurveyRecord["status"];

export async function findSurveyForEdit(id: string): Promise<EditSurveyRecord | null> {
  const row = await getDb().survey.findUnique({ where: { id }, select: editSelect });
  if (!row) return null;
  const { _count, request, questions, ...survey } = row;
  return {
    ...survey,
    requestId: request?.id ?? null,
    responseCount: _count.responses,
    questions: questions.map(({ _count: q, options, ...question }) => ({
      ...question,
      answerCount: q.answers,
      options: options.map(({ _count: o, value, ...option }) => ({
        ...option,
        value: value?.toNumber() ?? null,
        selectionCount: o.selections,
      })),
    })),
  };
}

/** Slugs já usados que começam com `base` (para escolher o sufixo -2, -3…, RN-20). */
export async function findSlugsStartingWith(base: string): Promise<string[]> {
  const rows = await getDb().survey.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

export async function groupBelongsTo(groupId: string, ownerId: string): Promise<boolean> {
  const group = await getDb().surveyGroup.findFirst({
    where: { id: groupId, ownerId },
    select: { id: true },
  });
  return group !== null;
}

type OptionData = { label: string; value: number | null; position: number };
type QuestionData = {
  type: EditQuestion["type"];
  title: string;
  helpText: string | null;
  required: boolean;
  minSelections: number | null;
  maxSelections: number | null;
  position: number;
};
type SurveyData = {
  title: string;
  description: string | null;
  groupId: string | null;
  isListed: boolean;
  slug: string;
};

export type NewSurvey = SurveyData & {
  ownerId: string;
  questions: (QuestionData & { options: OptionData[] })[];
};

// Escritas grandes fazem dezenas de comandos; contra o banco remoto, 5 s não bastam.
const updateTransactionOptions = { maxWait: 5_000, timeout: 30_000 };

/** A solicitação pedida já foi atendida, recusada ou ligada a outra pesquisa. */
export class RequestUnavailableError extends Error {
  override readonly name = "RequestUnavailableError";
}

/**
 * Cria o rascunho com perguntas e opções. Com `requestId`, na mesma transação liga a
 * solicitação e a leva a `ACCEPTED` (RN-22); se ela não está mais aberta, nada é gravado.
 */
export async function insertSurvey(data: NewSurvey, requestId?: string): Promise<string> {
  const { questions, ...survey } = data;
  return getDb().$transaction(async (tx) => {
    const created = await tx.survey.create({
      data: {
        ...survey,
        questions: {
          create: questions.map(({ options, ...question }) => ({
            ...question,
            options: { create: options },
          })),
        },
      },
      select: { id: true },
    });
    if (requestId) {
      const { count } = await tx.surveyRequest.updateMany({
        where: { id: requestId, surveyId: null, status: { in: ["PENDING", "IN_REVIEW"] } },
        data: { surveyId: created.id, status: "ACCEPTED" },
      });
      if (count === 0) throw new RequestUnavailableError();
    }
    return created.id;
  }, updateTransactionOptions);
}

/**
 * Publica o rascunho e, na mesma transação, conclui a solicitação ligada que estava
 * aceita (RN-22). Só publica a `version` que o serviço validou (RN-01, RN-02): se outra aba
 * salvou no meio, devolve `version`; se o status já tinha mudado, `status`.
 */
export async function publishDraft(
  surveyId: string,
  expectedVersion: number,
  publishedAt: Date,
): Promise<"published" | "status" | "version"> {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.survey.updateMany({
      where: { id: surveyId, status: "DRAFT", deletedAt: null, version: expectedVersion },
      data: { status: "PUBLISHED", publishedAt },
    });
    if (count === 0) {
      const current = await tx.survey.findUnique({
        where: { id: surveyId },
        select: { status: true, deletedAt: true },
      });
      return current?.status === "DRAFT" && !current.deletedAt ? "version" : "status";
    }
    await tx.surveyRequest.updateMany({
      where: { surveyId, status: "ACCEPTED" },
      data: { status: "DONE" },
    });
    return "published";
  });
}

export type SurveyUpdatePlan = {
  surveyId: string;
  expectedVersion: number;
  /** O retrato do qual o plano saiu: se o banco mudou, o plano não vale mais. */
  basedOn: { status: SurveyStatus; responseCount: number };
  survey: SurveyData;
  archiveQuestionIds: string[];
  deleteQuestionIds: string[];
  archiveOptionIds: string[];
  deleteOptionIds: string[];
  /** Opções mantidas cujo rótulo muda: passam por um rótulo provisório (índice único, RN-03). */
  relabelOptionIds: string[];
  questions: (QuestionData & {
    id?: string;
    options: (OptionData & { id?: string })[];
  })[];
};

/**
 * - `version`: outra aba salvou primeiro (ou a pesquisa foi excluída).
 * - `stale`: a versão bate, mas o plano saiu de um retrato velho. Uma resposta chegou (o
 *   modo restrito e o "apagar ou arquivar" mudam, RN-11) ou o status mudou (o slug fica
 *   fixo e a RN-01 passa a valer, RN-20). O serviço monta o plano de novo.
 */
export type SurveyUpdateResult = "saved" | "version" | "stale";

/**
 * Aplica o plano numa transação. Trava a linha da pesquisa antes de conferir: envios,
 * publicação e outros salvamentos esperam, então o que foi conferido continua valendo até
 * o fim. Fora de `saved`, nada é gravado.
 */
export function applySurveyUpdate(plan: SurveyUpdatePlan): Promise<SurveyUpdateResult> {
  return getDb().$transaction(async (tx) => {
    const [current] = await tx.$queryRaw<
      { version: number; status: SurveyStatus; deletedAt: Date | null }[]
    >`SELECT "version", "status", "deletedAt" FROM "Survey" WHERE "id" = ${plan.surveyId} FOR UPDATE`;
    if (!current || current.deletedAt || current.version !== plan.expectedVersion) {
      return "version";
    }
    const responseCount = await tx.surveyResponse.count({ where: { surveyId: plan.surveyId } });
    if (current.status !== plan.basedOn.status || responseCount !== plan.basedOn.responseCount) {
      return "stale";
    }
    await tx.survey.update({
      where: { id: plan.surveyId },
      data: { ...plan.survey, version: { increment: 1 } },
    });

    const now = new Date();
    if (plan.archiveOptionIds.length) {
      await tx.questionOption.updateMany({
        where: { id: { in: plan.archiveOptionIds } },
        data: { archivedAt: now },
      });
    }
    if (plan.deleteOptionIds.length) {
      await tx.questionOption.deleteMany({ where: { id: { in: plan.deleteOptionIds } } });
    }
    if (plan.archiveQuestionIds.length) {
      await tx.question.updateMany({
        where: { id: { in: plan.archiveQuestionIds } },
        data: { archivedAt: now },
      });
    }
    if (plan.deleteQuestionIds.length) {
      await tx.question.deleteMany({ where: { id: { in: plan.deleteQuestionIds } } });
    }
    for (const optionId of plan.relabelOptionIds) {
      await tx.questionOption.update({
        where: { id: optionId },
        data: { label: `~${optionId}` },
      });
    }

    for (const { id, options, ...question } of plan.questions) {
      let questionId = id;
      if (questionId) {
        await tx.question.update({ where: { id: questionId }, data: question });
      } else {
        questionId = (
          await tx.question.create({
            data: { ...question, surveyId: plan.surveyId },
            select: { id: true },
          })
        ).id;
      }
      for (const { id: optionId, ...option } of options) {
        if (optionId) await tx.questionOption.update({ where: { id: optionId }, data: option });
        else await tx.questionOption.create({ data: { ...option, questionId } });
      }
    }
    return "saved";
  }, updateTransactionOptions);
}

/** O grupo escolhido foi excluído entre a checagem e a gravação (FK de `groupId`). */
export function isMissingGroup(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003" &&
    JSON.stringify(error.meta ?? {}).includes("groupId")
  );
}

/** O slug pedido já foi usado por outra pesquisa (corrida entre dois salvamentos). */
export function isSlugConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    JSON.stringify(error.meta ?? {}).includes("slug")
  );
}

/**
 * Muda o status só se ele ainda for um dos `from` (RN-15). Devolve `false` se outra
 * requisição mudou antes: o serviço responde 409 em vez de sobrescrever.
 */
export async function changeStatus(
  surveyId: string,
  from: SurveyStatus[],
  data: { status: SurveyStatus; publishedAt?: Date; closedAt?: Date | null },
): Promise<boolean> {
  const { count } = await getDb().survey.updateMany({
    where: { id: surveyId, status: { in: from }, deletedAt: null },
    data,
  });
  return count === 1;
}

/** Exclusão lógica (RN-19). */
export async function softDeleteSurvey(surveyId: string): Promise<boolean> {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.survey.updateMany({
      where: { id: surveyId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) return false;
    // A solicitação aceita perderia a saída (nunca chegaria a DONE): volta para análise,
    // sem pesquisa ligada, e o administrador cria outra ou recusa (decisão de 06/12/2026).
    await tx.surveyRequest.updateMany({
      where: { surveyId, status: "ACCEPTED" },
      data: { status: "IN_REVIEW", surveyId: null },
    });
    return true;
  });
}

export type SurveyListFilters = {
  ownerId: string;
  status?: SurveyStatus;
  groupId?: string;
  q?: string;
  skip: number;
  take: number;
};

export type SurveyListRow = {
  id: string;
  title: string;
  slug: string;
  status: SurveyStatus;
  groupId: string | null;
  groupName: string | null;
  responseCount: number;
  lastResponseAt: Date | null;
  updatedAt: Date;
};

/**
 * Pesquisas não excluídas do dono, da última alteração para a mais antiga (RF-08).
 * Três consultas: página, total e a última resposta das pesquisas da página.
 */
export async function findSurveyPage(
  filters: SurveyListFilters,
): Promise<{ data: SurveyListRow[]; total: number }> {
  const where: Prisma.SurveyWhereInput = {
    ownerId: filters.ownerId,
    deletedAt: null,
    ...(filters.status && { status: filters.status }),
    ...(filters.groupId && { groupId: filters.groupId }),
    ...(filters.q && { title: { contains: filters.q, mode: "insensitive" } }),
  };
  const [rows, total] = await Promise.all([
    getDb().survey.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: filters.skip,
      take: filters.take,
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        groupId: true,
        updatedAt: true,
        group: { select: { name: true } },
        _count: { select: { responses: true } },
      },
    }),
    getDb().survey.count({ where }),
  ]);

  const last = rows.length
    ? await getDb().surveyResponse.groupBy({
        by: ["surveyId"],
        where: { surveyId: { in: rows.map((r) => r.id) } },
        _max: { submittedAt: true },
      })
    : [];
  const lastBySurvey = new Map(last.map((l) => [l.surveyId, l._max.submittedAt]));

  return {
    total,
    data: rows.map(({ group, _count, ...row }) => ({
      ...row,
      groupName: group?.name ?? null,
      responseCount: _count.responses,
      lastResponseAt: lastBySurvey.get(row.id) ?? null,
    })),
  };
}

export type ListedSurvey = {
  slug: string;
  title: string;
  description: string | null;
  questionCount: number;
};

/**
 * Vitrine (RF-20): publicadas, marcadas para a vitrine e não excluídas, da publicação mais
 * recente para a mais antiga. Usa o índice parcial `survey_listed_idx`.
 */
export async function findListedSurveys(page: {
  skip: number;
  take: number;
}): Promise<{ data: ListedSurvey[]; total: number }> {
  const where = { status: "PUBLISHED", isListed: true, deletedAt: null } as const;
  const [rows, total] = await Promise.all([
    getDb().survey.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      skip: page.skip,
      take: page.take,
      select: {
        slug: true,
        title: true,
        description: true,
        _count: { select: { questions: { where: { archivedAt: null } } } },
      },
    }),
    getDb().survey.count({ where }),
  ]);
  return {
    total,
    data: rows.map(({ _count, ...row }) => ({ ...row, questionCount: _count.questions })),
  };
}
