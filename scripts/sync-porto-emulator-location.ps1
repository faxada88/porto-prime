$ErrorActionPreference='Stop'
$adb="$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Devices.Geolocation.Geolocator,Windows.Devices.Geolocation,ContentType=WindowsRuntime]
$null=[Windows.Devices.Geolocation.Geoposition,Windows.Devices.Geolocation,ContentType=WindowsRuntime]
$method=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1}|Select-Object -First 1
$locator=New-Object Windows.Devices.Geolocation.Geolocator
$locator.DesiredAccuracyInMeters=30
function Get-HostFix {
$task=$method.MakeGenericMethod([Windows.Devices.Geolocation.Geoposition]).Invoke($null,@($locator.GetGeopositionAsync([TimeSpan]::FromSeconds(5),[TimeSpan]::FromSeconds(18))))
$task.GetAwaiter().GetResult().Coordinate
}

function Sync-PortoLocation {
$c=Get-HostFix
if(!$c -or $c.PositionSource.ToString() -notin 'WiFi','Satellite','Cellular' -or $c.Accuracy -gt 250 -or [Math]::Abs(([DateTimeOffset]::Now-$c.Timestamp).TotalSeconds) -gt 30){throw 'Sem localização recente e confiável'}
$p=$c.Point.Position
$inv=[Globalization.CultureInfo]::InvariantCulture
foreach($d in 'emulator-5580','emulator-5582','emulator-5584','emulator-5586'){
if($d -notin $connected){continue}
$name=(& $adb -s $d emu avd name |Select-Object -First 1)
if(!$name -or $name.Trim() -notin 'Pixel_6_Pro','Porto_Motoboy','Porto_Entregador_2','Porto_Entregador_3'){continue}
$ok=& $adb -s $d emu geo fix ($p.Longitude.ToString('F7',$inv)) ($p.Latitude.ToString('F7',$inv))
"$d $ok $($c.PositionSource) +/- $($c.Accuracy)m"
}
}

# Run only during a local multi-device test. No positions are saved.
$misses=0
while($misses -lt 6){
   $connected = & $adb devices | Select-String '^emulator-(5580|5582|5584|5586)\s+device' | ForEach-Object { ($_.Line -split '\s+')[0] }
  if(!$connected){break}
  try { Sync-PortoLocation; $misses=0 } catch { $misses++; Write-Warning 'Localizacao indisponivel' }
  Start-Sleep -Seconds 5
}
