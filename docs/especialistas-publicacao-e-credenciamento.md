# Especialistas: regras de credenciamento e publicação

Status: requisitos para a integração futura. Não é migração aplicada nem autorização de produção. A homologação Review usa perfis, horários e credenciais fictícios.

## Identificação e catálogo

- Identificação do médico na listagem e no perfil: nome registrado, identificação profissional, CRM/UF nº e RQE nº associado à especialidade anunciada. Não publicar especialidade sem verificação do RQE correspondente.
- Usar nome registrado no CRM; nome social/de exibição como complemento, respeitando dados oficiais e direitos aplicáveis.
- Lista compacta: foto autorizada, nome, especialidade, CRM/UF e RQE; disponibilidade imediata ou próximo horário; ação Ver perfil.
- Perfil detalhado: biografia, formação, residência, áreas de atuação, horários e modalidades realmente oferecidas. Não afirmar título de especialista em tema que não possua registro correspondente.
- Áreas clínicas (por exemplo, ansiedade ou TDAH no adulto) são temas de atuação, não qualificações profissionais adicionais.
- Não utilizar promessa de resultado, superlativos ou depoimentos como política editorial da plataforma. O CFM admite determinados compartilhamentos de elogios com condições; a decisão de não os usar é uma opção mais conservadora da plataforma.
- Identificar também a pessoa jurídica e o responsável técnico nos locais cabíveis. Revisão final do diretor técnico antes do lançamento.

## Permissões e aprovação no servidor (a implementar)

- Identidade profissional, número(s) CRM/UF, especialidade(s) e RQE(s): edição/publicação exclusivamente pelo administrador autorizado, após conferência no registro profissional. Registrar quando e por quem foi verificado.
- Médico pode criar rascunho de foto, biografia, formação, residência e temas de atuação. Nenhuma alteração vai ao catálogo público até moderação/aprovação administrativa; mantém-se a última revisão aprovada, ou perfil oculto se não houver revisão.
- Permissões validadas pelo backend, não apenas escondendo controles da interface. Adotar auditoria de alterações, revalidação e possibilidade de ocultar/revogar publicação.
- Perfis sem credencial verificada, sem aprovação ou suspensos não aparecem no catálogo público, inclusive por acesso direto à API.
- Não permitir que o profissional aprove o próprio perfil por edição de requisição.

## Dados e integração

- Auditar o esquema real existente antes de qualquer migração; aproveitar os campos existentes, sem sobrescrever dados ou expor informações privadas.
- Modelar credenciais verificadas por especialidade e CRM/UF (não assumir relação 1:1 entre médico e RQE).
- Campos editoriais com revisão publicada e rascunho distinto: bio, formação, residência, áreas de atuação, foto, status de aprovação, aprovado_por e aprovado_em. Considerar estrutura de revisões separada em vez de colunas sobrescritas.
- A área pública recebe apenas campos aprovados e credenciais verificadas. A disponibilidade vem do servidor; não anunciar especialidades sem profissionais publicados.
- Testes necessários: edição indevida de credenciais; alteração de bio sem aprovação; revisão aprovada; suspensão; RQE incompatível; catálogo com só perfis elegíveis; acesso direto à API negado aos perfis ocultos.
- Antes de lançar: validar iOS e Android reais, pagamento e atendimento ponta a ponta, privacidade, permissões e moderação. Não enviar OTA público nem ativar especialistas para pacientes comuns nesta fase.

## Referências oficiais

- Resolução CFM nº 2.336/2023, art. 4º e 5º: https://portal.cfm.org.br/wp-content/uploads/2024/06/Resolucao-n-2.336-23.pdf
- Manual de Publicidade Médica do CFM: https://portal.cfm.org.br/wp-content/uploads/2024/03/Manual-de-publicidade-completo.pdf
