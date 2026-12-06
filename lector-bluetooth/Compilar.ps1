param(
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$BuildTools = '36.0.0',
    [string]$SigningKey = (Join-Path $PSScriptRoot "prototipo-debug.jks"),
    [string]$ApkPath = (Join-Path $PSScriptRoot "LectorBluetooth.apk")
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) ('lector-bt-' + [guid]::NewGuid())
$tools = Join-Path $Sdk "build-tools\$BuildTools"
$android = Join-Path $Sdk 'platforms\android-34\android.jar'
$zxing = Join-Path $root 'lib\core-3.5.3.jar'
$manifest = Join-Path $root 'app\src\main\AndroidManifest.xml'

function Invoke-BuildTool([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Tool terminó con código $LASTEXITCODE." }
}

New-Item -ItemType Directory -Path "$scratch\classes", "$scratch\dex" -Force | Out-Null
$sources = @(Get-ChildItem (Join-Path $root 'app\src\main\java') -Filter '*.java' -Recurse | ForEach-Object FullName)
Invoke-BuildTool 'javac' (@('--release', '8', '-encoding', 'UTF-8', '-classpath', "$android;$zxing", '-d', "$scratch\classes") + $sources)
Invoke-BuildTool 'jar' @('cf', "$scratch\app.jar", '-C', "$scratch\classes", '.')
Invoke-BuildTool "$tools\d8.bat" @('--min-api', '28', '--lib', $android, '--output', "$scratch\dex", "$scratch\app.jar", $zxing)
# Ícono de la app: vectores, sin imágenes por densidad.
Invoke-BuildTool "$tools\aapt2.exe" @('compile', '--dir', (Join-Path $root 'app\src\main\res'), '-o', "$scratch\res.zip")
Invoke-BuildTool "$tools\aapt2.exe" @('link', '-I', $android, '--manifest', $manifest, "$scratch\res.zip", '-A', (Join-Path $root 'app\src\main\assets'), '-0', 'wav', '-o', "$scratch\base.apk")
# Package the dex and the notices before aligning and signing.
Invoke-BuildTool 'jar' @('uf', "$scratch\base.apk", '-C', "$scratch\dex", 'classes.dex', '-C', $root, 'LICENSE-ZXing.txt', '-C', $root, 'NOTICE-ZXing.txt')
Invoke-BuildTool "$tools\zipalign.exe" @('-f', '4', "$scratch\base.apk", "$scratch\aligned.apk")
$key = $SigningKey
if (!(Test-Path -LiteralPath $key)) {
    Invoke-BuildTool 'keytool' @('-genkeypair', '-storetype', 'JKS', '-keystore', $key, '-storepass', 'android',
        '-keypass', 'android', '-alias', 'lector-prototipo', '-dname', 'CN=Lector Bluetooth Debug',
        '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000')
}
$apk = $ApkPath
Invoke-BuildTool "$tools\apksigner.bat" @('sign', '--ks', $key, '--ks-pass', 'pass:android', '--key-pass', 'pass:android',
    '--v4-signing-enabled', 'false', '--out', $apk, "$scratch\aligned.apk")
Invoke-BuildTool "$tools\apksigner.bat" @('verify', '--verbose', $apk)
Write-Output $apk
