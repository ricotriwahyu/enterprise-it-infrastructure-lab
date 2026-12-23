# Separate, offline RouterOS VM acting as both provider gateways.
# ether1 connects only to EDGE01 ether1, ether2 only to EDGE01 ether2.
:if ([:len [/ip address find]] > 0) do={ :error "Expected blank upstream VM" }
/system identity set name=ISP-LAB
/interface bridge add name=loopback protocol-mode=none
/ip address add address=203.0.113.53/32 interface=loopback
/ip address add address=192.0.2.1/30 interface=ether1
/ip address add address=198.51.100.1/30 interface=ether2
/ip dns static add name=probe.nusait.test address=203.0.113.53
/ip firewall filter
add chain=input action=accept connection-state=established,related
add chain=input action=accept protocol=icmp
add chain=input action=accept protocol=udp dst-port=53 dst-address=203.0.113.53
add chain=input action=accept protocol=tcp dst-port=53 dst-address=203.0.113.53
add chain=input action=drop
add chain=forward action=drop
/ip dns set allow-remote-requests=yes
