# Catálogo V4 no app existente

O fluxo público/visitante e a home autenticada reutilizam EspecialidadesEmBreve.
A conta especial de review permanece isolada. Consulta geral de R$ 49,90 não foi modificada.

- GET /api/especialistas/v4/catalogo: resposta `{ok:true,especialistas:[...]}` contendo somente profissionais V4 ativos, públicos, oficialmente verificados e com acesso criado. Cada registro contém id numérico, especialidade, nome_exibicao, crm, uf, rqe, bio opcional, foto_url opcional e modalidades [{id,valor_centavos}]. Foto aceita somente o objeto first-party `https://arquivos.consultaja24h.com.br/especialistas/{id}_{timestamp}.{jpg|jpeg|png|webp}`.
- A opção vídeo depende de modalidade explicitamente liberada e flag de catálogo `video_liberado:true`, que deve permanecer falsa/ausente até homologação completa.
- POST /api/especialistas/solicitacoes mantém o contrato manual existente, acrescentando especialista_id opcional para escolha explícita. O servidor precisa confirmar identidade, especialidade, publicação e modalidade, e nunca redirecionar unilateralmente o pedido. Em falha de transporte, retry usa mesmo UUID enquanto a tela permanece montada.
- Catálogo vazio ou indisponível não revela perfis legados ou promete horários. Mantém solicitação manual por especialidade, sem cobrança e com consentimento, com preço de referência R$119,90 para chat. Se não houver foto genuína, apresenta iniciais.
- O app não consulta horários públicos legados e não gera cobrança/reserva. O histórico especializado e fluxo de acesso pós-pagamento precisam da integração V4 completa antes do OTA.

Validação: node --test scripts/test-specialist-catalog.mjs; tsc --noEmit; expo export nativo iOS e Android. Smoke do componente real em Chrome/React Native Web com rede simulada (mobile 390px): seleção, perfil, ocultação de vídeo, consentimento, envio direcionado com ID correto e catálogo vazio. Não foi executada consulta ou cobrança real, nem instalado o bundle em aparelho.
