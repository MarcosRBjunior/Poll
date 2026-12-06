# Máquinas de estado

Este documento reúne todos os estados que o app guarda, explícitos (uma coluna `status`) e implícitos (combinações de colunas, cookies e estado de tela). Para cada máquina, lista as invariantes, a tabela de transições e quem faz cada mudança. A segunda parte registra os estados inválidos que o código realmente alcança, com a prova e o estado da correção.

Convenções: "guarda" é a condição conferida **no banco**, no mesmo comando que grava (por exemplo, um `updateMany` com `where`). Uma condição conferida só num "retrato" lido antes não protege contra outra requisição no meio. O Postgres roda em READ COMMITTED.

## Parte 1 — Máquinas

### M1. Ciclo de vida da pesquisa (`Survey.status`, `deletedAt`, `publishedAt`)

Estado = `status` × `deletedAt` (excluída ou não). `publishedAt` registra se já houve uma publicação (fixa o slug). `closedAt` acompanha `CLOSED`.

| De                    | Evento                 | Para             | Guarda no banco                                    | Erro se a guarda falha     | Código                        |
| --------------------- | ---------------------- | ---------------- | -------------------------------------------------- | -------------------------- | ----------------------------- |
| —                     | criar (`POST`)         | `DRAFT`, v1      | —                                                  | —                          | `insertSurvey`                |
| `DRAFT`               | publicar               | `PUBLISHED`      | `status = DRAFT`, `deletedAt IS NULL`, `version` validada | 409 `INVALID_TRANSITION` ou `VERSION_CONFLICT` | `publishDraft`                |
| `PUBLISHED`           | encerrar               | `CLOSED`         | `status = PUBLISHED`, `deletedAt IS NULL`          | 409 `INVALID_TRANSITION`   | `changeStatus`                |
| `CLOSED`              | reabrir                | `PUBLISHED`      | `status = CLOSED`, `deletedAt IS NULL`             | 409 `INVALID_TRANSITION`   | `changeStatus`                |
| qualquer              | excluir                | excluída         | `deletedAt IS NULL`; na mesma transação, solicitação `ACCEPTED` ligada volta a `IN_REVIEW` | 404                        | `softDeleteSurvey`            |
| `PUBLISHED`, `CLOSED` | voltar a `DRAFT`       | —                | não existe rota                                    | —                          | RN-15                         |
| excluída              | qualquer               | —                | toda leitura filtra `deletedAt`                    | 404                        | RN-19                         |

Invariantes:

- I1.1 `PUBLISHED` ou `CLOSED` ⇒ `publishedAt` preenchido. `CLOSED` ⇒ `closedAt` preenchido.
- I1.2 Depois do primeiro `publishedAt`, o `slug` não muda (RN-20).
- I1.3 Só `PUBLISHED` e não excluída aceita resposta nova (RN-04). Ou seja: **nenhuma `SurveyResponse` tem `submittedAt` depois de a pesquisa sair de `PUBLISHED`**, salvo se ela for reaberta.
- I1.4 Pesquisa `PUBLISHED` ou `CLOSED` sempre cumpre RN-01/RN-02 (título, ≥ 1 pergunta ativa, ≥ 2 opções ativas por pergunta de escolha): a publicação valida exatamente a `version` que publica, e salvar uma pesquisa já publicada valida de novo (422 `NOT_PUBLISHABLE`, decisão de 06/12/2026).
- I1.5 Excluída é terminal: nada a restaura (D-08).

### M2. Versão da edição (`Survey.version`)

| De  | Evento                          | Para | Guarda                                   | Erro                    |
| --- | ------------------------------- | ---- | ---------------------------------------- | ----------------------- |
| v   | salvar com `version = v`        | v+1  | `version = v`, `deletedAt IS NULL`       | 409 `VERSION_CONFLICT`  |
| v   | salvar com `version ≠ v`        | v    | conferido antes, no retrato              | 409 `VERSION_CONFLICT`  |
| v   | publicar                        | v    | só publica se a versão ainda é a validada | 409 `VERSION_CONFLICT` |
| v   | encerrar, reabrir               | v    | não muda a versão                        | —                       |

