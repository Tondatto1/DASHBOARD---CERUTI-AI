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

Use uma organização de staging autorizada e um CSV/XLSX de teste sem dados reais de clientes. Selecione no máximo 25 linhas de dados e 1 MiB. Confira schema e mapeamento, revise a prévia, defina explicitamente `CREATE`, `LINK_EXISTING` ou `SKIP` para cada entidade em cada linha, e confirme para executar. O frontend reenvia arquivo, aba, mapeamento, decisões, origem e `confirmed=true`; retries de resultado incerto repetem o mesmo conteúdo com a mesma `Idempotency-Key`.

O endpoint `/openapi` não faz parte do fluxo da interface. A homologação depende da estabilidade dos quatro endpoints de importação e de acesso autenticado a staging. O backend reanalisa o arquivo e revalida sessão, organização e permissões no execute; a prévia nunca é usada como autorização de escrita.
