param(
  [string]$RepoRoot = 'C:\Users\conta\porto-prime-github'
)
$ErrorActionPreference = 'Stop'
$branch = 'fix/email-unico-exclusao-admin-20261128'
$base = 'b8dadec35216be241090f3e9236f0ea2f14f8846'
$existing = @(
  'apps/api/src/auth/auth.service.ts',
  'apps/api/src/admin/admin.service.ts',
  'apps/api/prisma/schema.prisma',
  'apps/mobile/lib/features/profile/presentation/pages/registration_page.dart',
  'apps/admin/src/app/page.tsx'
)
$migration = 'apps/api/prisma/migrations/20261128190000_admin_user_logical_deletion/migration.sql'
$repo = (Resolve-Path -LiteralPath $RepoRoot -ErrorAction Stop).Path
if (-not (Test-Path (Join-Path $repo '.git'))) {
  throw 'Projeto Git nao encontrado.'
}
$work = Join-Path $env:TEMP ('porto-prime-safe-merge-' + [guid]::NewGuid().ToString('N'))
$baseDir = Join-Path $work 'base'
$newDir = Join-Path $work 'new'
$mergedDir = Join-Path $work 'merged'
New-Item -ItemType Directory -Path $baseDir,$newDir,$mergedDir -Force | Out-Null
Write-Host 'Baixando arquivos de correcao sem trocar sua branch...' -ForegroundColor Cyan
& git -C $repo fetch --no-tags origin $branch
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel acessar a branch no GitHub.' }
$head = (& git -C $repo rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel ler FETCH_HEAD.' }
# No commits, checkouts or resets are performed on the local branch.
$changed = @(& git -C $repo diff --name-only $base $head)
if ($LASTEXITCODE -ne 0) { throw 'Falha ao consultar o diff no GitHub.' }
$allowed = @($existing) + @($migration) + @('scripts/apply-email-unique-admin-delete-20261128.ps1')
foreach ($path in $changed) {
  if ($path -and $allowed -notcontains $path) {
    throw "Arquivo fora do escopo no GitHub: $path"
  }
}
$baseZip = Join-Path $work 'before.zip'
$newZip = Join-Path $work 'after.zip'
& git -C $repo archive --format=zip "--output=$baseZip" $base -- $existing
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel obter a base original.' }
& git -C $repo archive --format=zip "--output=$newZip" $head -- (@($existing) + @($migration))
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel obter os arquivos corrigidos.' }
Expand-Archive -LiteralPath $baseZip -DestinationPath $baseDir -Force
Expand-Archive -LiteralPath $newZip -DestinationPath $newDir -Force
foreach ($path in $existing) {
  $local = Join-Path $repo $path
  $before = Join-Path $baseDir $path
  $after = Join-Path $newDir $path
  $candidate = Join-Path $mergedDir $path
  if (-not (Test-Path -LiteralPath $local)) { throw "Arquivo local ausente: $path" }
  New-Item -ItemType Directory -Path (Split-Path $candidate) -Force | Out-Null
  Copy-Item -LiteralPath $local -Destination $candidate
  # The candidate is a disposable copy. Git never edits the real file here.
  & git merge-file $candidate $before $after
  if ($LASTEXITCODE -ne 0) {
    throw "Conflito de codigo em $path. Nada foi alterado. Envie o arquivo local para uma adaptacao precisa."
  }
  Write-Host "Mesclado com seguranca: $path" -ForegroundColor DarkCyan
}
$localMigration = Join-Path $repo $migration
$newMigration = Join-Path $newDir $migration
if (Test-Path -LiteralPath $localMigration) {
  $localHash = (Get-FileHash -LiteralPath $localMigration -Algorithm SHA256).Hash
  $newHash = (Get-FileHash -LiteralPath $newMigration -Algorithm SHA256).Hash
  if ($localHash -ne $newHash) {
    throw 'Existe outra migracao no mesmo caminho. Nada foi modificado.'
  }
}
$backup = Join-Path $env:USERPROFILE ('PortoPrimeBackups\email-admin-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($path in $existing) {
  $source = Join-Path $repo $path
  $dest = Join-Path $backup $path
  New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
  Copy-Item -LiteralPath $source -Destination $dest
}
Write-Host "Backup criado: $backup" -ForegroundColor Green
$changedLocal = $false
$migrationCreated = $false
$dbStarted = $false
try {
  $changedLocal = $true
  foreach ($path in $existing) {
    Copy-Item -LiteralPath (Join-Path $mergedDir $path) -Destination (Join-Path $repo $path) -Force
  }
  if (-not (Test-Path -LiteralPath $localMigration)) {
    New-Item -ItemType Directory -Path (Split-Path $localMigration) -Force | Out-Null
    Copy-Item -LiteralPath $newMigration -Destination $localMigration
    $migrationCreated = $true
  }

  Push-Location (Join-Path $repo 'apps\api')
  try {
    & npx.cmd prisma generate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma generate falhou.' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build da API falhou.' }
  } finally { Pop-Location }
  Push-Location (Join-Path $repo 'apps\admin')
  try {
    & npx.cmd tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw 'Validacao do Admin falhou.' }
  } finally { Pop-Location }
  Push-Location (Join-Path $repo 'apps\mobile')
  try {
    & flutter analyze --no-pub --no-fatal-infos lib/features/profile/presentation/pages/registration_page.dart
    if ($LASTEXITCODE -ne 0) { throw 'Analise Flutter falhou.' }
  } finally { Pop-Location }

  Push-Location (Join-Path $repo 'apps\api')
  try {
    $dbStarted = $true
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Migracao de banco nao concluida.' }
  } finally { Pop-Location }
  Write-Host 'ATUALIZACAO CONCLUIDA. Reinicie API, Admin e Flutter.' -ForegroundColor Green
  Write-Host 'Para Railway, publique o backend alterado e aplique a migracao no banco correto.' -ForegroundColor Yellow
} catch {
  if ($changedLocal -and -not $dbStarted) {
    foreach ($path in $existing) {
      Copy-Item -LiteralPath (Join-Path $backup $path) -Destination (Join-Path $repo $path) -Force
    }
    if ($migrationCreated -and -not (Test-Path -LiteralPath $newMigration)) {
      Write-Warning 'Arquivo de migracao de origem indisponivel.'
    } elseif ($migrationCreated -and (Test-Path -LiteralPath $localMigration)) {
      $hash = (Get-FileHash -LiteralPath $localMigration -Algorithm SHA256).Hash
      $expected = (Get-FileHash -LiteralPath $newMigration -Algorithm SHA256).Hash
      if ($hash -eq $expected) { Remove-Item -LiteralPath $localMigration -Force }
    }
    Write-Warning 'Os arquivos de codigo foram restaurados; confira o log acima.'
  } elseif ($dbStarted) {
    Write-Warning "A migracao do banco pode ter iniciado. Os arquivos foram preservados. Backup: $backup"
  }
  throw
}
