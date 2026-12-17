# Indique & Ganhe — Porto Prime

Escopo: campanha exclusiva de indicação entre motoboys. Não modifica Stripe, Asaas, checkout, despacho nem cálculo do saldo. Usa `BONUS_CREDIT` e as chaves únicas da carteira atual.

## Regras

- Padrão: indicador R$30, indicado R$20, 20 entregas em 30 dias corridos a partir da primeira aprovação pelo Admin.
- Apenas novos cadastros de motoboy podem aderir. O código é vinculado na mesma transação da criação da conta. CPF normalizado único, proibição de autoindicação e telefones iguais.
- Aprovação existente permanece obrigatória. Código não cria sessão e não libera entregas.
- Meta, valores e prazo são congelados na adesão. Mudanças e pausa só afetam novas adesões.
- Conta de ambos precisa estar ativa e aprovada para receber bônus.
- Entrega válida: pedido DELIVERED, pagamento PAID, sem cancelamento, reembolso ou crédito de compensação; `deliveredAt` entre aprovação e prazo inclusive; crédito DELIVERY_CREDIT existente; cliente diferente dos dois participantes. Cada pedido conta uma vez.
- Um worker isolado a cada 15 segundos verifica até 100 indicações, ordenadas pela última consulta. Retoma após reinícios. Atingir a meta dentro do prazo garante elegibilidade mesmo se o worker executar depois do prazo.
- Dois créditos e estado PAID são atômicos, com bloqueio da indicação e chaves únicas `courier-referral:<id>:inviter/invitee`. Falha de gravação reverte ambos. Nunca refaz créditos já concluídos.
- Não estorna automaticamente bônus depois de pagos: novas políticas de estorno ou análise comportamental exigem outro escopo. Estas verificações reduzem fraude; não detectam toda combinação entre pessoas distintas.

## Configuração

No Admin, abra **Indique & Ganhe**. Valores e ativação já vêm configurados. Informe a URL HTTPS pública da API, incluindo `/api`, para gerar links clicáveis de convite. Em desenvolvimento, use o Cloudflare Tunnel atual; uma URL estável é necessária em produção.

O link público mostra convite e botão `portoprime://invite?code=...`. No aplicativo Android/iOS instalado, o código é guardado e preenchido no cadastro normal. Se o app ainda não estiver instalado, o código pode ser digitado após a instalação. Não há atribuição automática através da instalação da loja (deferred deep link).

Compartilhamento pelo WhatsApp inclui código, link quando configurado e regras atuais. A tela mostra até 200 indicações recentes; totais abrangem todo o histórico. Dados de CPF/telefone não são expostos nessa tela. Configuração e lista administrativa exigem sessão ADMIN atual.

## Instalação

Instalador compara cada arquivo modificado com o ZIP fornecido, mantém backup dos arquivos e lockfiles e recusa versões divergentes. Roda instalação de dependências, geração Prisma, testes de campanha, build da API/Admin e análise/testes Flutter antes de aplicar o SQL.

`prisma/referrals.sql` cria somente as quatro tabelas da campanha, seus índices e uma configuração padrão; é transacional e idempotente. `prisma/install-referrals.mjs` usa o DATABASE_URL existente sem exibí-lo. O schema inclui os modelos correspondentes. Não executa `db push`, reset, seed ou migrações anteriores.

Se a validação falhar, fontes e lockfiles são restaurados. Se as tabelas já tiverem sido criadas numa execução anterior, permanecem preservadas; não há exclusão de dados financeiros. O instalador não altera `.env`.

Testes PostgreSQL embarcado (PGlite) cobrem crédito, rollback, reexecução, pausas, identidade, elegibilidade, prazo e isolamento entre contas. PGlite serializa transações; não substitui teste de carga em PostgreSQL com múltiplas conexões. Testes Flutter verificam estados e acessibilidade dos cartões. Validar links Android/iOS em aparelhos e servidor público antes de disponibilizar a campanha aos usuários.
