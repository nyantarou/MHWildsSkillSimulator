$base='https://raw.githubusercontent.com/EXXXI/WildsSim/main/src/SimModel/MHWilds_'
function csv($name) { (Invoke-RestMethod ($base+$name+'.csv')) -split '\n' | Where-Object {$_} | ForEach-Object { $_.Trim().Split(',') -join '|' } }
function mh($name) { Invoke-RestMethod ('https://wilds.mhdb.io/ja/'+$name) }

$armor=mh armor
$skills=mh skills
$sets=mh armor/sets
$armorIndex=@{}
foreach ($a in $armor) {
  $id=$a.kind+'|'+$a.name
  if ($armorIndex.ContainsKey($id)) {$armorIndex[$id]=$null} else {$armorIndex[$id]=$a}
}
$skillIndex=@{}
foreach ($s in $skills) {$skillIndex[$s.name]=$s}
$levels=@{}
$groups=[ordered]@{}
$rules=@{}
$ruleRows=@{}
foreach ($row in (csv SKILL)) {
  $v=$row.Split('|')
  if ($v[3] -match '^(シリーズスキル|グループスキル)') {
    if (!$ruleRows[$v[0]]) {$ruleRows[$v[0]]=@{}}
    $ruleRows[$v[0]][[int]$v[2]]=$v[1]
  }
  if ($v[3] -notmatch '^(防具スキル|シリーズスキル|グループスキル)') {continue}
  $s=$skillIndex[$v[0]]
  if (!$s -or $s.kind -notin @('armor','set','group')) {continue}
  if ($v[3] -match '^防具スキル' -and $s.ranks.Count -ne [int]$v[2]) {continue}
  if ($v[3] -match '^防具スキル') {
    $levels[$v[0]]=[int]$v[2]
    $category=$v[3].Replace('防具スキル(','').Replace(')','')
    if (!$groups[$category]) {$groups[$category]=@{}}
    $groups[$category][$v[0]]=[int]$v[2]
  }
}
foreach ($s in $skills | Where-Object {$_.kind -in @('set','group') -and $_.ranks.Count -gt 0}) {
  $ranks=@($s.ranks | Sort-Object setPiecesRequired)
  if ($ranks | Where-Object {!$_.setPiecesRequired -or !$_.name}) {continue}
  if (!$ruleRows[$s.name] -or $ruleRows[$s.name].Count -ne $ranks.Count) {continue}
  if ($ranks | Where-Object {$ruleRows[$s.name][[int]$_.setPiecesRequired] -ne $_.name}) {continue}
  $rules[$s.name]=@{pieces=@($ranks | ForEach-Object {[int]$_.setPiecesRequired}); effects=@($ranks | ForEach-Object {$_.name}); kind=$s.kind}
}
$kinds=@{HEAD='head';BODY='chest';ARM='arms';WST='waist';LEG='legs'}
$result=@{}
$upgrades=[ordered]@{}
foreach ($part in $kinds.Keys) {
  $result[$kinds[$part]]=[System.Collections.Generic.List[object]]::new()
  foreach ($row in (csv ('EQUIP_'+$part))) {
    $v=$row.Split('|')
    $a=$armorIndex[$kinds[$part]+'|'+$v[0]]
    if (!$a) {continue}
    $slots=@($a.slots | Where-Object {$_ -gt 0})
    if (($slots -join ',') -ne (($v[2..4] -ne '0') -join ',')) {continue}
    $normal=@{}
    $sets=@()
    $raw=@{}
    for ($i=13;$i -lt 27;$i+=2) {if ($v[$i]) {$raw[$v[$i]]=[int]$v[$i+1]}}
    # WildsSimのラギア行にはグループ欄がない。MHDBの種別とα/βを照合して補う。
    if ($a.name -match '^ラギア(ヘルム|メイル|アーム|コイル|グリーヴ)(α|β)$') {
      $group = if ($Matches[2] -eq 'α') {'革細工の柔性'} else {'革細工の滑性'}
      if (!$raw.ContainsKey($group)) {$raw[$group]=1}
    }
    $valid=$true
    foreach ($s in $a.skills) {
      $name=$s.skill.name
      if ($rules.ContainsKey($name)) {
        if ($raw[$name] -ne 1) {$valid=$false}
        $sets+= $name
      } elseif ($levels.ContainsKey($name) -and $s.level -le $levels[$name]) {
        if ($raw[$name] -ne $s.level) {$valid=$false}
        $normal[$name]=[int]$s.level
      } else {$valid=$false}
    }
    if (!$valid -or $raw.Count -ne ($normal.Count+$sets.Count)) {continue}
    $result[$kinds[$part]].Add(@($a.name, [int[]]$slots, $normal, [string[]]$sets))
    # 上位の限界突破。左からレア5は3枠、レア6は2枠を1段階ずつ強化する。
    if ($a.rank -eq 'high' -and $a.rarity -in 5,6 -and $a.rarity -eq [int]$v[1]) {
      $sizes = [int[]]($slots + @(0,0,0))[0..2]
      $count = if ($a.rarity -eq 5) {3} else {2}
      for ($i=0; $i -lt $count; $i++) {
        if ($sizes[$i] -lt 3) {$sizes[$i]++}
      }
      $upgrades[$a.name] = [int[]]@($sizes | Where-Object {$_ -gt 0})
    }
  }
}
$out=@('{','  "groups": '+(ConvertTo-Json $groups -Depth 8 -Compress)+',','  "rules": '+(ConvertTo-Json $rules -Depth 8 -Compress)+',','  "parts": {')
$keys=@($result.Keys | Sort-Object)
foreach ($key in $keys) {
  $out+='    "'+$key+'": ['
  $lines=@(foreach ($entry in $result[$key]) {'      '+(ConvertTo-Json -InputObject $entry -Depth 8 -Compress)})
  $out+=($lines -join ",`n")
  $out+=('    ]'+$(if ($key -ne $keys[-1]) {','}))
}
$out+=@('  }','}')
Set-Content -LiteralPath src/armorData.json -Encoding utf8 -Value $out
$lines = foreach ($name in ($upgrades.Keys | Sort-Object)) {
  '  "' + $name + '": [' + ($upgrades[$name] -join ',') + ']'
}
Set-Content -LiteralPath src/armorUpgrades.json -Encoding utf8 -Value ("{`n"+($lines -join ",`n")+"`n}")
$result.GetEnumerator() | ForEach-Object {"$($_.Key) $($_.Value.Count)"}
