@{
    # CI (.github/workflows/unity.yml) とローカル両方で参照する共通設定
    # Invoke-ScriptAnalyzer -Path apps/mr/scripts -Recurse -Settings apps/mr/scripts/PSScriptAnalyzerSettings.psd1
    Severity     = @('Error', 'Warning')
    ExcludeRules = @(
        # PowerShell 5.0+ では Write-Host は Information ストリームに送られるため
        # 実害は無いが、PSScriptAnalyzer のデフォルトでは Warning が出る。
        # CI ログ用途で素直に使うため除外する。
        'PSAvoidUsingWriteHost'
    )
}
