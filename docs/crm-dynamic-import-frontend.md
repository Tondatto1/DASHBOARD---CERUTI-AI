# Importação dinâmica CRM no Dashboard

O assistente fica no botão **Importar** da toolbar do Pipeline/Negócios finalizados e usa a sessão e a organização já selecionadas no Dashboard. Ele chama `GET /dashboard/crm/imports/schema`, depois `POST /analyze`, `POST /preview` e, somente após confirmação explícita, `POST /execute`.

## Executar localmente

No PowerShell, dentro da pasta do Dashboard:

```powershell
bun install
$env:VITE_API_PROXY_TARGET = "http://127.0.0.1:3101"
bun run dev
```

Para usar a API de staging pelo proxy Vite já configurado:

```powershell
$env:VITE_API_PROXY_TARGET = "https://staging-api.ceruti.ia.br"
bun run dev
```

Abra `http://localhost:3000` e autentique-se pelo fluxo normal do Dashboard. A configuração não adiciona token nem autenticação própria; o helper HTTP compartilhado envia a sessão bearer e os cookies. O cliente da importação envia `x-organization-id` da organização ativa.

## Homologar com dados sintéticos

Use uma organização de staging autorizada e um CSV/XLSX sintético, sem dados reais de clientes. Os limites de linhas e bytes de análise são lidos de `schema.limits`; os limites de execução são lidos separadamente de `schema.executionLimits`. A análise pode aceitar um arquivo que a execução não aceita. A interface mostra os dois limites e bloqueia a execução fora do teto informado pelo servidor. Confira mapeamento e prévia, revise as amostras e os problemas associados ao `row` estruturado da API, escolha explicitamente uma ação para cada registro elegível e confirme. O V1 não propõe `CREATE` automaticamente. O frontend reenvia arquivo, aba, mapeamento, decisões, origem, `confirmed=true` e `Idempotency-Key`; retries de resultado incerto repetem exatamente a mesma tentativa.

## Limites do contrato atual

O fluxo ativo é server-side e utiliza somente os quatro endpoints acima. A prévia não retorna valores normalizados para todas as linhas, `reviewVersion`/`reviewDigest`, candidatos detalhados de registros existentes, operações de correção/ignorados, jobs persistentes, histórico/listagem de importações, relatório para download ou eventos de notificação. Por isso, a grade exibe valores apenas das amostras retornadas pela análise; para as demais linhas, informa que a amostra não está disponível. Problemas devem ser corrigidos no arquivo de origem e reanalisados. Não há tela de histórico nem acompanhamento após fechar o fluxo. O vínculo existente fica disponível somente quando um identificador externo está mapeado, sem entrada manual de IDs ou busca inventada.

As opções Pipedrive, HubSpot, Salesforce e Zoho identificam arquivos exportados e predefinem o namespace de origem. Não estabelecem conexão direta com esses produtos. A etapa de resultado é baseada exclusivamente na resposta síncrona de `/execute`; não representa um job persistente.

O componente legado ainda contém implementação de importação local, inclusive substituição integral da base, mas o wrapper público do modal o mantém em modo somente exportação. A navegação atual monta `CRMServerView`, que passa explicitamente `mode="server"`. Assim, nenhum callsite operacional do Dashboard oferece o caminho local ou destrutivo. A exportação permanece disponível e neutraliza prefixos de fórmula de planilha sem modificar os valores armazenados no CRM.

Resultados `REUSED` significam que um registro existente foi reutilizado; os campos existentes não foram atualizados. A interface usa “Registros reutilizados” para não sugerir atualização.

O endpoint `/openapi` não faz parte do fluxo da interface. A homologação depende da estabilidade dos quatro endpoints de importação e de acesso autenticado a staging. O backend reanalisa o arquivo e revalida sessão, organização e permissões no execute; a prévia nunca é usada como autorização de escrita.

## Dependências de V2

O contrato atual não oferece sessões persistentes, revisão paginada/editável, valores normalizados para todas as linhas, correção com revalidação, busca de candidatos de duplicidade, execução parcial, jobs assíncronos, progresso consultável, retomada após fechar o fluxo, histórico de importações ou relatórios. A interface V1 não simula essas capacidades nem usa dados sintéticos em produção. Integrá-las exige endpoints e schemas oficiais da evolução de backend.

## Demonstração local de UX do Importador V2

Há um harness visual separado em `dev/crm-import-v2-demo.html` e `dev/crm-import-v2-demo.tsx`, com componentes em `src/components/crm/import-v2/`. Para executá-lo localmente, rode `npm run dev` e abra `http://localhost:3000/dev/crm-import-v2-demo.html`. O seletor do cabeçalho percorre 20 cenários sintéticos; a URL aceita `?scenario=review-row-pending` para abrir uma revisão específica. A página contém o aviso **DEMONSTRAÇÃO LOCAL — SEM API**. Ela não chama o cliente V1/V2, `fetch` ou APIs, e não usa armazenamento do navegador. O build normal do Dashboard não inclui esse HTML como entrada; confirme a saída de `dist` nas validações.

A demonstração concentra as três etapas de produto (Enviar, Conferir e Concluir), revisão tabular com colunas derivadas da planilha fictícia, filtro/busca, detalhes de linha, uma pendência estruturada na linha 19, confirmação e resultado explicitamente simulado. Os controles de edição/ajuste existem somente no harness e não alteram dados operacionais. “Corrigir valor” é uma interação demonstrativa; ainda não existe correção nem revalidação no V1.

`CrmDynamicFieldRenderer` utiliza `field.id` estável para associação dos valores e distingue campos nativos de personalizados. Renomear um campo nativo muda somente seu rótulo de exibição, preservando `semanticKey` e relação. `CrmFieldCustomizationPanel` demonstra as ações de estrutura para OWNER; SELLER recebe somente a orientação de editar valores de registros autorizados, sem controles de configuração global. Estado é mantido apenas em memória e se perde ao atualizar a página. Ainda não existe contrato de persistência dos campos personalizados, ordem, visibilidade, arquivamento ou edição de valores.

Componentes úteis para integração futura: `ImportV2Demo` reúne estados visuais e pode ser separado em shell/upload/review/result após estabilização dos contratos; `CrmDynamicFieldRenderer` e `CrmFieldCustomizationPanel` são componentes de apresentação; `field-model.ts` é um modelo puro e local da demonstração; `demo-fixtures.ts` contém somente fixtures sintéticas. Nenhum deles está conectado aos modais operacionais. Os modais reais continuam sendo `CRMServerDealDetailModal` para oportunidades e o painel de cliente hospedado em `CRMServerView`; `CRMDealDetailModal` pertence ao fluxo legado e `CRMColumnManagerModal` administra colunas do pipeline, não campos dinâmicos.

Antes de integrar, a API precisa homologar contratos de sessão/revisão, valores autorizados por linha, identificação estável de campos, schema e permissões OWNER/SELLER, criação/renomeação/ordenação/visibilidade/arquivamento, edição e revalidação, busca de referências, duplicidades, confirmação versionada, execução/recuperação e resultado. Esta preparação visual não afirma suporte do backend nem substitui a V1 operacional.
