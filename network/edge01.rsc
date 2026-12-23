# RouterOS 7, blank isolated CHR only. Console access required. Import once.
:if ([:len [/ip address find]] > 0) do={ :error "Expected blank CHR" }
:if ([:len [/interface ethernet find where name="ether3"]] != 1) do={ :error "Need ether1/2/3" }
/system identity set name=EDGE01
/interface list add name=WAN
/interface list add name=OFFICE
/interface list add name=CLIENTS
/interface list member add list=WAN interface=ether1
/interface list member add list=WAN interface=ether2
/ip neighbor discovery-settings set discover-interface-list=none
/tool mac-server set allowed-interface-list=none
/tool mac-server mac-winbox set allowed-interface-list=none
/ip service disable [find where name!="ssh"]
/ip service set ssh address=10.42.30.0/24 disabled=no
/ipv6 settings set disable-ipv6=yes

# Create 802.1Q interfaces on the trunk. Only VLAN 70 is static.
:foreach id in={10;20;30;40;50;60;70} do={
    :local tag ("vlan" . $id)
    :local net ("10.42." . $id . ".")
    /interface vlan add name=$tag interface=ether3 vlan-id=$id
    /ip address add address=($net . "1/24") interface=$tag
    :if ($id != 70) do={
        :local dns "10.42.70.10"
        /interface list member add list=CLIENTS interface=$tag
        :if ($id = 50) do={
            :set dns "203.0.113.53"
        } else={
            /interface list member add list=OFFICE interface=$tag
        }
        /ip pool add name=$tag ranges=($net . "100-" . $net . "199")
        /ip dhcp-server add name=$tag interface=$tag address-pool=$tag lease-time=8h disabled=no
        /ip dhcp-server network add address=($net . "0/24") gateway=($net . "1") dns-server=$dns
    }
}

# Only permit client traffic from its assigned subnet (DHCP discovery is local).
/ip settings set rp-filter=loose
/ip firewall filter
add chain=input action=accept connection-state=established,related
add chain=input action=drop connection-state=invalid
add chain=input action=accept in-interface-list=CLIENTS protocol=udp src-port=68 dst-port=67
add chain=input action=accept in-interface-list=OFFICE protocol=icmp
add chain=input action=accept in-interface=vlan30 src-address=10.42.30.0/24 protocol=tcp dst-port=22
add chain=input action=drop comment="Deny other router access"
:foreach id in={10;20;30;40;50;60;70} do={
    /ip firewall filter add chain=forward action=drop in-interface=("vlan" . $id) src-address=("!10.42." . $id . ".0/24")
}
/ip firewall filter
add chain=forward action=accept connection-state=established,related
add chain=forward action=drop connection-state=invalid
add chain=forward action=accept in-interface-list=OFFICE dst-address=10.42.70.10 protocol=tcp dst-port=53,88,135,389,445,464,636,3268,3269,49152-65535 comment="Domain services and SMB"
add chain=forward action=accept in-interface-list=OFFICE dst-address=10.42.70.10 protocol=udp dst-port=53,88,123,389,464
add chain=forward action=accept in-interface-list=OFFICE dst-address=10.42.70.10 protocol=icmp
add chain=forward action=accept in-interface-list=OFFICE dst-address=10.42.70.20 protocol=tcp dst-port=8080 comment="Internal portal"
add chain=forward action=accept in-interface=vlan30 dst-address=10.42.70.20 protocol=tcp dst-port=22 comment="IT administration"
add chain=forward action=drop dst-address=10.42.0.0/16 comment="Other east-west traffic"
add chain=forward action=accept in-interface-list=CLIENTS out-interface-list=WAN
add chain=forward action=accept in-interface=vlan70 out-interface-list=WAN
add chain=forward action=drop comment="Default deny"
/ip firewall nat add chain=srcnat out-interface-list=WAN action=masquerade
/queue simple add name=Guest target=10.42.50.0/24 max-limit=5M/5M

# Attach isolated simulated WANs after filtering is in place.
/ip address add interface=ether1 address=192.0.2.2/30
/ip address add interface=ether2 address=198.51.100.2/30
/ip route add dst-address=0.0.0.0/0 gateway=192.0.2.1 distance=1 check-gateway=ping comment="ISP A"
/ip route add dst-address=0.0.0.0/0 gateway=198.51.100.1 distance=2 check-gateway=ping comment="ISP B"
