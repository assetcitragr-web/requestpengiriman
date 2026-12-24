[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$')][string]$Tag,
    [string]$Registry = 'docker.printhink.id',
    [ValidateSet('linux/amd64','linux/arm64')][string]$Platform = 'linux/amd64',
    [switch]$LocalOnly
)
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $branch = git branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'live') { throw 'Gunakan branch live.' }
    $changes = git status --porcelain
    if ($LASTEXITCODE -ne 0 -or ($changes -and !$LocalOnly)) { throw 'Commit perubahan di live sebelum push image.' }
    $revision = git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Commit tidak terbaca.' }
    $image = "$Registry/printhink-requestpengiriman:$Tag"
    $output = if ($LocalOnly) { '--load' } else { '--push' }
    docker buildx build --platform $Platform $output --label "org.opencontainers.image.revision=$revision" -t $image .
    if ($LASTEXITCODE -ne 0) { throw "Gagal build $image" }
    Write-Output "$image ($revision) $output"
    if (!$LocalOnly) {
        Write-Host 'Untuk update instalasi yang sudah berjalan, tempel di terminal VPS:'
        Write-Host "cd /home/sistem/requestpengiriman && bash deploy/release.sh update $Tag"
    }
} finally {
    Pop-Location
}
