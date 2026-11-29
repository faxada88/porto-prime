param(
  [string]$RepoRoot = 'C:\Users\conta\porto-prime-github'
)
$ErrorActionPreference = 'Stop'
$branch = 'fix/email-unico-exclusao-admin-20261128'
$base = 'b8dadec35216be241090f3e9236f0ea2f14f8846'
$installerPath = 'scripts/apply-email-unique-admin-delete-20261128.ps1'
$paths = @(
  'apps/api/src/auth/auth.service.ts',
  'apps/api/src/admin/admin.service.ts',
  'apps/api/prisma/schema.prisma',
  'apps/api/prisma/migrations/20261128190000_admin_user_logical_deletion/migration.sql',
  'apps/mobile/lib/features/profile/presentation/pages/registration_page.dart',
  'apps/admin/src/app/page.tsx'
)
if (-not (Test-Path (Join-Path $RepoRoot '.git'))) {
  throw "Projeto Git nao encontrado em $RepoRoot"
}
Write-Host 'Baixando correcao isolada do GitHub...' -ForegroundColor Cyan
& git -C $RepoRoot fetch --no-tags origin $branch
if ($LASTEXITCODE -ne 0) { throw 'git fetch falhou; nenhum arquivo foi alterado.' }
$head = (& git -C $RepoRoot rev-parse FETCH_HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel identificar a correcao.' }
$allChanges = @(& git -C $RepoRoot diff --name-only $base $head)
if ($LASTEXITCODE -ne 0) { throw 'Base de comparacao Git indisponivel.' }
foreach ($changed in $allChanges) {
  if ($changed -and ($paths -notcontains $changed) -and $changed -ne $installerPath) {
    throw "A branch contem alteracao fora do escopo: $changed"
  }
}
$patch = Join-Path $env:TEMP ('porto-unique-admin-' + [guid]::NewGuid().ToString('N') + '.patch')
$gitArgs = @('-C', $RepoRoot, 'diff', '--binary', ('--output=' + $patch), $base, $head, '--') + $paths
& git @gitArgs
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $patch) -or (Get-Item $patch).Length -eq 0) {
  throw 'Nao foi possivel preparar o patch isolado.'
}
Write-Host 'Verificando compatibilidade com seus arquivos locais...'
& git -C $RepoRoot apply --check $patch
if ($LASTEXITCODE -ne 0) {
  throw 'Arquivos locais diferentes do GitHub. Nada foi aplicado; envie o erro para uma adaptacao segura.'
}
$backup = Join-Path $env:USERPROFILE ('PortoPrimeBackups\email-admin-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($file in $paths) {
  $src = Join-Path $RepoRoot $file
  if (Test-Path $src) {
    $dest = Join-Path $backup $file
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    Copy-Item -LiteralPath $src -Destination $dest -Force
  }
}
Write-Host "Backup dos arquivos existentes: $backup" -ForegroundColor DarkCyan
$applied = $false
$migrationStarted = $false
try {
  & git -C $RepoRoot apply $patch
  if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel aplicar o patch.' }
  $applied = $true

  Push-Location (Join-Path $RepoRoot 'apps\api')
  try {
    & npx.cmd prisma generate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma generate falhou.' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build da API falhou.' }
  } finally { Pop-Location }

  Push-Location (Join-Path $RepoRoot 'apps\admin')
  try {
    & npx.cmd tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw 'Validacao TypeScript do Admin falhou.' }
  } finally { Pop-Location }

  Push-Location (Join-Path $RepoRoot 'apps\mobile')
  try {
    & flutter analyze --no-pub --no-fatal-infos lib/features/profile/presentation/pages/registration_page.dart
    if ($LASTEXITCODE -ne 0) { throw 'Analise Flutter do cadastro falhou.' }
  } finally { Pop-Location }

  Push-Location (Join-Path $RepoRoot 'apps\api')
  try {
    $migrationStarted = $true
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Migracao do banco falhou. Confira o log; nao altere o banco manualmente.' }
  } finally { Pop-Location }

  Write-Host 'Atualizacao aplicada: cadastro, exclusao Admin e migracao concluida.' -ForegroundColor Green
  Write-Host 'Reinicie API e Admin. Se usa Railway, publique a API atualizada e aplique a migracao no banco correspondente.'
} catch {
  if ($applied -and -not $migrationStarted) {
    & git -C $RepoRoot apply --reverse $patch
    if ($LASTEXITCODE -eq 0) {
      Write-Host 'Os arquivos da correcao foram revertidos, porque a validacao falhou.' -ForegroundColor Yellow
    } else {
      Write-Warning "Reversao automatica falhou. Arquivos originais salvos em: $backup"
    }
  }
  throw
}
