<?php
/**
 * FootGW — procura notícias sozinho.
 * Se os dados tiverem mais de 15 minutos, arranca atualizar.py em segundo plano
 * e responde logo, para a página não ficar à espera das fontes.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$raiz = __DIR__;
$dados = $raiz . DIRECTORY_SEPARATOR . 'dados';
$noticias = $dados . DIRECTORY_SEPARATOR . 'noticias.json';
$lock = $dados . DIRECTORY_SEPARATOR . 'atualizar.lock';
$intervalo = 15 * 60;
$lockMaximo = 20 * 60;

$agora = time();
$idadeDados = is_file($noticias) ? $agora - (int) filemtime($noticias) : PHP_INT_MAX;
$idadeLock = is_file($lock) ? $agora - (int) filemtime($lock) : null;

$conteudoLock = is_file($lock) ? trim((string) file_get_contents($lock)) : '';
$pedidoPreso = $conteudoLock === 'pedido' && $idadeLock !== null && $idadeLock > 90;
if ($idadeLock !== null && $idadeLock < $lockMaximo && !$pedidoPreso) {
    echo json_encode(['estado' => 'a correr', 'ha' => $idadeDados], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($idadeDados < $intervalo) {
    echo json_encode(['estado' => 'em dia', 'ha' => $idadeDados], JSON_UNESCAPED_UNICODE);
    exit;
}

$python = executavelPython();
if ($python === null) {
    http_response_code(500);
    echo json_encode(['estado' => 'erro', 'motivo' => 'Python não encontrado'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!is_dir($dados)) {
    mkdir($dados, 0775, true);
}
file_put_contents($lock, 'pedido');

$script = $raiz . DIRECTORY_SEPARATOR . 'atualizar.py';
$comando = 'cmd /C start /B "" ' . escapeshellarg($python) . ' ' . escapeshellarg($script);
$processo = popen($comando, 'r');
if ($processo === false) {
    @unlink($lock);
    http_response_code(500);
    echo json_encode(['estado' => 'erro', 'motivo' => 'Não foi possível iniciar a procura'], JSON_UNESCAPED_UNICODE);
    exit;
}
pclose($processo);

echo json_encode(['estado' => 'iniciada', 'ha' => $idadeDados], JSON_UNESCAPED_UNICODE);

function executavelPython(): ?string
{
    foreach (['python', 'py', 'python3'] as $nome) {
        $saida = [];
        $codigo = 1;
        @exec('where ' . $nome . ' 2>NUL', $saida, $codigo);
        if ($codigo === 0) {
            foreach ($saida as $linha) {
                $caminho = trim($linha);
                if ($caminho !== '' && stripos($caminho, 'WindowsApps') === false && is_file($caminho)) {
                    return $caminho;
                }
            }
        }
    }
    return null;
}
