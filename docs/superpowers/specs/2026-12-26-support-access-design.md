# Acesso de suporte (provedor) — desenho

## Intenção e porquê

O Pedro entrega e hospeda a landing page para cada cliente. Ele quer um
acesso permanente de suporte ao `/admin/`: entra com a **senha dele**, sem
saber a senha da cliente, e a cliente **não consegue remover nem trocar**
esse acesso pelo painel. Serve para dar manutenção (trocar o link,
destravar, redefinir a senha dela) sem depender da cliente.

## Metas

- Uma segunda senha, só do Pedro, aceita no login do `/admin/`.
- Permanente: a cliente não tem como apagá-la pelo painel.
- Igual para todas as clientes (uma senha de suporte, não uma por cliente).
- Suporte pode trocar o link e redefinir a senha da cliente.

## Não-metas / anti-metas

- Não é recuperação de senha por e-mail.
- Não expor o hash em repositório público.
- A sessão da cliente e a do suporte não se derrubam entre si.

## Restrições

- O painel só escreve em `storage/`; nunca nos arquivos de código
  (`_lib/`, `admin/`). É isso que torna o acesso irremovível pelo painel.
- O repositório é **público** → o hash não pode ser versionado.

## Abordagens consideradas

1. **Hash num arquivo de código versionado (`config.php`).** Simples e
   irremovível pelo painel, mas o hash iria para o Git público. Descartada
   pela exposição.
2. **Variável de ambiente.** Chata na hospedagem compartilhada (hPanel) e
   fora do padrão do projeto, que não usa `.env`. Descartada.
3. **Arquivo de código fora do Git (escolhida).** `public/_lib/support.php`
   no `.gitignore`, carregado por `config.php` se existir. Fica na cópia de
   trabalho do Pedro e entra no site em todo build/deploy; nunca vai ao
   Git, nunca é servido na web (`_lib/.htaccess` bloqueia), e o painel não
   o escreve. Gerado por `scripts/create-support.php "senha"`.

## Como fica

- `config.php` define `SUPPORT_PASSWORD_HASH` a partir de `support.php` se o
  arquivo existir; senão, vazio (recurso desligado). Demo do GitHub Pages
  não tem o arquivo → desligado.
- Login aceita a senha da cliente **ou** a de suporte. A sessão é amarrada
  ao hash usado (`sessionKey`), então trocar a senha da cliente não derruba
  o suporte, e vice-versa.
- Sessão de suporte ignora o `mustChange` do primeiro acesso da cliente.
- Na tela de troca de senha, o suporte **redefine a senha da cliente**:
  confirma com a própria senha de suporte, define a nova senha da cliente e
  marca `mustChange` para a cliente criar a dela no próximo acesso. A senha
  de suporte só muda editando `support.php` e republicando.
- O painel mostra "Acesso de suporte" quando o Pedro está logado como tal.

## Deixado ao builder

- Texto exato das telas e estilo do selo "Acesso de suporte".
