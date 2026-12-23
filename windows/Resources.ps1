# New resources only, on the isolated DC. Run after Provision.ps1 -Apply.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$root = 'C:\NusaShares'
$departments = 'HRD','Finance','IT','Operations','Sales'
$policy = 'NusaIT - Screen lock'
if (!$Apply) {
    Write-Output "Plan: AD user screen lock (600s), DNS WEB01, five restricted SMB shares under $root"
    return
}
Import-Module ActiveDirectory
Import-Module GroupPolicy
$domain = Get-ADDomain
if ($domain.DNSRoot -ne 'corp.nusait.test' -or $env:COMPUTERNAME -ne 'DC01') { throw 'Unexpected lab domain or server' }
if ((Test-Path $root) -or (Get-GPO -Name $policy -ErrorAction SilentlyContinue)) { throw 'Resources already exist. Inspect before retry.' }
foreach ($dept in $departments) {
    $group = Get-ADGroup "GG-$dept"
    if ($group.DistinguishedName -ne "CN=GG-$dept,OU=$dept,$($domain.DistinguishedName)") { throw 'Unexpected group' }
    if (Get-SmbShare -Name $dept -ErrorAction SilentlyContinue) { throw "Share exists: $dept" }
}
$admins = ([System.Security.Principal.SecurityIdentifier]'S-1-5-32-544').Translate([System.Security.Principal.NTAccount]).Value
New-Item -Type Directory -Path $root | Out-Null
New-GPO -Name $policy | Out-Null
$key = 'HKCU\Software\Policies\Microsoft\Windows\Control Panel\Desktop'
foreach ($setting in @{ScreenSaveActive='1'; ScreenSaverIsSecure='1'; ScreenSaveTimeOut='600'}.GetEnumerator()) {
    Set-GPRegistryValue -Name $policy -Key $key -ValueName $setting.Key -Type String -Value $setting.Value | Out-Null
}
foreach ($dept in $departments) {
    $folder = Join-Path $root $dept
    $member = "$($domain.NetBIOSName)\GG-$dept"
    New-Item -Type Directory -Path $folder | Out-Null
    & icacls.exe $folder /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' "${member}:(OI)(CI)M"
    if ($LASTEXITCODE -ne 0) { throw "ACL failure: $dept" }
    New-SmbShare -Name $dept -Path $folder -FullAccess $admins -ChangeAccess $member
    New-GPLink -Name $policy -Target "OU=$dept,$($domain.DistinguishedName)" | Out-Null
}
Add-DnsServerResourceRecordA -ZoneName $domain.DNSRoot -Name 'web01' -IPv4Address '10.42.70.20'
