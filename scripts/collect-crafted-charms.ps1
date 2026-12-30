$ErrorActionPreference = 'Stop'
$charms = Invoke-RestMethod 'https://wilds.mhdb.io/ja/charms'
$rows = @($charms | Where-Object { !$_.random } | ForEach-Object {
  $_.ranks | ForEach-Object {
    $skills = @{}
    foreach ($entry in $_.skills) { $skills[$entry.skill.name] = [int]$entry.level }
    if ($skills.Count) { [PSCustomObject]@{ name = $_.name; skills = $skills } }
  }
})
$rows | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath src/craftedCharms.json -Encoding utf8
"生産護石 $($rows.Count) 点"
