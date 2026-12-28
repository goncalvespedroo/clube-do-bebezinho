<?php

declare(strict_types=1);

/** Closed eye while the password is hidden, open eye while it is visible. */
const EYE_ICONS = '<svg class="eye-closed" viewBox="0 0 24 24" aria-hidden="true">'
    . '<path d="M2.5 9.5c2.2 3.3 5.5 5 9.5 5s7.3-1.7 9.5-5M12 14.5V18M7.2 13.6 5.6 16.7M16.8 13.6l1.6 3.1M3.9 11.3 2 13.5M20.1 11.3l1.9 2.2"/></svg>'
    . '<svg class="eye-open" viewBox="0 0 24 24" aria-hidden="true">'
    . '<path d="M2.5 12C4.7 8 8 6 12 6s7.3 2 9.5 6c-2.2 4-5.5 6-9.5 6s-7.3-2-9.5-6z"/>'
    . '<circle cx="12" cy="12" r="3"/></svg>';

function hiddenFields(string $action): string
{
    return '<input type="hidden" name="action" value="' . e($action) . '">'
        . '<input type="hidden" name="csrf" value="' . e($_SESSION['csrf']) . '">';
}

function passwordField(
    string $name,
    string $label,
    string $placeholder,
    string $autocomplete,
    string $hint = ''
): string {
    $describedBy = $hint === '' ? '' : ' aria-describedby="' . $name . '_hint"';
    $hintHtml = $hint === '' ? '' : '<p class="hint" id="' . $name . '_hint">' . e($hint) . '</p>';

    return '<label for="' . $name . '">' . e($label) . '</label>' . $hintHtml
        . '<div class="password"><input type="password" id="' . $name . '" name="' . $name
        . '" placeholder="' . e($placeholder) . '" autocomplete="' . $autocomplete . '" autocapitalize="none" spellcheck="false" required'
        . $describedBy . '>'
        . '<button type="button" data-toggle-password="' . e($label) . '" aria-controls="' . $name
        . '" hidden>' . EYE_ICONS . '</button></div>';
}

function logoutForm(): string
{
    return '<form method="post" action="/admin/">' . hiddenFields('logout')
        . '<button class="text-link" type="submit">Sair</button></form>';
}

function renderLoginScreen(?string $error): void
{
    renderPage('Entrar no painel', '<section class="card"><h1>Painel do grupo</h1>'
        . alertBox($error, 'error')
        . '<form method="post" action="/admin/">' . hiddenFields('login')
        . passwordField('password', 'Senha', 'Digite sua senha', 'current-password')
        . '<button class="button" type="submit">Entrar</button></form></section>');
}

/** @param array<string, string> $alerts Card => trusted HTML of its messages. */
function renderHomeScreen(array $alerts, string $typedUrl, bool $showTypedPixels): void
{
    $supportBadge = isSupport() ? '<p class="support-badge">Acesso de suporte</p>' : '';
    $passwordLabel = isSupport() ? 'Redefinir senha da cliente' : 'Trocar senha';

    renderPage('Painel', '<h1>Painel</h1>' . $supportBadge
        . groupCard($alerts['group'] ?? '', $typedUrl)
        . (canManagePixels() ? pixelsCard($alerts['pixels'] ?? '', $showTypedPixels) : '')
        . '<nav><a class="text-link" href="/admin/?screen=password">' . e($passwordLabel) . '</a>'
        . logoutForm() . '</nav>');
}

function groupCard(string $alerts, string $typedUrl): string
{
    $current = currentInviteUrl();
    $currentHtml = $current === null
        ? '<p class="current">Nenhum link válido salvo. Cole um abaixo para o botão voltar a funcionar.</p>'
        : '<p class="current">' . e($current) . '</p>'
            . '<a class="button secondary" href="/entrar/" target="_blank" rel="noopener">Testar link</a>';

    return '<section class="card" id="group"><h2 class="card-title">Grupo do WhatsApp</h2>' . $alerts
        . '<h3>Link atual</h3>' . $currentHtml
        . '<form method="post" action="/admin/">' . hiddenFields('change_link')
        . '<label for="url">Novo link</label>'
        . '<p class="hint" id="url_hint">Cole o convite do WhatsApp ou o link do seu convite inteligente.</p>'
        . '<input type="text" inputmode="url" id="url" name="url" value="' . e($typedUrl) . '"'
        . ' placeholder="https://chat.whatsapp.com/..." autocomplete="off" autocapitalize="none"'
        . ' spellcheck="false" aria-describedby="url_hint" required>'
        . '<button class="button" type="submit">Salvar link</button></form></section>';
}

