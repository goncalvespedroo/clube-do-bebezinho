# CLAUDE.md: landing page de grupo de ofertas

Template base para landing pages de grupos de achadinhos/ofertas no WhatsApp. O público chega por tráfego pago, quase sempre pelo celular. A página tem um único objetivo: **fazer a pessoa tocar no botão e entrar no grupo**.

Cada cliente recebe uma cópia deste template, personalizada sob demanda. Site, domínio e hospedagem ficam na posse do cliente.

## Stack

- **Astro + Tailwind CSS**: geram HTML estático.
- **PHP puro**: só em `/entrar`, `/admin` e `/medicao`. Sem framework e sem Composer.
- **Arquivos JSON** na hospedagem do cliente guardam o link, a senha e os pixels. Sem banco de dados e sem serviço externo.
- **Hospedagem**: compartilhada com PHP (referência: Hostinger, painel hPanel).

Não adicionar React, Vue, biblioteca de animação, banco de dados ou outra dependência sem o Pedro aprovar.

## Fluxo principal

1. O anúncio aponta para a página. Esse endereço nunca muda.
2. A pessoa toca no botão, o pixel dispara `Lead` e o navegador segue para `/entrar/`.
3. `/entrar/` lê o link salvo em `storage/link.json` e redireciona para o convite.
4. Para trocar o convite, a cliente entra em `/admin/`, cola o link novo e salva. A troca vale na hora, sem build nem deploy.

## Estrutura

```text
src/
  config/site.ts        # textos, marketplaces, membros, SEO
  components/           # Hero, JoinButton, MarketplaceMarquee, MemberCount
  layouts/Base.astro    # head, metadados, pixels
  pages/index.astro
  pages/privacidade.astro # o que é coletado, sem pixel
  styles/global.css     # Tailwind e tokens de cor
public/
  images/               # logo, og-image, marketplaces
  entrar/index.php      # redirecionamento
  admin/index.php       # login, troca de link, pixels, troca de senha
  medicao/index.php     # pixels ligados, em JSON
  medicao/lead/         # Lead pelo servidor (API de Conversões)
  _lib/                 # funções PHP compartilhadas, acesso web bloqueado
storage/                # FORA da pasta pública e do Git
  link.json
  auth.json
  pixels.json           # criado ao salvar o primeiro pixel
  pixel-access.json     # plataformas que a cliente pode ver e trocar
  meta-token.json       # token da API de Conversões, se houver
storage.example/        # modelos sem dados reais
```

Na hospedagem, o conteúdo de `dist/` vai para `public_html/`, e `storage/` fica **ao lado** de `public_html/`, nunca dentro. Assim o caminho relativo é o mesmo no local e em produção.

## Regras de código

- Código, nomes de arquivos e variáveis em inglês. Exceção: rotas públicas (`/entrar`). Textos da interface em português do Brasil.
- Conteúdo que varia por cliente fica em `src/config/site.ts`. Nunca chumbar texto ou dados do cliente dentro de componente.
- Cores ficam como tokens em `global.css`. A base é neutra; **o Pedro define as cores ao montar cada página**. Se ele não disse quais, perguntar.
- Componentes pequenos, com uma responsabilidade cada. Não criar abstração para uso futuro.
- O convite do grupo não vai em `site.ts`: ele existe só em `storage/link.json`.

## Página

Ordem dos blocos:

1. Logo ou foto do grupo
2. Headline forte
3. Copy curta
4. Botão grande de entrar no grupo
5. Número de membros (opcional)
6. Faixa rolando com os marketplaces em que a pessoa trabalha

### Mobile first

- Projetar em 360 px e só depois adaptar para telas maiores.
- **Tudo em uma tela só**: no celular, a página inteira cabe sem rolar, do logo à faixa de marketplaces. Ninguém precisa descer para tocar no botão.
- Usar `100svh` como altura de referência, para a barra do navegador não cobrir o conteúdo.
- Testar em 360 × 640, inclusive nos navegadores internos do Instagram e do Facebook, que têm menos altura útil.
- Se não couber, encurtar a copy, reduzir a logo e os espaços ou desligar o número de membros. Nunca reduzir o botão nem o texto abaixo dos mínimos.
- Nunca travar a rolagem com `overflow: hidden`: com fonte ampliada ou celular deitado, o conteúdo precisa continuar acessível.
- Botão com pelo menos 48 px de altura e largura quase total no celular.
- Sem rolagem horizontal. Corpo de texto com pelo menos 16 px.

