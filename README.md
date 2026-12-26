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

1. Em `src/config/site.ts`: domínio em `url`, ID em `metaPixelId` e número real em `memberCount`, se for usar.
2. Convite inteligente funciona sem configurar nada: o painel mostra o domínio e pede confirmação antes de salvar. Para dispensar a confirmação, incluir o domínio em `TRUSTED_INVITE_HOSTS`, em `public/_lib/config.php`.
3. Enviar o conteúdo de `dist/`, com os arquivos ocultos `.htaccess`, para `public_html/`. Enviar `storage/` só na primeira vez, ao lado de `public_html/`.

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
