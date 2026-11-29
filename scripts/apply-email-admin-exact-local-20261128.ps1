param(
  [string]$RepoRoot = 'C:\Users\conta\porto-prime-github'
)
$ErrorActionPreference = 'Stop'
$branch = 'fix/email-unico-exclusao-admin-20261128'
$bundle = 'scripts/porto-prime-fix-email-admin-local-20261128.patch.gz.b64'
$expectedPatch = '9a656e200c2fd6473688ba7c0c6e723743d0841e79e50a19756ff2a7a5a776fd'
$baseline = [ordered]@{
  'apps/api/src/auth/auth.service.ts' = '253e95485d0a6159e6fcbd9e7ea4c3c1f323948b6d0e9fff0f3981892b8ca593'
  'apps/api/src/admin/admin.service.ts' = '059f374463949f473b4e3751012852b5397254b90d594d571badafdc898d3ca8'
  'apps/api/prisma/schema.prisma' = '0a6f0e3f691e0aacf58d7888aa586a4e1ab40d498dd64da69c4cb3b4d9b6894a'
  'apps/mobile/lib/features/profile/presentation/pages/registration_page.dart' = 'fac6983c010e52ed3a781e8acdf0753e7256e8df555ba92390ae3f260b905430'
  'apps/admin/src/app/page.tsx' = '65d5580b98d43af123d67af8c8cabcbda0fc4d72c4c31ddf4cd200d573c580ef'
}
$repo = (Resolve-Path -LiteralPath $RepoRoot).Path
if (-not (Test-Path -LiteralPath (Join-Path $repo '.git'))) { throw 'Repositorio Git nao encontrado.' }
Write-Host 'Verificando os arquivos reais enviados pelo ZIP...' -ForegroundColor Cyan
foreach ($pair in $baseline.GetEnumerator()) {
  $file = Join-Path $repo $pair.Key
  if (-not (Test-Path -LiteralPath $file)) { throw "Arquivo nao encontrado: $($pair.Key)" }
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $pair.Value) {
    throw "Arquivo alterado depois do ZIP: $($pair.Key). Nenhuma alteracao foi aplicada."
  }
}
$migration = 'apps/api/prisma/migrations/20261128190000_admin_user_logical_deletion/migration.sql'
if (Test-Path -LiteralPath (Join-Path $repo $migration)) {
  throw 'Migracao ja existe localmente. Nenhuma alteracao foi aplicada.'
}
Write-Host 'Buscando o patch especifico no GitHub...' -ForegroundColor Cyan
& git -C $repo fetch --no-tags origin $branch
if ($LASTEXITCODE -ne 0) { throw 'Falha ao baixar a correcao do GitHub.' }
$data = & git -C $repo show "FETCH_HEAD:$bundle"
if ($LASTEXITCODE -ne 0) { throw 'Patch nao encontrado no GitHub.' }
$zipBytes = [Convert]::FromBase64String(($data -join '').Trim())
$compressed = [IO.MemoryStream]::new()
$compressed.Write($zipBytes, 0, $zipBytes.Length)
$compressed.Position = 0
$gzip = [IO.Compression.GZipStream]::new($compressed, [IO.Compression.CompressionMode]::Decompress)
$expanded = [IO.MemoryStream]::new()
try { $gzip.CopyTo($expanded) } finally { $gzip.Dispose(); $compressed.Dispose() }
$patch = Join-Path $env:TEMP ('porto-prime-fix-20261128-' + [Guid]::NewGuid().ToString('N') + '.patch')
[IO.File]::WriteAllBytes($patch, $expanded.ToArray())
$expanded.Dispose()
if ((Get-FileHash -LiteralPath $patch -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedPatch) {
  throw 'Falha na verificacao de integridade do patch. Nada foi alterado.'
}
& git -C $repo apply --check --unidiff-zero $patch
if ($LASTEXITCODE -ne 0) { throw 'Patch incompativel com o projeto local. Nenhum arquivo alterado.' }
$backup = Join-Path $env:USERPROFILE ('PortoPrimeBackups\cadastro-admin-20261128-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($relative in $baseline.Keys) {
  $destination = Join-Path $backup $relative
  New-Item -ItemType Directory -Path (Split-Path -Path $destination -Parent) -Force | Out-Null
  Copy-Item -LiteralPath (Join-Path $repo $relative) -Destination $destination -Force
}
Write-Host "Backup: $backup" -ForegroundColor Cyan
$applied = $false
$dbStarted = $false
try {
  & git -C $repo apply --unidiff-zero $patch
  if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel aplicar o patch.' }
  $applied = $true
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
    if ($LASTEXITCODE -ne 0) { throw 'Validacao do painel Admin falhou.' }
  } finally { Pop-Location }
  Push-Location (Join-Path $repo 'apps\mobile')
  try {
    & flutter analyze --no-pub --no-fatal-warnings --no-fatal-infos lib/features/profile/presentation/pages/registration_page.dart
    if ($LASTEXITCODE -ne 0) { throw 'Analise do cadastro Flutter falhou.' }
  } finally { Pop-Location }
  Push-Location (Join-Path $repo 'apps\api')
  try {
    $dbStarted = $true
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Migracao do banco nao concluiu.' }
  } finally { Pop-Location }
  Write-Host 'CORRECOES INSTALADAS COM SUCESSO NO CODIGO LOCAL E NO BANCO CONFIGURADO.' -ForegroundColor Green
  Write-Host 'Reinicie a API e o Admin; para producao, publique a API no Railway usando o banco de destino correto.' -ForegroundColor Yellow
} catch {
  if ($applied -and -not $dbStarted) {
    & git -C $repo apply --reverse --unidiff-zero $patch
    if ($LASTEXITCODE -ne 0) {
      foreach ($relative in $baseline.Keys) {
        Copy-Item -LiteralPath (Join-Path $backup $relative) -Destination (Join-Path $repo $relative) -Force
      }
      Remove-Item -LiteralPath (Join-Path $repo $migration) -Force -ErrorAction SilentlyContinue
      Write-Warning "Restaurado do backup: $backup"
    } else {
      Write-Warning 'Alteracoes da correcao revertidas porque a validacao falhou.'
    }
  } elseif ($dbStarted) {
    Write-Warning "O banco pode ter sido alterado; nao desfaca a migracao manualmente. Backup: $backup"
  }
  throw
}
