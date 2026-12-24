<?php

declare(strict_types=1);

function hiddenFields(string $action): string
{
    return '<input type="hidden" name="action" value="' . e($action) . '">'
        . '<input type="hidden" name="csrf" value="' . e($_SESSION['csrf']) . '">';
}

function passwordField(string $name, string $label, string $autocomplete, string $hint = ''): string
{
    $describedBy = $hint === '' ? '' : ' aria-describedby="' . $name . '_hint"';
    $hintHtml = $hint === '' ? '' : '<p class="hint" id="' . $name . '_hint">' . e($hint) . '</p>';

    return '<label for="' . $name . '">' . e($label) . '</label>' . $hintHtml
        . '<div class="password"><input type="password" id="' . $name . '" name="' . $name
        . '" autocomplete="' . $autocomplete . '" autocapitalize="none" spellcheck="false" required'
        . $describedBy . '>'
        . '<button type="button" data-toggle-password="' . e($label) . '" aria-controls="' . $name
        . '" hidden>Mostrar</button></div>';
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
        . passwordField('password', 'Senha', 'current-password')
        . '<button class="button" type="submit">Entrar</button></form></section>');
}

function renderLinkScreen(?string $error, ?string $notice, string $typedUrl): void
{
    $current = currentInviteUrl();
    $currentHtml = $current === null
        ? '<p class="current">Nenhum link válido salvo. Cole um abaixo para o botão voltar a funcionar.</p>'
        : '<p class="current">' . e($current) . '</p>'
            . '<a class="button secondary" href="/entrar/" target="_blank" rel="noopener">Testar link</a>';

    renderPage('Link do grupo', '<section class="card"><h1>Link do grupo</h1>'
        . alertBox($error, 'error') . alertBox($notice, 'success')
        . '<h2>Link atual</h2>' . $currentHtml
        . '<form method="post" action="/admin/">' . hiddenFields('change_link')
        . '<label for="url">Novo link</label>'
        . '<p class="hint" id="url_hint">Cole o convite copiado do WhatsApp.</p>'
        . '<input type="text" inputmode="url" id="url" name="url" value="' . e($typedUrl) . '"'
        . ' placeholder="https://chat.whatsapp.com/..." autocomplete="off" autocapitalize="none"'
        . ' spellcheck="false" aria-describedby="url_hint" required>'
        . '<button class="button" type="submit">Salvar</button></form></section>'
        . '<nav><a class="text-link" href="/admin/?screen=password">Trocar senha</a>'
        . logoutForm() . '</nav>');
}

function renderPasswordScreen(?string $error, bool $isFirstAccess): void
{
    $intro = $isFirstAccess
        ? '<p>Este é o seu primeiro acesso. Crie uma senha só sua para continuar.</p>'
        : '';
    $back = $isFirstAccess ? '' : '<a class="text-link" href="/admin/">Voltar</a>';

    renderPage('Trocar senha', '<section class="card"><h1>Trocar senha</h1>' . $intro
        . alertBox($error, 'error')
        . '<form method="post" action="/admin/?screen=password">' . hiddenFields('change_password')
        . passwordField('current_password', 'Senha atual', 'current-password')
        . passwordField(
            'new_password',
            'Nova senha',
            'new-password',
            'Use pelo menos ' . MIN_PASSWORD_LENGTH . ' caracteres.'
        )
        . passwordField('confirmation', 'Repita a nova senha', 'new-password')
        . '<button class="button" type="submit">Salvar nova senha</button></form></section>'
        . '<nav>' . $back . logoutForm() . '</nav>');
}
