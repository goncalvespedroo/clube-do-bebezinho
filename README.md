# Clube do Bebezinho

Landing page do grupo de ofertas no WhatsApp, com painel para a cliente trocar o link. As regras do projeto estão no [CLAUDE.md](CLAUDE.md).

## Rodar

Precisa de Node 22.18+ e PHP 8.1+.

```bash
npm install
npm run dev                          # só a página
npm run build
php scripts/create-storage.php "https://chat.whatsapp.com/..."   # só na primeira vez
php -d opcache.enable=0 -S localhost:8000 -t dist   # página, /entrar/ e /admin/
```

`create-storage.php` cria `storage/` e mostra a senha do primeiro acesso uma única vez. No primeiro login, a cliente é obrigada a trocá-la.

## Verificar

```bash
npm run lint
npm run typecheck
npm test                             # os testes do painel usam o PHP; PHP_BIN aponta outro binário
```

## Antes de publicar

1. Em `src/config/site.ts`: domínio em `url` e número real em `memberCount`, se for usar.
2. Convite inteligente funciona sem configurar nada: o painel mostra o domínio e pede confirmação antes de salvar. Para dispensar a confirmação, incluir o domínio em `TRUSTED_INVITE_HOSTS`, em `public/_lib/config.php`.
3. Enviar o conteúdo de `dist/`, com os arquivos ocultos `.htaccess`, para `public_html/`. Enviar `storage/` só na primeira vez, ao lado de `public_html/`.

## Pixels

Em `/admin/`, no card **Pixels**, cole o ID de cada plataforma, ligue a chave e salve. Vale na hora, sem build.

A chave é a sua escolha; o selo abaixo do nome é o que vale na página agora: **Rodando na página**, **Pausado, não está medindo** ou **Sem ID**. Ele só muda depois de **Salvar pixels**. Pausar guarda o ID e o token, então dá para colar o ID hoje e ligar depois. Para remover, apague o ID, deixe pausado e salve.

A página mede a visita e o toque no botão (`Lead`; no Google, `generate_lead`). **Testar pixels** abre a página mostrando o que carregou e o que foi enviado; o teste envia eventos de verdade.

### Quais plataformas aparecem

`PIXEL_OPTIONS`, em `public/_lib/config.php`, lista as plataformas deste site: `'meta'`, `'tiktok'` e `'google'`. Mude a lista, rode o build e publique. Quem fica de fora some do painel e para de medir, mas o que já estava salvo volta quando a plataforma volta para a lista. Sem `'meta'`, o token e o envio pelo servidor também ficam desligados.

### API de Conversões da Meta (token)

No acesso de suporte, o card **Pixels** tem o campo do token, gerado no Gerenciador de Eventos (Configurações do pixel). Com ele, o `Lead` sai também pelo servidor, em `/medicao/lead/`. O navegador e o servidor mandam o mesmo `event_id`, e a Meta conta um só. Sem token, tudo funciona só pelo navegador.

O token é secreto: fica em `storage/meta-token.json`, nunca volta para a tela e vale para um pixel só. Trocar o ID da Meta apaga o token. A versão da API fica em `META_GRAPH_URL`, em `public/_lib/config.php`.

### Quem troca os pixels

Trocar pixel pelo painel é um extra: com `PIXELS_PANEL = false`, em `public/_lib/config.php`, só o acesso de suporte vê esse card. Para liberar para a cliente, mude para `true`, rode o build e publique. Os pixels já salvos funcionam nos dois casos. Essa opção não depende de `PIXEL_OPTIONS`: uma decide quem vê o card, a outra o que aparece nele.

Com algum pixel ligado, a página mostra o aviso de cookies e só mede quem aceita. Os IDs ficam em `storage/pixels.json`.

## Senha esquecida

Gere um hash com `php -r 'echo password_hash("nova-senha", PASSWORD_DEFAULT);'` e cole em `passwordHash`, no `storage/auth.json` da hospedagem.

## Acesso de suporte

Segunda senha, só sua, que entra no mesmo `/admin/` junto com a da cliente. Você não sabe a senha dela, ela não sabe a sua, e ela não remove o seu acesso pelo painel.

```bash
php scripts/create-support.php "sua-senha-de-suporte"   # cria public/_lib/support.php (fora do Git)
```

O arquivo `support.php` não vai para o Git e entra no site em todo build. Depois de criá-lo, rode o build e publique. Logado como suporte, você troca o link e pode redefinir a senha da cliente. Para trocar a senha de suporte, rode o comando de novo e republique.

## Prévia para compartilhar

Cada envio para a `main` publica uma demonstração no GitHub Pages: https://goncalvespedroo.github.io/clube-do-bebezinho/. Ela mostra só a página, sem PHP e sem painel, e o botão abre um aviso de demonstração. Não use esse endereço em anúncio.
