$ErrorActionPreference = "Stop"

$RepoDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$NodeBin = (Get-Command node).Source
$StartupDir = [Environment]::GetFolderPath("Startup")
$VbsPath = Join-Path $StartupDir "TomoDosUniversos.vbs"

$VbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "$RepoDir"
WshShell.Run """$NodeBin"" ""$RepoDir\server\dist\index.js""", 0, False
"@

Set-Content -Path $VbsPath -Value $VbsContent -Encoding ASCII
Write-Host "Atalho de inicializacao silenciosa criado em: $VbsPath"
Write-Host "O servidor sera iniciado automaticamente em segundo plano no proximo login."
Write-Host "Para iniciar agora, execute: npm start"
