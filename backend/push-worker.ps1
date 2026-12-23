$ErrorActionPreference = 'Stop'
$php = (Get-Command php.exe -ErrorAction SilentlyContinue).Source
if (!$php) {
    $php = Join-Path (Split-Path $PSScriptRoot -Qualifier) 'xampp\php\php.exe'
}
$openssl = Join-Path (Split-Path (Split-Path $php)) 'apache\conf\openssl.cnf'
if (!$env:OPENSSL_CONF -and (Test-Path -LiteralPath $openssl)) {
    $env:OPENSSL_CONF = $openssl
}
Push-Location $PSScriptRoot
try {
    & $php artisan queue:work database --queue=push --sleep=5 --tries=1 --timeout=60
} finally {
    Pop-Location
}
