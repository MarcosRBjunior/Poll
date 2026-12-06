# 0019. E-mails de login pelo Brevo

- **Status:** aceita
- **Data:** 30/11/2026

## Contexto

No plano gratuito, o envio padrão do Supabase não deixa editar o modelo (o código não aparece), manda uns 2 e-mails por hora e só para a equipe do projeto.

## Decisão

O Supabase de produção envia os e-mails de login pelo SMTP do Brevo (gratuito, 300 por dia, sem domínio próprio). Os modelos "Magic Link" e "Confirm signup" mostram só o código, em português, válido por 10 minutos.

## Consequências

Qualquer pessoa recebe o código. Sem domínio próprio, o e-mail pode cair no spam; com um domínio, dá para trocar pelo Resend só na configuração do Supabase, sem mexer no código.