- I2.1 Um salvamento só grava se nenhum outro gravou desde a leitura que o cliente usou (RN-17).
- I2.2 O salvamento trava a linha da pesquisa (`SELECT … FOR UPDATE`) e confere, além da versão, se o status e o número de respostas ainda são os do retrato de onde o plano saiu. Se não forem, o plano é refeito (até 3 vezes; depois, 409).

### M3. Modo da edição: livre × restrito (implícito: `count(SurveyResponse) > 0`)

| Estado   | Condição         | Pode                                                        | Não pode (422 `EDIT_NOT_ALLOWED`)       |
| -------- | ---------------- | ----------------------------------------------------------- | --------------------------------------- |
| livre    | 0 respostas      | tudo: apagar, trocar tipo e valor numérico                  | —                                       |
| restrito | ≥ 1 resposta     | corrigir texto, adicionar, reordenar; remover vira arquivar | trocar tipo; trocar valor numérico      |

A passagem livre → restrito acontece **num envio**, não numa ação do administrador. Restrito nunca volta a livre (resposta é imutável e não se apaga). Por isso o salvamento confere o número de respostas dentro da sua transação (I2.2).

- I3.1 Pergunta com `Answer` nunca é apagada nem muda de tipo. Opção com `AnswerSelection` nunca é apagada nem muda de valor (RN-11). O banco garante metade: as FKs `Answer → Question` e `AnswerSelection → QuestionOption` são `NO ACTION`, então apagar falha. Trocar tipo ou valor o banco não impede.

### M4. Pergunta e opção (`archivedAt`)

| De      | Evento                      | Para       | Condição                                  |
| ------- | --------------------------- | ---------- | ----------------------------------------- |
| —       | salvar item novo            | ativa      | —                                         |
| ativa   | remover no construtor       | apagada    | sem respostas no item                     |
| ativa   | remover no construtor       | arquivada  | com respostas no item                     |
| arquivada | qualquer                  | —          | terminal: não volta ao formulário         |

- I4.1 Formulário público e validação do envio usam só itens ativos (RN-05 a RN-08). Resultados mostram também os arquivados, marcados como removidos.
- I4.2 Rótulo único entre as opções ativas da pergunta (RN-03, índice único parcial). O salvamento troca rótulos passando por `~{id}`.

### M5. Envio de resposta (`SurveyResponse`)

Por respondente e pesquisa: **não respondeu → respondeu**. Não existe volta (RN-09).

| De             | Evento                        | Para / resposta                   | Guarda                                                  |
| -------------- | ----------------------------- | --------------------------------- | ------------------------------------------------------- |
| não respondeu  | envio válido                  | respondeu, 201                    | UNIQUE `(surveyId, respondentKey)` e `(surveyId, userId)` |
| respondeu      | repetição com a mesma chave   | respondeu, 200 com o mesmo id     | UNIQUE `idempotencyKey`                                 |
| respondeu      | envio com outra chave         | 409 `ALREADY_RESPONDED`           | UNIQUEs acima                                           |
| qualquer       | pesquisa `CLOSED`             | 409 `SURVEY_CLOSED`               | relido sob `FOR SHARE` na transação da gravação         |
| qualquer       | rascunho ou excluída          | 404                               | relido sob `FOR SHARE` na transação da gravação         |
| qualquer       | pergunta ou opção não ativa   | 422 `UNKNOWN_QUESTION`/`UNKNOWN_OPTION` | estrutura relida sob `FOR SHARE`                  |

