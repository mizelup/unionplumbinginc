# Programa el respaldo todos los dias. Uso (desde la carpeta backend):
#   powershell -ExecutionPolicy Bypass -File scripts\programar-respaldo.ps1 -Hora 18:00
# Para quitarlo:  Unregister-ScheduledTask -TaskName "Respaldo Union Plumbing"
param([string]$Hora = '18:00')
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node).Source
$accion = New-ScheduledTaskAction -Execute $node -Argument 'scripts\respaldo.mjs' -WorkingDirectory $backend
$diario = New-ScheduledTaskTrigger -Daily -At $Hora
# Si a esa hora la computadora estaba apagada, se hace en cuanto se encienda
$ajustes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable
Register-ScheduledTask -TaskName 'Respaldo Union Plumbing' -Action $accion -Trigger $diario -Settings $ajustes -Force | Out-Null
Write-Output "Listo: respaldo diario a las $Hora"