/** Text of the saved situation, which is what is valid on the page now. */
function pixelStatus(?array $saved): string
{
    return match ($saved['active'] ?? null) {
        true => 'Rodando na página',
        false => 'Pausado, não está medindo',
        null => 'Sem ID',
    };
}

/**
 * The switch shows the choice and the status shows what is saved. After a refused save, the
 * fields keep what was typed. data-saved lets panel.js tell what is still not saved.
 */
function pixelField(string $platform, array $settings, ?array $saved, bool $showTyped): string
{
    $savedId = $saved['id'] ?? '';
    $isRunning = $saved['active'] ?? false;
    $id = $showTyped ? postText($platform . '_id') : $savedId;
    $isOn = $showTyped ? postText($platform . '_active') === '1' : $isRunning;

    // Without JavaScript the text of the switch never changes, so it names the action, not the state.
    return '<div class="pixel" role="group" aria-labelledby="' . $platform . '_name">'
        . '<div class="pixel-header"><h3 id="' . $platform . '_name">' . e($settings['label']) . '</h3>'
        . '<label class="switch"><input type="checkbox" role="switch" name="' . $platform . '_active" value="1"'
        . ' data-saved="' . ($isRunning ? '1' : '') . '" aria-labelledby="' . $platform . '_name ' . $platform . '_switch"'
        . ' aria-describedby="' . $platform . '_status"' . ($isOn ? ' checked' : '') . '>'
        . '<span id="' . $platform . '_switch" data-switch-text="state">Ligar</span></label></div>'
        . '<p id="' . $platform . '_status" class="pixel-status' . ($isRunning ? ' running' : '') . '">'
        . pixelStatus($saved) . '</p>'
        . '<p class="hint" id="' . $platform . '_hint">' . e($settings['hint']) . '</p>'
        . '<input type="text" name="' . $platform . '_id" value="' . e($id) . '" data-saved="' . e($savedId) . '"'
        . ' placeholder="Cole o ID aqui" aria-label="' . e($settings['idOf']) . '"'
        . ' aria-describedby="' . $platform . '_hint" autocomplete="off" autocapitalize="none" spellcheck="false">'
        . (isSupport() ? clientAccessSwitch($platform, $showTyped) : '')
        . '</div>';
}

/** Only for the support: lets the client see and change this platform. */
function clientAccessSwitch(string $platform, bool $showTyped): string
{
    $isAllowed = isset(clientPlatforms()[$platform]);
    $isOn = $showTyped ? postText($platform . '_client') === '1' : $isAllowed;

    return '<label class="switch"><input type="checkbox" role="switch" name="' . $platform . '_client" value="1"'
        . ' data-saved="' . ($isAllowed ? '1' : '') . '" aria-labelledby="' . $platform . '_name ' . $platform . '_access"'
        . ($isOn ? ' checked' : '') . '>'
        . '<span id="' . $platform . '_access" data-switch-text="access">Liberar para a cliente</span></label>';
}

/** Only for the support. Never receives the token, just whether there is one. */
function metaTokenField(bool $hasToken, bool $removesToken): string
{
    return '<div class="pixel" role="group" aria-labelledby="meta_token_name">'
        . '<h3 id="meta_token_name">Token da API de Conversões (Meta)</h3>'
        . '<p class="hint" id="meta_token_hint">Opcional. Envia o Lead também pelo servidor, para contar quem usa bloqueador. '
        . ($hasToken ? 'Já há um token salvo; deixe em branco para mantê-lo.' : 'Nenhum token salvo.') . '</p>'
        . '<input type="password" name="meta_token" data-saved="" placeholder="' . ($hasToken ? 'Token salvo' : 'Cole o token')
        . '" aria-label="Token da API de Conversões" aria-describedby="meta_token_hint" autocomplete="new-password">'
        . ($hasToken ? '<label class="switch"><input type="checkbox" name="remove_meta_token" value="1" data-saved=""'
            . ($removesToken ? ' checked' : '') . '><span>Remover o token ao salvar</span></label>' : '')
        . '</div>';
}