- I5.1 Uma resposta por conta (com login) e uma por cookie, por pesquisa (D-05, RN-14).
- I5.2 Gravação atômica: resposta, `Answer` e `AnswerSelection` juntas ou nada (RF-04).
- I5.3 Toda `Answer` e `AnswerSelection` aponta para pergunta e opção que estavam **ativas e com o mesmo tipo e valor** quando a resposta foi gravada.
- I5.4 O envio trava a linha da pesquisa em modo compartilhado (`FOR SHARE`) e valida status e respostas contra o que releu ali. Encerrar, excluir, publicar e salvar mudam essa linha, então nunca acontecem no meio de um envio.
- Pela ordem da spec 8.3, a pesquisa encerrada (passo 4) é conferida antes da chave de idempotência (passo 5). Repetir um envio que deu certo depois que a pesquisa foi encerrada devolve 409, não 200. É o comportamento especificado; o formulário mostra "não aceita mais respostas" e a resposta original continua gravada.

### M6. Solicitação (`SurveyRequest.status`, `surveyId`)

| De                    | Evento                                   | Para       | Guarda                                                           | Quem          |
| --------------------- | ---------------------------------------- | ---------- | ---------------------------------------------------------------- | ------------- |
| —                     | criar                                    | `PENDING`  | < 3 no dia, contado sob trava por usuário (`pg_advisory_xact_lock`) | usuário    |
| `PENDING`             | analisar                                 | `IN_REVIEW`| `status = PENDING`                                               | administrador |
| `PENDING`/`IN_REVIEW` | aceitar à mão                            | `ACCEPTED` | `status = de`                                                    | administrador |
| `PENDING`/`IN_REVIEW` | criar pesquisa a partir dela             | `ACCEPTED` | `surveyId IS NULL`, `status IN (PENDING, IN_REVIEW)`             | administrador |
| `PENDING`/`IN_REVIEW` | recusar (com nota)                       | `REJECTED` | `status = de`                                                    | administrador |
| `ACCEPTED`            | publicar a pesquisa ligada               | `DONE`     | na transação da publicação                                       | automático    |
| `ACCEPTED`            | concluir à mão (exige pesquisa ligada)   | `DONE`     | `status = ACCEPTED`                                              | administrador |
| `ACCEPTED`            | excluir a pesquisa ligada                | `IN_REVIEW`, sem pesquisa | na transação da exclusão                          | automático    |
| `REJECTED`, `DONE`    | qualquer                                 | —          | terminais                                                        | —             |

- I6.1 `DONE` ⇒ existe pesquisa ligada. O link aparece para quem pediu só se a pesquisa está publicada ou encerrada e não excluída.
- I6.2 `ACCEPTED` sempre tem saída: com a pesquisa ligada viva, publicar leva a `DONE`; se ela é excluída, a solicitação volta a `IN_REVIEW` (decisão de 06/12/2026).

### M7. Grupo da pesquisa (`Survey.groupId`)

Sem grupo ↔ em um grupo (D-07). Excluir o grupo desliga as pesquisas (FK `SET NULL`, RN-21). Ligar confere que o grupo é do administrador e depois grava; se o grupo for excluído nesse meio-tempo, a FK falha e a resposta é o mesmo 422 no campo `groupId`.

### M8. Janela do limite por IP (`RateLimitBucket`)

Por chave `responses:{surveyId}:{hash do IP}`: janela fixa de 1 minuto, contador 1…n. Um único `INSERT … ON CONFLICT DO UPDATE` soma e devolve o total, então é atômico sob concorrência. Acima de 10, 429 com `Retry-After`. Janelas com mais de um dia são apagadas no mesmo comando.

### M9. Papel do usuário (`User.role`)

Recalculado em todo login pelo `ADMIN_EMAIL` (upsert pelo id do Supabase). `USER` ↔ `ADMIN` muda só trocando a variável e entrando de novo. Toda rota de gestão confere o papel no servidor.

### M10. Estados de tela

