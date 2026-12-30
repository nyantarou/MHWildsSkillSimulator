$base='https://raw.githubusercontent.com/EXXXI/WildsSim/main/src/SimModel/MHWilds_'
function Read-CsvRows($name) {
  (Invoke-RestMethod ($base+$name+'.csv')) -split '\n' | Where-Object {$_}
}
$skills=Invoke-RestMethod 'https://wilds.mhdb.io/ja/skills'
$jewels=Invoke-RestMethod 'https://wilds.mhdb.io/ja/decorations'
$skillIndex=@{}
$jewelIndex=@{}
foreach ($skill in $skills | Where-Object {$_.kind -eq 'armor'}) {$skillIndex[$skill.name]=$skill.ranks.Count}
foreach ($jewel in $jewels | Where-Object {$_.kind -eq 'armor'}) {$jewelIndex[$jewel.name]=$jewel}
$verified=@()
foreach ($row in (Read-CsvRows DECO)) {
  $v=$row.Trim().Split(',')
  $jewel=$jewelIndex[$v[0]]
  if (!$jewel -or $v[3] -ne '0' -or $jewel.slot -ne [int]$v[2]) {continue}
  $raw=@{}
  for ($i=5;$i -lt 9;$i+=2) {if ($v[$i]) {$raw[$v[$i]]=[int]$v[$i+1]}}
  $effects=@{}
  $valid=$true
  foreach ($effect in $jewel.skills) {
    $name=$effect.skill.name
    if (!$skillIndex.ContainsKey($name) -or $effect.level -gt $skillIndex[$name] -or $raw[$name] -ne $effect.level) {$valid=$false}
    $effects[$name]=[int]$effect.level
  }
  if ($valid -and $effects.Count -eq $raw.Count -and $effects.Count -gt 0) {
    $verified+=,@($jewel.name,[int]$jewel.slot,$effects)
  }
}
$lines=@(foreach ($entry in $verified) {'  '+(ConvertTo-Json -InputObject $entry -Depth 5 -Compress)})
Set-Content -LiteralPath src/armorJewels.json -Encoding utf8 -Value ("[`n"+($lines -join ",`n")+"`n]")
"防具装飾品 $($verified.Count) 点"
