# Modelo de dados

Gerado a partir de `prisma/schema.prisma`. `RateLimitBucket` guarda os contadores do limite por IP e não se liga às outras tabelas.

```mermaid
erDiagram
  User ||--o{ Survey : "é dono"
  User ||--o{ SurveyGroup : "é dono"
  User |o--o{ SurveyResponse : "responde com login"
  User ||--o{ SurveyRequest : "solicita"
  SurveyGroup |o--o{ Survey : "agrupa (0 ou 1)"
  Survey ||--o{ Question : "tem"
  Survey ||--o{ SurveyResponse : "recebe"
  Survey |o--o| SurveyRequest : "atende"
  Question ||--o{ QuestionOption : "tem"
  Question ||--o{ Answer : "é respondida em"
  SurveyResponse ||--o{ Answer : "contém"
  Answer ||--o{ AnswerSelection : "escolhe"
  QuestionOption ||--o{ AnswerSelection : "é escolhida em"

  User {
    uuid id PK "mesmo id do Supabase"
    string email UK
    enum role "ADMIN ou USER"
  }
  Survey {
    string id PK
    string slug UK "fixo após publicar"
    enum status "DRAFT, PUBLISHED, CLOSED"
    int version "controle de edição (RN-17)"
    datetime deletedAt "exclusão lógica"
  }
  Question {
    string id PK
    enum type "4 tipos (D-04)"
    int position
    datetime archivedAt "removida com respostas"
  }
  QuestionOption {
    string id PK
    string label
    decimal value "escala e sim/não"
    datetime archivedAt
  }
  SurveyResponse {
    string id PK
    string respondentKey "hash do cookie"
    string idempotencyKey UK
    datetime submittedAt
  }
  Answer {
    string id PK
    string textValue
  }
  SurveyRequest {
    string id PK
    enum status "PENDING até DONE ou REJECTED"
  }
```
