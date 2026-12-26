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

function renderLinkScreen(?string $error, ?string $notice, string $typedUrl): void
{
    $current = currentInviteUrl();
    $currentHtml = $current === null
        ? '<p class="current">Nenhum link válido salvo. Cole um abaixo para o botão voltar a funcionar.</p>'
        : '<p class="current">' . e($current) . '</p>'
            . '<a class="button secondary" href="/entrar/" target="_blank" rel="noopener">Testar link</a>';

    $supportBadge = isSupport() ? '<p class="support-badge">Acesso de suporte</p>' : '';
    $passwordLabel = isSupport() ? 'Redefinir senha da cliente' : 'Trocar senha';

    renderPage('Link do grupo', '<section class="card"><h1>Link do grupo</h1>' . $supportBadge
        . alertBox($error, 'error') . alertBox($notice, 'success')
        . '<h2>Link atual</h2>' . $currentHtml
        . '<form method="post" action="/admin/">' . hiddenFields('change_link')
        . '<label for="url">Novo link</label>'
        . '<p class="hint" id="url_hint">Cole o convite do WhatsApp ou o link do seu convite inteligente.</p>'
        . '<input type="text" inputmode="url" id="url" name="url" value="' . e($typedUrl) . '"'
        . ' placeholder="https://chat.whatsapp.com/..." autocomplete="off" autocapitalize="none"'
        . ' spellcheck="false" aria-describedby="url_hint" required>'
        . '<button class="button" type="submit">Salvar</button></form></section>'
        . '<nav><a class="text-link" href="/admin/?screen=password">' . e($passwordLabel) . '</a>'
        . logoutForm() . '</nav>');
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