| Tela                 | Estados                                                                 | Observações                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login                | `idle` → `pending(github \| email \| code)` → `error` ou saída; e-mail enviado guarda `sentTo` | O navegador confere o código; `POST /api/auth/complete` espelha o usuário.                                                                         |
| Construtor           | `idle`, `saving`, `saved`, `published`, `conflict`, `error`; `isDirty`   | Guarda a `version` da última resposta do `PUT`. "Publicar" salva e depois publica. Conflito pede recarregar.                                                        |
| Formulário de resposta | `idle`, `sending`, `error(retry)`; rascunho no `localStorage`         | A mesma `idempotencyKey` vale para todas as tentativas do preenchimento, e o rascunho a guarda junto: repetir depois de queda de rede não duplica. Sucesso apaga o rascunho. |

Nenhum estado de tela é fonte de verdade: tudo que importa é gravado e conferido no servidor.

## Parte 2 — Estados inválidos alcançáveis

Cada defeito tem um teste de regressão em `tests/integration/state-races.test.ts`. O teste coloca a outra requisição exatamente entre a leitura e a gravação (um gancho na função de leitura do repositório; o banco é o Postgres real). Em produção a janela é de dezenas de milissegundos, mas qualquer usuário a abre sem querer: duas abas, um clique duplo, uma repetição automática. Antes da correção, todos os testes falhavam; o resultado observado está na coluna "Antes".

| #   | Impacto | Defeito                                                                                                | Antes                                    | Invariante | Issue | Estado    |
| --- | ------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ---------- | ----- | --------- |
| E2  | alto    | Salvamento com retrato de "0 respostas" troca o valor de opção que acabou de ser respondida, ou apaga item respondido | valor trocado sem erro; ou 500 (`P2003`) | I3.1, I5.3 | #40   | corrigido |
| E1  | alto    | Resposta gravada depois de encerrar ou excluir a pesquisa                                              | 201                                      | I1.3       | #40   | corrigido |
| E1b | médio   | Envio contra opção apagada no meio do envio                                                            | 500 (`P2003`)                            | I5.3       | #40   | corrigido |
| E3  | médio   | Publicar publica uma versão que ninguém validou (até vazia); slug muda depois de publicado             | publicada vazia; slug trocado            | I1.2, I1.4 | #41   | corrigido |
| E7  | médio   | Salvar pesquisa publicada sem perguntas, ou com pergunta de escolha com menos de 2 opções              | aceito; formulário vazio aceita envio    | I1.4       | #41   | corrigido |
| E4  | médio   | Excluir pesquisa ligada a solicitação `ACCEPTED` deixa a solicitação sem saída                         | presa em `ACCEPTED`                      | I6.2       | #42   | corrigido |
| E5  | baixo   | Pedidos simultâneos passam do limite de 3 solicitações por dia                                         | mais de 1 aceito com 2 já feitos         | M6         | #42   | corrigido |
| E6  | baixo   | Ligar pesquisa a grupo excluído no meio do salvamento                                                  | 500 (`P2003`)                            | M7         | #43   | corrigido |

### E1 e E1b — envio × status e estrutura

**Causa.** `submitResponse` lia a pesquisa (`findSurveyBySlug`), conferia status e respostas contra esse retrato e gravava com `insertResponse`, que não conferia nada de novo. Se a pesquisa fosse encerrada ou excluída entre as duas coisas, a resposta era gravada mesmo assim. Se a opção escolhida fosse apagada no meio, a FK falhava e o respondente via 500 em vez de "a pesquisa mudou".

**Correção.** `insertResponse` abre uma transação, trava a linha da pesquisa com `FOR SHARE`, relê status e estrutura ativa e chama a validação do serviço (passos 4, 7 e 8 da spec 8.3) antes de gravar. Toda mudança de status ou de estrutura começa alterando essa linha, então espera o envio terminar, ou o envio espera ela. A checagem de status continua antes da transação, como resposta rápida no caso comum; as perguntas e opções são conferidas só dentro dela.

