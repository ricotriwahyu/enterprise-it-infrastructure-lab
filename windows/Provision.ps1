# Windows PowerShell 5.1 on DC01. Preview by default. New accounts start disabled.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$domain = 'corp.nusait.test'
$base = 'DC=corp,DC=nusait,DC=test'
$departments = [ordered]@{ HRD=8; Finance=10; IT=5; Operations=15; Sales=12 }
$plan = foreach ($dept in $departments.Keys) {
    foreach ($number in 1..$departments[$dept]) {
        [pscustomobject]@{
            Sam = '{0}{1:00}' -f $dept.ToLowerInvariant(), $number
            Department = $dept
            Group = "GG-$dept"
            OU = "OU=$dept,$base"
        }
    }
}
if (!$Apply) { return $plan }
Import-Module ActiveDirectory
if ((Get-ADDomain).DNSRoot -ne $domain -or $env:COMPUTERNAME -ne 'DC01') {
    throw 'Run only on DC01 in the isolated corp.nusait.test forest.'
}
foreach ($dept in $departments.Keys) {
    $ou = "OU=$dept,$base"
    if (!(Get-ADOrganizationalUnit -SearchBase $base -SearchScope OneLevel -Filter "Name -eq '$dept'")) {
        New-ADOrganizationalUnit -Name $dept -Path $base
    }
    $name = "GG-$dept"
    $group = Get-ADGroup -Filter "SamAccountName -eq '$name'"
    if (!$group) {
        $group = New-ADGroup -Name $name -SamAccountName $name -GroupScope Global -GroupCategory Security -Path $ou -PassThru
    }
    if ($group.DistinguishedName -ne "CN=$name,$ou") { throw "Unexpected group: $name" }
}
foreach ($item in $plan) {
    $sam = $item.Sam
    $user = Get-ADUser -Filter "SamAccountName -eq '$sam'" -Properties MemberOf,Description
    if (!$user) {
        New-ADUser -Name $sam -SamAccountName $sam -UserPrincipalName "$sam@$domain" `
            -Department $item.Department -Description 'NusaIT Lab' -Path $item.OU -Enabled $false
        $user = Get-ADUser $sam -Properties MemberOf,Description
    }
    if ($user.Description -ne 'NusaIT Lab' -or $user.DistinguishedName -ne "CN=$sam,$($item.OU)") {
        throw "Unexpected existing account: $sam"
    }
    $group = Get-ADGroup $item.Group
    if ($user.MemberOf -notcontains $group.DistinguishedName) {
        Add-ADGroupMember -Identity $group -Members $user
    }
    $item
}
