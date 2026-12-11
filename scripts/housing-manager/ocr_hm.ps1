# 텍스트 층이 없는 문제지 쪽 이미지(p2_NN.png, 220dpi)를 윈도우 OCR(한국어)로 읽어 '쪽 TAB x TAB y TAB 줄' 텍스트로 저장한다.
# 사용: powershell -File ocr_hm.ps1 -Dir <쪽 이미지 폴더> -Out <ocr.txt>  → 결과는 ocr_rows_hm.py 로 문항 초안을 만든다.
param([string]$Dir, [string]$Out)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait() | Out-Null; $task.Result }
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$lang = New-Object Windows.Globalization.Language 'ko'
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
$sb = New-Object System.Text.StringBuilder
Get-ChildItem $Dir -Filter 'p2_*.png' | Sort-Object Name | ForEach-Object {
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($_.FullName)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $page = $_.BaseName
  foreach ($line in $result.Lines) {
    $first = $null; foreach ($wd in $line.Words) { if ($null -eq $first) { $first = $wd } }
    $r = $first.BoundingRect
    $x = [int]($r.X | Select-Object -First 1); $y = [int]($r.Y | Select-Object -First 1)
    [void]$sb.AppendLine("$page`t$x`t$y`t" + $line.Text)
  }
  $stream.Dispose()
}
[System.IO.File]::WriteAllText($Out, $sb.ToString(), (New-Object System.Text.UTF8Encoding $false))
