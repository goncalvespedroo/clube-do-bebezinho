# Pixels no `/admin/` — desenho

## Intenção e porquê

Instalar o pixel sem mexer no código nem publicar de novo. Quem anuncia cola
o ID no painel e a página passa a medir visitas e cliques para entrar no grupo.

## Metas

- Card "Pixels" no `/admin/`, sempre para o suporte e, com `PIXELS_PANEL`, para a cliente: Meta, TikTok e
  Google Analytics 4, cada um com ID e liga/desliga.
- Visita ao abrir a página e `Lead` no clique do botão, sem configurar nada.
- Modo de teste que mostra o que carregou e o que foi disparado.
- Os pixels só carregam depois do aceite no aviso de cookies.

## Não-metas / anti-metas

- API de Conversões e campo para scripts livres.
- Conversão do Google Ads (`AW-`), que exige também um rótulo.
- Nada aqui pode impedir a pessoa de entrar no grupo.

## Abordagens consideradas

1. **ID em `site.ts` (como era).** Exige build e deploy a cada troca.
2. **PHP montando a página inicial.** Tira a página do HTML estático.
3. **Página estática consulta `/medicao/` (escolhida).** O PHP devolve só os
   pixels ativos de `storage/pixels.json`. Se a consulta falhar, a página
   funciona sem medição.

## Decisões

- Só o ID é aceito, com formato validado: ninguém injeta script pelo painel.
- `metaPixelId` sai de `site.ts`, para existir uma fonte só.
- A rota não leva "pixel" no nome, que bloqueadores costumam filtrar.
- Recusar depois de aceitar apaga os cookies de medição e recarrega a página.
