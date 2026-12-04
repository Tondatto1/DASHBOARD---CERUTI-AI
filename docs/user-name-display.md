# Padronização visual de nomes

O Dashboard formata nomes apenas no momento da apresentação. `src/dashboard/user-name.ts` centraliza três helpers:

- `formatFullName` normaliza espaços e capitalização, mantendo `de`, `da`, `do`, `das`, `dos` e `e` em minúsculas quando intermediários.
- `formatShortName` exibe os dois primeiros nomes significativos; preposições permanecem junto ao nome. Se o nome abreviado colidir com outro nome da mesma lista, mostra o nome completo.
- `getInitials` deriva iniciais dos mesmos nomes significativos e ignora as preposições para manter coerência com a forma abreviada.

Nomes com capitalização mista intencional (por exemplo, `McDonald`) e siglas curtas em maiúsculas são preservados. Acentos e nomes compostos com hífen ou apóstrofo são mantidos.

Calendário, sidebar, seletores compactos e cards de desempenho usam a forma abreviada quando há espaço limitado, com nome completo acessível via rótulo e tooltip. Perfil, gestão da equipe, escolhas de responsável e detalhes continuam exibindo o nome completo formatado. Identificadores, busca e dados enviados às APIs continuam usando os valores originais; essa camada não modifica o registro da pessoa nem payloads.

Contextos de cliente, cobrança, contrato e informações financeiras não passam por esses helpers.
