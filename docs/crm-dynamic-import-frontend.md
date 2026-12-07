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

Use uma organização de staging autorizada e um CSV/XLSX de teste sem dados reais de clientes. Os limites de linhas e bytes são carregados de `schema.executionLimits`; a interface não mantém um limite de tamanho/linhas próprio. Confira mapeamento e prévia, revise as amostras e os problemas estruturados por número da linha, e confirme para executar. Registros `VALID` recebem `CREATE` como decisão proposta pela prévia; linhas ambíguas ou inválidas continuam sujeitas às decisões e validações do servidor. O frontend reenvia arquivo, aba, mapeamento, decisões, origem, `confirmed=true` e `Idempotency-Key`; retries de resultado incerto repetem exatamente a mesma tentativa.

## Limites do contrato atual

O fluxo ativo é server-side e utiliza somente os quatro endpoints acima. A prévia não retorna valores normalizados para todas as linhas, `reviewVersion`/`reviewDigest`, candidatos detalhados de registros existentes, operações de correção/ignorados, jobs persistentes, histórico/listagem de importações, relatório para download ou eventos de notificação. Por isso, a grade exibe valores apenas das amostras retornadas pela análise; para as demais linhas, informa que a amostra não está disponível. Problemas devem ser corrigidos no arquivo de origem e reanalisados. Não há tela de histórico nem acompanhamento após fechar o fluxo. O vínculo existente fica disponível somente quando um identificador externo está mapeado, sem entrada manual de IDs ou busca inventada.

As opções Pipedrive, HubSpot, Salesforce e Zoho identificam arquivos exportados e predefinem o namespace de origem. Não estabelecem conexão direta com esses produtos. A etapa de resultado é baseada exclusivamente na resposta síncrona de `/execute`; não representa um job persistente.

O modal legado de importação local ainda existe dentro do componente antigo `CRMView`, que não está montado pela navegação atual. A toolbar CRM ativa abre `CRMServerView` e passa explicitamente `mode="server"`. Não habilite o caminho legado como callsite operacional.

O endpoint `/openapi` não faz parte do fluxo da interface. A homologação depende da estabilidade dos quatro endpoints de importação e de acesso autenticado a staging. O backend reanalisa o arquivo e revalida sessão, organização e permissões no execute; a prévia nunca é usada como autorização de escrita.
