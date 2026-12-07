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
