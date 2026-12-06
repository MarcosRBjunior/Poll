import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGroup, deleteGroup } from "@/features/groups/service";
import { createRequest, updateRequestByAdmin } from "@/features/requests/service";
import { submitResponse } from "@/features/responses/service";
import {
  closeSurvey,
  deleteSurvey,
  getSurveyDetail,
  publishSurvey,
  updateSurvey,
  type SurveyDetail,
} from "@/features/surveys/service";
import { createUser, db, resetDatabase } from "../fixtures/db";
import { createPublishedSurvey, validBody, type PublishedSurvey } from "../fixtures/surveys";

// Corridas entre requisições (docs/estados.md). O Postgres é real; só a leitura do
// "retrato" da pesquisa ganha um gancho, para a outra requisição acontecer exatamente
// entre a leitura e a gravação, sem depender de sorte com o relógio.
const hooks = vi.hoisted(() => ({
  afterPublicRead: null as null | (() => Promise<unknown>),
  afterEditRead: null as null | (() => Promise<unknown>),
  afterGroupCheck: null as null | (() => Promise<unknown>),
}));

async function runOnce(key: keyof typeof hooks) {
  const hook = hooks[key];
  hooks[key] = null;
  if (hook) await hook();
}

vi.mock("@/features/responses/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/responses/repository")>();
  return {
    ...actual,
    findSurveyBySlug: async (slug: string) => {
      const survey = await actual.findSurveyBySlug(slug);
      await runOnce("afterPublicRead");
      return survey;
    },
  };
});

vi.mock("@/features/surveys/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/surveys/repository")>();
  return {
    ...actual,
    findSurveyForEdit: async (id: string) => {
      const survey = await actual.findSurveyForEdit(id);
      await runOnce("afterEditRead");
      return survey;
    },
    groupBelongsTo: async (groupId: string, ownerId: string) => {
      const found = await actual.groupBelongsTo(groupId, ownerId);
      await runOnce("afterGroupCheck");
      return found;
    },
  };
});

let adminId: string;
let s: PublishedSurvey;

beforeEach(async () => {
  hooks.afterPublicRead = null;
  hooks.afterEditRead = null;
  hooks.afterGroupCheck = null;
  await resetDatabase();
  adminId = (await createUser({ role: "ADMIN" })).id;
  s = await createPublishedSurvey({ ownerId: adminId });
});

function submit(body: unknown = validBody(s)) {
  return submitResponse({
    slug: s.survey.slug,
    body,
    respondentToken: randomUUID(),
    ip: `10.1.0.${Math.floor(Math.random() * 250)}`,
  });
}

/** Corpo do PUT a partir do detalhe salvo, com uma alteração aplicada. */
function toBody(detail: SurveyDetail, change: (q: SurveyDetail["questions"]) => unknown[]) {
  const active = detail.questions
    .filter((q) => !q.archivedAt)
    .map((q) => ({ ...q, options: q.options.filter((o) => !o.archivedAt) }));
  return {
    version: detail.version,
    title: detail.title,
    description: detail.description,
    isListed: detail.isListed,
    questions: change(active),
  };
}

const errorCode = (promise: Promise<unknown>) =>
  promise.then(
    () => "ok",
    (error: { code?: string }) => error.code ?? String(error),
  );

describe("envio × status (RN-04)", () => {
  it("encerrar entre a leitura e a gravação: o envio é recusado com 409 e nada é gravado", async () => {
    hooks.afterPublicRead = () => closeSurvey(adminId, s.survey.id);
    expect(await errorCode(submit())).toBe("SURVEY_CLOSED");
    expect(await db.surveyResponse.count()).toBe(0);
  });

  it("excluir entre a leitura e a gravação: o envio vira 404 e nada é gravado", async () => {
    hooks.afterPublicRead = () => deleteSurvey(adminId, s.survey.id);
    expect(await errorCode(submit())).toBe("NOT_FOUND");
    expect(await db.surveyResponse.count()).toBe(0);
  });
});

