param([Parameter(Mandatory)][string]$CoveragePath)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$report = Get-Content -LiteralPath $CoveragePath -Raw -Encoding UTF8 | ConvertFrom-Json
$files = $report.data.files
$total = 0
$covered = 0

foreach ($name in 'puzzle.rs', 'signal.rs', 'session.rs', 'interaction.rs', 'physics.rs') {
    $path = [IO.Path]::GetFullPath((Join-Path $root "src/$name"))
    $source = [IO.File]::ReadAllLines($path)
    $testStart = [Array]::IndexOf($source, '#[cfg(test)]')
    if ($testStart -lt 0 -or $source[$testStart + 1] -notmatch '^mod tests[ ;]') {
        throw "$name 的測試區塊已變動，請重新確認量測範圍。"
    }
    $spans = @{}
    foreach ($file in $files) {
        if ([IO.Path]::GetFullPath($file.filename) -ne $path) { continue }
        foreach ($branch in $file.branches) {
            if ($branch[0] -gt $testStart) { continue }
            $span = $branch[0..3] -join ','
            if (-not $spans.ContainsKey($span)) { $spans[$span] = @(0L, 0L) }
            $spans[$span][0] += $branch[4]
            $spans[$span][1] += $branch[5]
        }
    }
    if ($spans.Count -eq 0) {
        throw "$name 缺少分支資料，請使用本機工作區產生的 --branch JSON 報告。"
    }
    $hit = 0
    $misses = foreach ($span in $spans.Keys) {
        $line, $column = $span.Split(',')[0..1]
        foreach ($side in 0, 1) {
            if ($spans[$span][$side] -gt 0) {
                $hit++
            } else {
                '{0}:{1}={2}' -f $line, $column, ('true', 'false')[$side]
            }
        }
    }
    $count = $spans.Count * 2
    $covered += $hit
    $total += $count
    [PSCustomObject]@{
        Source = $name
        Covered = $hit
        Total = $count
        Coverage = '{0:F2}%' -f (100 * $hit / $count)
        Missing = ($misses | Sort-Object) -join ', '
    }
}

[PSCustomObject]@{
    Source = '核心合計'
    Covered = $covered
    Total = $total
    Coverage = '{0:F2}%' -f (100 * $covered / $total)
    Missing = $total - $covered
}
