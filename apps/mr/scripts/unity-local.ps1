# Unity ローカル実行ラッパー (Windows / PowerShell)
#
# CI (.github/workflows/unity.yml) と等価のテスト・ビルドを、ローカルの
# Unity Hub にインストール済みエディタで実行する。CI で叩く GameCI の
# unity-test-runner / unity-builder と同じ -batchmode コマンドラインを
# 直接組み立てる。
#
# 使い方:
#   ./scripts/unity-local.ps1 test  -Mode EditMode
#   ./scripts/unity-local.ps1 test  -Mode PlayMode
#   ./scripts/unity-local.ps1 build -Target Android
#   ./scripts/unity-local.ps1 build -Target StandaloneWindows64
#
# Unity バージョンの解決順序:
#   1. -UnityVersion 引数
#   2. 環境変数 UNITY_VERSION
#   3. apps/mr/ProjectSettings/ProjectVersion.txt の m_EditorVersion

[CmdletBinding()]
param(
    [Parameter(Mandatory, Position = 0)]
    [ValidateSet('test', 'build')]
    [string]$Command,

    [ValidateSet('EditMode', 'PlayMode')]
    [string]$Mode = 'EditMode',

    [ValidateSet('Android', 'StandaloneWindows64')]
    [string]$Target = 'Android',

    [string]$UnityVersion,
    [string]$UnityHubPath = 'C:\Program Files\Unity\Hub\Editor'
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectPath = (Resolve-Path (Join-Path $ScriptDir '..')).Path

# --- Unity プロジェクト存在チェック ---
$ProjectVersionFile = Join-Path $ProjectPath 'ProjectSettings/ProjectVersion.txt'
if (-not (Test-Path $ProjectVersionFile)) {
    Write-Warning "Unity project not found at $ProjectPath (ProjectSettings/ProjectVersion.txt is missing)."
    Write-Warning "Skipping. Create a Unity project at apps/mr/ first."
    exit 0
}

# --- Unity バージョン解決 ---
if (-not $UnityVersion) { $UnityVersion = $env:UNITY_VERSION }
if (-not $UnityVersion) {
    $line = Get-Content $ProjectVersionFile | Select-String -Pattern '^m_EditorVersion:\s+' | Select-Object -First 1
    if ($line) {
        $UnityVersion = ($line.Line -replace '^m_EditorVersion:\s+', '').Trim()
    }
}
if (-not $UnityVersion) {
    throw 'Unable to resolve Unity version. Pass -UnityVersion or set $env:UNITY_VERSION.'
}

$UnityExe = Join-Path $UnityHubPath "$UnityVersion\Editor\Unity.exe"
if (-not (Test-Path $UnityExe)) {
    throw "Unity Editor not found: $UnityExe`nInstall $UnityVersion via Unity Hub, or pass -UnityHubPath."
}

Write-Host "Unity      : $UnityExe"
Write-Host "ProjectPath: $ProjectPath"

switch ($Command) {
    'test' {
        $ArtifactDir = Join-Path $ProjectPath "artifacts\$Mode"
        New-Item -ItemType Directory -Force -Path $ArtifactDir | Out-Null
        $ResultsXml = Join-Path $ArtifactDir 'results.xml'
        $LogFile = Join-Path $ArtifactDir 'unity.log'

        $UnityArgs = @(
            '-batchmode'
            '-nographics'
            '-projectPath', $ProjectPath
            '-runTests'
            '-testPlatform', $Mode
            '-testResults', $ResultsXml
            '-logFile', $LogFile
        )

        Write-Host "Running tests : $Mode"
        Write-Host "Results       : $ResultsXml"
        Write-Host "Log           : $LogFile"
        & $UnityExe @UnityArgs
        $code = $LASTEXITCODE
        Write-Host ("Unity exit code: {0}" -f $code)
        exit $code
    }
    'build' {
        $BuildDir = Join-Path $ProjectPath "build\$Target"
        New-Item -ItemType Directory -Force -Path $BuildDir | Out-Null

        $fileName = if ($Target -eq 'Android') { 'Unframe.apk' } else { 'Unframe.exe' }
        $OutputPath = Join-Path $BuildDir $fileName
        $LogFile = Join-Path $BuildDir 'unity.log'

        $method = if ($Target -eq 'Android') {
            'Unframe.Editor.BuildScript.BuildAndroid'
        }
        else {
            'Unframe.Editor.BuildScript.BuildStandaloneWindows64'
        }

        $UnityArgs = @(
            '-batchmode'
            '-nographics'
            '-quit'
            '-projectPath', $ProjectPath
            '-buildTarget', $Target
            '-executeMethod', $method
            '-buildOutput', $OutputPath
            '-logFile', $LogFile
        )

        Write-Host "Building : $Target"
        Write-Host "Output   : $OutputPath"
        Write-Host "Log      : $LogFile"
        & $UnityExe @UnityArgs
        $code = $LASTEXITCODE
        Write-Host ("Unity exit code: {0}" -f $code)
        exit $code
    }
}