### Faixa de marketplaces

- Animação só com CSS, em loop contínuo.
- Parar a animação com `prefers-reduced-motion`.
- Mostrar só marketplaces em que o cliente trabalha de fato, sem sugerir que a página é oficial deles.

### Número de membros

- Desligado por padrão; ligado pela config.
- Usar apenas número real, informado pelo cliente. Nunca inventar membros, depoimentos, vagas restantes ou contagem regressiva.

## Pixels

- Meta, TikTok e Google Analytics (`G-`). Os IDs vêm de `storage/pixels.json`, salvos no `/admin/`, e a página os lê em `/medicao/`. Nunca em `site.ts` nem em componente.
- O suporte vê e troca todas as plataformas. A cliente só vê as que o suporte liberar no painel, uma a uma; por padrão, nenhuma. A escolha fica em `storage/pixel-access.json`.
- Liberar não liga nem desliga: pixel que a cliente não vê continua medindo, e o que ela salva nunca mexe nele. O token é sempre só do suporte.
- Aceitar só o ID, validado por plataforma em `_lib/pixels.php`. Nunca aceitar código ou script colado.
- Nenhum script de pixel carrega sem ID ligado no painel. A página não pede aceite de cookies, por exigência da cliente. Quem recusou no aviso antigo (`cookie-consent` no navegador) continua sem nenhum envio.
- Visita ao carregar; `Lead` no clique do botão, uma vez por clique (`generate_lead` no Google).
- Depois do evento, esperar cerca de 300 ms antes de navegar, para o envio não se perder. Se o pixel ainda estiver carregando, esperar até 1 s, nunca mais.
- Toque antes de o JavaScript carregar fica guardado por até 1 s e é repetido quando a medição está pronta. Sem JavaScript, o link funciona sem `Lead`.
- O botão é um link real (`<a href="/entrar/">`). Se o pixel, `/medicao/` ou o JavaScript falhar, ele continua funcionando.
- `/?teste-pixels=1` mostra o que carregou e o que foi disparado, e não sai da página.
- Nunca redirecionar para o grupo sem clique.
- Com token da Meta salvo, o `Lead` sai também pelo servidor (`/medicao/lead/`), com o mesmo `event_id` do navegador, nunca para quem recusou os cookies e sem atrasar a ida ao grupo. Se a Meta não responder ou der erro temporário, o servidor tenta até 3 vezes com o mesmo `event_id`.
- O token é secreto: só o suporte cadastra, fica em `storage/meta-token.json` e nunca aparece na tela, em `/medicao/`, no log nem no Git.

## `/entrar/`

- Ler `storage/link.json`, validar a URL e responder com `302` e `Cache-Control: no-store`.
- Aceitar apenas `https` com domínio público. `TRUSTED_INVITE_HOSTS`, em `_lib/config.php`, lista os domínios salvos direto (`chat.whatsapp.com`); qualquer outro só é salvo depois que a cliente confirma no `/admin/`, vendo o domínio de destino. Comparar o host exato, nunca com "contém".
- Se o arquivo sumir, estiver corrompido ou tiver link inválido, mostrar uma página de aviso amigável em português, sem erro técnico.
- Nunca aceitar o destino por parâmetro na URL.

Formato de `link.json`:

```json
{ "url": "https://chat.whatsapp.com/EXEMPLO", "updatedAt": "2026-01-01T12:00:00-03:00" }
```

## `/admin/`

Pensado para uma pessoa leiga, usando o celular. Três telas; a inicial tem um card por assunto:

1. **Login**: uma senha só, sem usuário.
2. **Painel**, com dois cards.
   - **Grupo do WhatsApp**: mostra o link atual, um campo para o novo e o botão Salvar. Confirma o sucesso com clareza e oferece "Testar link".
   - **Pixels**: um ID e um liga/desliga por plataforma, e "Testar pixels". O suporte vê tudo e, em cada uma, a chave que libera para a cliente. Ela vê só as liberadas; sem nenhuma, o card não aparece. Conferir a permissão também ao salvar.
     - A chave mostra a escolha ("Ligado" ou "Pausado"); o selo mostra o que está salvo e vale na página. Nada vale antes de salvar.
     - Os campos são sempre editáveis, com a chave ligada ou não. Pausar guarda o ID e o token. Ligar sem ID é recusado.
     - Depois de um erro, manter o que foi digitado, menos o token.
     - O aviso de alterações não salvas fica em `admin/panel.js`. Sem JavaScript, o formulário funciona e a chave diz "Ligar".