### E2 — salvamento × envio (o mais grave)

**Causa.** `updateSurvey` montava o plano a partir de um retrato com `responseCount`. Com 0, o plano era "livre": podia trocar tipo e valor e apagar itens. Um envio gravado depois da leitura e antes da transação do salvamento tornava o plano inválido:

- trocar o valor numérico de uma opção respondida gravava sem erro, e a média e a mediana passavam a mentir sobre respostas antigas;
- apagar a opção ou a pergunta respondida batia na FK `NO ACTION` e o salvamento respondia 500.

**Correção.** `applySurveyUpdate` trava a linha (`FOR UPDATE`) e confere versão, status e número de respostas antes de gravar. Se o retrato envelheceu, devolve `stale` sem gravar nada, e o serviço relê e monta o plano de novo: a troca de tipo ou valor vira 422 `EDIT_NOT_ALLOWED` e a remoção vira arquivamento.

### E3 e E7 — publicar × salvar, e pesquisa publicada sempre publicável

**Causa.** `publishSurvey` validava RN-01/RN-02 no retrato e chamava `publishDraft`, que guardava só `status = DRAFT`: um salvamento de outra aba no meio (por exemplo, removendo todas as perguntas) era publicado sem validação. No sentido inverso, `updateSurvey` decidia recalcular o slug quando o retrato tinha `publishedAt` vazio; se a publicação acontecesse no meio, o slug mudava depois de publicado e o link já divulgado virava 404. Além disso, sem corrida nenhuma, salvar uma pesquisa já publicada aceitava deixá-la sem perguntas.

**Correção.**
- `publishDraft` só publica a `version` validada; se outra aba salvou no meio, 409 `VERSION_CONFLICT`.
- O salvamento trata mudança de status como retrato velho (I2.2): refaz o plano com o slug já fixo.
- Decisão de 06/12/2026, registrada na RN-01 da spec: salvar pesquisa publicada ou encerrada exige RN-01/RN-02 (422 `NOT_PUBLISHABLE`, com o erro no campo).

### E4 e E5 — solicitações

**Causa.** `softDeleteSurvey` não mexia na solicitação ligada. Uma solicitação `ACCEPTED` não podia ir para `REJECTED` (RN-22), nem para `DONE` (a pesquisa excluída nunca será publicada), nem ser ligada a outra pesquisa (`insertSurvey` só liga `PENDING`/`IN_REVIEW`). `createRequest` contava e depois inseria, em comandos separados, e pedidos simultâneos liam a mesma contagem.

**Correção.**
- Decisão de 06/12/2026, registrada na RN-22: excluir a pesquisa devolve a solicitação `ACCEPTED` a `IN_REVIEW`, sem pesquisa, na mesma transação.
- Contar e inserir acontecem numa transação sob `pg_advisory_xact_lock` por usuário.

### E6 — grupo excluído no meio

**Causa.** `assertGroup` conferia o grupo e o salvamento gravava `groupId` depois; um grupo excluído no meio fazia a FK falhar com 500. **Correção.** O `P2003` do `groupId` vira o mesmo 422 no campo, ao criar e ao salvar.

### Registrado, sem correção

- **Criar pesquisa duas vezes.** Se a rede cai depois de o servidor gravar o `POST /api/v1/surveys`, salvar de novo cria um segundo rascunho (não há chave de idempotência na criação). Só o administrador é afetado e o rascunho extra pode ser excluído.
- **`closedAt` alguns milissegundos antes da última resposta.** O horário de encerramento é calculado antes de o comando esperar um envio em andamento, então a última resposta pode ter `submittedAt` poucos milissegundos depois de `closedAt`. Não muda os resultados.
- **Repetição depois de encerrar.** Pela ordem da spec 8.3, repetir com a mesma chave um envio que deu certo, depois que a pesquisa foi encerrada, devolve 409 e não 200 (ver M5).
