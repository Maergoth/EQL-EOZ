#requires -Version 7.4
# Run on the release owner's Windows account after checking the published build.
param(
    [Parameter(Mandatory)][ValidatePattern('^v[0-9]+\.[0-9]+\.[0-9]+$')][string]$Tag,
    [Parameter(Mandatory)][string]$AuthorityFile,
    [Parameter(Mandatory)][string]$OutFile,
    [ValidateSet('Maergoth/EQL-EOZ','Maergoth/EQL-EOZ-Releases')][string]$Repository = 'Maergoth/EQL-EOZ'
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Run from the Windows account that owns the protected release key.' }
$release = gh api "repos/$Repository/releases/tags/$Tag" | ConvertFrom-Json
if ($LASTEXITCODE -or !$release -or $release.tag_name -cne $Tag -or $release.draft -or $release.prerelease) {
    throw 'Expected a published stable tag.'
}
$version = $Tag.Substring(1)
$assets = foreach ($name in @("EQLWiki-Eye-of-Zomm-Setup-$version-x64.exe","EQLWiki-Eye-of-Zomm-$version-x64.AppImage","EQLWiki-Eye-of-Zomm-$version-x64.deb")) {
    $matchesForFile = @($release.assets | Where-Object { $_.name -ceq $name })
    $asset = $matchesForFile[0]
    if ($matchesForFile.Count -ne 1 -or $asset.digest -cnotmatch '^sha256:[0-9a-f]{64}$' -or
        $asset.size -lt 1 -or $asset.size -gt 512MB -or $asset.state -ne 'uploaded' -or
        $asset.browser_download_url -cne "https://github.com/$Repository/releases/download/$Tag/$name") {
        throw "Unexpected asset $name"
    }
    $asset | Select-Object name,browser_download_url,size,digest
}
$index = [ordered]@{ schema=1; repository=$Repository
    expires=[DateTimeOffset]::UtcNow.AddDays(180).ToUnixTimeMilliseconds()
    releases=@(@{tag_name=$Tag; prerelease=$false; assets=$assets})
}
$payload = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($index | ConvertTo-Json -Compress -Depth 7)))
$pin = node -p "require(process.argv[1]).release.replace(/\s/g,'')" (Join-Path $PSScriptRoot '../desktop/update-keys.cjs')
if ($LASTEXITCODE -or !$pin) { throw 'Missing pinned release authority.' }
$key = [Security.Cryptography.ECDsa]::Create()
try {
    $raw = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($AuthorityFile),$null,'CurrentUser')
    $read = 0
    $key.ImportPkcs8PrivateKey($raw,[ref]$read)
    if ($read -ne $raw.Length -or ($key.ExportSubjectPublicKeyInfoPem() -replace '\s','') -cne $pin) {
        throw 'Unexpected release signing key.'
    }
    $sig = $key.SignData([Text.Encoding]::UTF8.GetBytes("EQL-RELEASES-1`n"+$payload),
        [Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.DSASignatureFormat]::Rfc3279DerSequence)
} finally {
    if ($raw) { [Array]::Clear($raw,0,$raw.Length) }
    $key.Dispose()
}
$envelope = [ordered]@{payload=$payload; signature=[Convert]::ToBase64String($sig)} | ConvertTo-Json -Compress
[IO.File]::WriteAllText($OutFile,$envelope,[Text.UTF8Encoding]::new($false))
Write-Output "Signed $Tag for $Repository with $($assets.Count) installers."
