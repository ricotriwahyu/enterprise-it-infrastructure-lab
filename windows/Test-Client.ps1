# Run on a single-NIC lab client with the expected VLAN. No administrative changes.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [ValidateSet(10,20,30,40,50,60)] [int]$Vlan,
    [switch]$CheckSsh
)
$ErrorActionPreference = 'Stop'
$interfaces = @(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway })
if ($interfaces.Count -ne 1) { throw 'Expected exactly one active lab gateway' }
$nic = $interfaces[0]
if ($nic.IPv4DefaultGateway.NextHop -ne "10.42.$Vlan.1" -or
    @($nic.IPv4Address).Count -ne 1 -or $nic.IPv4Address.IPAddress -notlike "10.42.$Vlan.*") {
    throw 'Client address or default gateway differs from the planned VLAN. Check DHCP and port assignment.'
}
$office = $Vlan -ne 50
$targets = @(
    @{HostIP='10.42.70.10'; Port=53; Label='DNS TCP'; Expected=$office}
    @{HostIP='10.42.70.10'; Port=445; Label='SMB'; Expected=$office}
    @{HostIP='10.42.70.20'; Port=8080; Label='Portal'; Expected=$office}
)
if ($CheckSsh) { $targets += @{HostIP='10.42.70.20'; Port=22; Label='SSH'; Expected=($Vlan -eq 30)} }
foreach ($target in $targets) {
    $actual = Test-NetConnection -ComputerName $target.HostIP -Port $target.Port -InformationLevel Quiet -WarningAction SilentlyContinue
    [pscustomobject]@{
        UTC = [DateTime]::UtcNow.ToString('o')
        VLAN = $Vlan
        Service = $target.Label
        Endpoint = '{0}:{1}' -f $target.HostIP,$target.Port
        Expected = $target.Expected
        Reachable = $actual
        Matches = $actual -eq $target.Expected
    }
}