3. **Trocar senha**: senha atual, nova senha e confirmação.

Regras:

- Validar o link com a mesma função usada em `/entrar/`. Link inválido não substitui o atual. Link fora do WhatsApp só substitui depois da confirmação.
- Mensagens dizem o que houve e o que fazer, sem termo técnico.
- Senha esquecida: o hash é trocado manualmente em `storage/auth.json` pelo painel da hospedagem. Não há recuperação por e-mail.

## Segurança

- Senha guardada só como hash (`password_hash` / `password_verify`), com mínimo de 10 caracteres. Nunca em texto puro, no Git ou em log.
- Sem senha padrão: cada cliente começa com uma senha única, que troca no primeiro acesso.
- Limitar tentativas de login, com bloqueio temporário após erros seguidos.
- Sessão com cookie `HttpOnly`, `Secure` e `SameSite=Strict`; renovar o ID no login e expirar por inatividade.
- Trocar a senha encerra as outras sessões.
- Token CSRF em todo formulário e escape de tudo que for exibido (`htmlspecialchars`).
- Gravar JSON de forma atômica: arquivo temporário e depois `rename`, com trava.
- HTTPS obrigatório. `/admin/` com `noindex` e sem link na página pública.
- `display_errors` desligado em produção.
- `storage/` no `.gitignore`.
- Acesso de suporte do provedor: segunda senha, só do Pedro, aceita no login do `/admin/` junto com a da cliente. O hash fica em `public/_lib/support.php`, **fora do Git** (repositório público) e fora da web (`_lib` bloqueado); entra no site em todo build e é o mesmo para todas as clientes. O painel nunca escreve nesse arquivo, então a cliente não remove nem troca o acesso. Sessão amarrada ao hash usado, então as duas senhas não se derrubam. Logado como suporte, a tela de senha redefine a senha da cliente (confirmando com a senha de suporte) e marca o primeiro acesso dela. Gerar com `scripts/create-support.php`.

## Prévia do link e SEO

- `og:title` e `title`: o título que o Pedro definir.
- `og:image`: a logo do cliente em imagem de 1200 × 630, com URL absoluta e arquivo leve.
- Preencher também `og:description`, `og:url`, `description`, favicon e `lang="pt-BR"`.
- Conferir a prévia enviando o link no WhatsApp antes da entrega.

## Performance e acessibilidade

- Metas no celular: Lighthouse Performance ≥ 95 sem o pixel, LCP < 2,5 s, CLS < 0,1.
- Página com menos de 500 KB, sem contar o pixel.
- Imagens em AVIF ou WebP (exceto a `og:image`, em JPG ou PNG), com largura e altura definidas.
- No máximo uma família de fonte, hospedada no próprio site.
- Contraste AA, foco visível, `alt` nas imagens e HTML semântico.

## Comandos

```bash
npm install
npm run dev                          # só a página; PHP não roda aqui
npm run build
php -S localhost:8000 -t dist        # testa página, /entrar/ e /admin/
```

## Deploy

1. Rodar o build e testar com o servidor PHP local.
2. Enviar o conteúdo de `dist/` para `public_html/`.
3. **Só na primeira vez**, criar `storage/` ao lado de `public_html/`, com o link e o hash da senha.
4. Nos deploys seguintes, **nunca sobrescrever nem apagar `storage/`**: isso desfaria a troca de link ou de senha da cliente.

## Pronto para entregar quando

- [ ] No celular, a página inteira cabe na tela sem rolar
- [ ] O botão leva ao grupo certo no Android e no iPhone
- [ ] Visita e `Lead` aparecem em cada plataforma com pixel ligado
- [ ] A troca de link pelo `/admin/` vale na hora
- [ ] Link inválido é recusado e o anterior continua valendo
- [ ] Sem `link.json`, `/entrar/` mostra o aviso
- [ ] A troca de senha funciona e a senha antiga deixa de entrar
- [ ] `storage/` não abre pelo navegador
- [ ] A prévia no WhatsApp mostra logo e título corretos
- [ ] As metas de performance foram medidas
- [ ] A cliente trocou o link sozinha uma vez, pelo celular
