param(
    [string] $PhpPath
)

$ErrorActionPreference = "Stop"

if ($PhpPath) {
    $php = (Resolve-Path -LiteralPath $PhpPath).Path
} else {
    $php = (Get-Command php -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $php) {
        $portable = Join-Path $PSScriptRoot "..\..\work\runtime\php\php.exe"
        if (Test-Path -LiteralPath $portable) {
            $php = (Resolve-Path -LiteralPath $portable).Path
        } else {
            throw "PHP CLI tidak ditemukan. Tambahkan php.exe ke PATH atau jalankan .\start-backend.ps1 -PhpPath C:\path\php.exe."
        }
    }
}

$backend = Join-Path $PSScriptRoot "backend"
$public = Join-Path $backend "public"
$router = Join-Path $backend "vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php"

if (-not (Test-Path -LiteralPath $router)) {
    throw "Router Laravel belum terpasang. Jalankan composer install di folder backend."
}

Push-Location $public
try {
    & $php -d display_errors=Off -S 127.0.0.1:8000 -t $public $router
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
