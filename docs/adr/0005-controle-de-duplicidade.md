# 0005. Controle de respostas duplicadas (D-05)

- **Status:** aceita
- **Data:** 19/10/2026

## Contexto

Pesquisa pública sem controle vira votação em massa. Bloquear demais impede respostas legítimas de pessoas na mesma rede.

## Decisão

Um envio por pesquisa: por conta, com login; por cookie de respondente, sem login. Somam-se um limite de 10 envios por minuto por IP e pesquisa e uma chave de idempotência por envio (RN-14). IP e cookie só são gravados em hash com `RESPONDENT_KEY_SECRET`.

## Consequências

Duplo clique ou rede instável não duplicam envios. Quem limpa os cookies consegue responder de novo; é um limite aceito para uma pesquisa anônima. Nenhum dado de identificação fica legível no banco.
