<?php

declare(strict_types=1);

require dirname(__DIR__) . '/_lib/bootstrap.php';

$url = currentInviteUrl();

if ($url !== null) {
    header('Cache-Control: no-store');
    header('Location: ' . $url, true, 302);
    exit;
}

http_response_code(503);
renderPage('Grupo indisponível', <<<'HTML'
<section class="card">
  <h1>O link do grupo está sendo atualizado</h1>
  <p>Espere alguns minutos e tente de novo.</p>
  <a class="button" href="/entrar/">Tentar de novo</a>
  <a class="text-link" href="/">Voltar para a página</a>
</section>
HTML);