describe("envio × edição da estrutura (RN-05 a RN-08, RN-11)", () => {
  it("opção apagada entre a leitura e a gravação: 422 UNKNOWN_OPTION, não 500", async () => {
    hooks.afterPublicRead = async () => {
      const detail = await getSurveyDetail(adminId, s.survey.id);
      await updateSurvey(
        adminId,
        s.survey.id,
        toBody(detail, (qs) =>
          qs.map((q) =>
            q.id === s.q.tools.id
              ? { ...q, options: q.options.filter((o) => o.id !== s.o.jest.id) }
              : q,
          ),
        ),
      );
    };
    expect(await errorCode(submit())).toBe("UNKNOWN_OPTION");
    expect(await db.surveyResponse.count()).toBe(0);
  });

  it("resposta gravada depois de o salvamento ler 0 respostas: trocar o tipo vira 422", async () => {
    const detail = await getSurveyDetail(adminId, s.survey.id);
    hooks.afterEditRead = () => submit();
    const result = await errorCode(
      updateSurvey(
        adminId,
        s.survey.id,
        toBody(detail, (qs) =>
          qs.map((q) =>
            q.id === s.q.framework.id ? { ...q, type: "SHORT_TEXT", options: [] } : q,
          ),
        ),
      ),
    );
    expect(result).toBe("EDIT_NOT_ALLOWED");
    const framework = await db.question.findUniqueOrThrow({ where: { id: s.q.framework.id } });
    expect(framework.type).toBe("SINGLE_CHOICE");
    expect(await db.answerSelection.count({ where: { optionId: s.o.react.id } })).toBe(1);
  });

  it("resposta gravada depois de o salvamento ler 0 respostas: mudar o valor numérico vira 422", async () => {
    const detail = await getSurveyDetail(adminId, s.survey.id);
    hooks.afterEditRead = () => submit();
    const result = await errorCode(
      updateSurvey(
        adminId,
        s.survey.id,
        toBody(detail, (qs) =>
          qs.map((q) =>
            q.id === s.q.framework.id
              ? { ...q, options: q.options.map((o) => ({ ...o, value: "5" })) }
              : q,
          ),
        ),
      ),
    );
    expect(result).toBe("EDIT_NOT_ALLOWED");
    const react = await db.questionOption.findUniqueOrThrow({ where: { id: s.o.react.id } });
    expect(react.value).toBeNull();
  });

  it("resposta gravada depois de o salvamento ler 0 respostas: a opção removida é arquivada, não apagada", async () => {
    const detail = await getSurveyDetail(adminId, s.survey.id);
    hooks.afterEditRead = () => submit();
    await updateSurvey(
      adminId,
      s.survey.id,
      toBody(detail, (qs) =>
        qs.map((q) =>
          q.id === s.q.tools.id
            ? { ...q, options: q.options.filter((o) => o.id !== s.o.jest.id) }
            : q,
        ),
      ),
    );
    const jest = await db.questionOption.findUniqueOrThrow({ where: { id: s.o.jest.id } });
    expect(jest.archivedAt).not.toBeNull();
    expect(await db.answerSelection.count({ where: { optionId: s.o.jest.id } })).toBe(1);
  });
});

describe("publicar × salvar (RN-01, RN-17, RN-20)", () => {
  async function draft() {
    await db.survey.update({
      where: { id: s.survey.id },
      data: { status: "DRAFT", publishedAt: null },
    });
    return getSurveyDetail(adminId, s.survey.id);
  }

  it("salvamento entre a validação e a publicação: não publica a versão que ninguém validou", async () => {
    const detail = await draft();
    hooks.afterEditRead = () =>
      updateSurvey(
        adminId,
        s.survey.id,
        toBody(detail, () => []),
      );
    expect(await errorCode(publishSurvey(adminId, s.survey.id))).toBe("VERSION_CONFLICT");
    const saved = await db.survey.findUniqueOrThrow({ where: { id: s.survey.id } });
    expect(saved.status).toBe("DRAFT");
  });

  it("pesquisa publicada continua publicável ao salvar: sem perguntas vira 422", async () => {
    const detail = await getSurveyDetail(adminId, s.survey.id);
    await expect(
      updateSurvey(
        adminId,
        s.survey.id,
        toBody(detail, () => []),
      ),
    ).rejects.toMatchObject({ code: "NOT_PUBLISHABLE", details: [{ path: "questions" }] });
    expect(await db.question.count({ where: { surveyId: s.survey.id, archivedAt: null } })).toBe(4);
  });

  it("publicação entre a leitura e a gravação do salvamento: o slug não muda depois de publicado", async () => {
    const detail = await draft();
    hooks.afterEditRead = () => publishSurvey(adminId, s.survey.id);
    await updateSurvey(adminId, s.survey.id, {
      ...toBody(detail, (qs) => qs),
      title: "Título novo depois de publicar",
    });
    const saved = await db.survey.findUniqueOrThrow({ where: { id: s.survey.id } });
    expect(saved.status).toBe("PUBLISHED");
    expect(saved.title).toBe("Título novo depois de publicar");
    expect(saved.slug).toBe(s.survey.slug);
  });
});

describe("solicitações (RF-21, limite de 3 por dia)", () => {
  it("pedidos simultâneos não passam do limite diário", async () => {
    const userId = (await createUser()).id;
    const body = { topic: "Ferramentas de teste", goal: "Saber o que usam." };
    await createRequest(userId, body);
    await createRequest(userId, body);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => errorCode(createRequest(userId, body))),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(await db.surveyRequest.count({ where: { requesterId: userId } })).toBe(3);
  });
});

describe("solicitação ligada a pesquisa excluída (RN-22)", () => {
  it("volta para IN_REVIEW sem pesquisa e pode ser atendida de novo ou recusada", async () => {
    const userId = (await createUser()).id;
    const request = await createRequest(userId, {
      topic: "Ferramentas de teste",
      goal: "Saber o que usam.",
    });
    await db.surveyRequest.update({
      where: { id: request.id },
      data: { status: "ACCEPTED", surveyId: s.survey.id },
    });
    await deleteSurvey(adminId, s.survey.id);
    const saved = await db.surveyRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(saved).toMatchObject({ status: "IN_REVIEW", surveyId: null });
    await expect(
      updateRequestByAdmin(request.id, { status: "REJECTED", adminNote: "Fora do tema." }),
    ).resolves.toMatchObject({ status: "REJECTED" });
  });
});

describe("grupo (RN-21)", () => {
  it("grupo excluído entre a checagem e a gravação: 422 no campo, não 500", async () => {
    const group = await createGroup(adminId, { name: "Grupo que some" });
    const detail = await getSurveyDetail(adminId, s.survey.id);
    hooks.afterGroupCheck = () => deleteGroup(adminId, group.id);
    await expect(
      updateSurvey(adminId, s.survey.id, { ...toBody(detail, (qs) => qs), groupId: group.id }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", details: [{ path: "groupId" }] });
  });
});