/** The test code makes the server event show up in the test tab of Meta. */
function pixelTest(bool $hasToken): string
{
    $code = $hasToken ? '<label for="codigo">Código de teste da Meta</label>'
        . '<p class="hint" id="codigo_hint">Opcional. Fica em Testar eventos, no Gerenciador de Eventos. Exemplo: TEST12345.</p>'
        . '<input type="text" id="codigo" name="codigo" aria-describedby="codigo_hint" autocomplete="off" spellcheck="false">' : '';

    return '<form method="get" action="/" target="_blank"><input type="hidden" name="teste-pixels" value="1">' . $code
        . '<button class="button secondary" type="submit">Testar pixels</button></form>'
        . '<p class="hint">O teste mostra o que cada pixel enviou e conta como uma visita de verdade.</p>';
}

function pixelsCard(string $alerts, bool $showTyped): string
{
    $saved = savedPixels();
    $fields = '';

    foreach (manageablePlatforms() as $platform => $settings) {
        $fields .= pixelField($platform, $settings, $saved[$platform] ?? null, $showTyped);
    }

    $hasToken = isSupport() && metaToken($saved['meta']['id'] ?? null) !== null;
    $fields .= isSupport() ? metaTokenField($hasToken, $showTyped && postText('remove_meta_token') === '1') : '';
    $test = array_intersect_key(activePixels(), manageablePlatforms()) === [] ? '' : pixelTest($hasToken);

    return '<section class="card" id="pixels"><h2 class="card-title">Pixels</h2>' . $alerts
        . '<p>Cole o ID de cada plataforma em que você anuncia. A página mede as visitas e os toques no botão do grupo.</p>'
        . '<form method="post" action="/admin/#pixels" autocomplete="off" data-pixels-form>' . hiddenFields('change_pixels') . $fields
        . '<p class="hint">Para remover um pixel, apague o ID, deixe pausado e salve.</p>'
        . '<div><p class="unsaved" role="status" data-unsaved-notice></p>'
        . '<button class="button" type="submit">Salvar pixels</button></div></form>' . $test . '</section>';
}

function renderConfirmLinkScreen(string $url): void
{
    renderPage('Confirmar link', '<section class="card"><h1>Confirmar link</h1>'
        . '<p>Este link não é do WhatsApp. Ele leva para <strong>' . e(inviteHost($url)) . '</strong>.</p>'
        . '<p class="current">' . e($url) . '</p>'
        . '<p>Quer usar mesmo assim?</p>'
        . '<form method="post" action="/admin/">' . hiddenFields('change_link')
        . '<input type="hidden" name="url" value="' . e($url) . '">'
        . '<input type="hidden" name="confirmed" value="1">'
        . '<button class="button" type="submit">Usar este link</button></form>'
        . '<a class="button secondary" href="/admin/">Cancelar</a></section>');
}

function renderPasswordScreen(?string $error, bool $isFirstAccess): void
{
    if (isSupport()) {
        $title = 'Redefinir senha da cliente';
        $intro = '<p>Você está no acesso de suporte. Defina uma nova senha para a cliente; '
            . 'no próximo acesso, o sistema pede que ela crie a dela.</p>';
        $currentLabel = 'Sua senha de suporte';
        $currentPlaceholder = 'Digite sua senha de suporte';
        $newLabel = 'Nova senha da cliente';
        $back = '<a class="text-link" href="/admin/">Voltar</a>';
    } else {
        $title = 'Trocar senha';
        $intro = $isFirstAccess
            ? '<p>Este é o seu primeiro acesso. Crie uma senha só sua para continuar.</p>'
            : '';
        $currentLabel = 'Senha atual';
        $currentPlaceholder = $isFirstAccess ? 'Digite a senha recebida' : 'Digite a senha atual';
        $newLabel = 'Nova senha';
        $back = $isFirstAccess ? '' : '<a class="text-link" href="/admin/">Voltar</a>';
    }

    renderPage($title, '<section class="card"><h1>' . e($title) . '</h1>' . $intro
        . alertBox($error, 'error')
        . '<form method="post" action="/admin/?screen=password">' . hiddenFields('change_password')
        . passwordField('current_password', $currentLabel, $currentPlaceholder, 'current-password')
        . passwordField(
            'new_password',
            $newLabel,
            'Crie uma nova senha',
            'new-password',
            'Use pelo menos ' . MIN_PASSWORD_LENGTH . ' caracteres.'
        )
        . passwordField('confirmation', 'Repita a nova senha', 'Digite a mesma senha', 'new-password')
        . '<button class="button" type="submit">Salvar nova senha</button></form></section>'
        . '<nav>' . $back . logoutForm() . '</nav>');
}
