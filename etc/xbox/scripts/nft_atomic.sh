#!/bin/sh
# Atomic nftables manager for X-box (tproxy, tun, redirect, mixed, enhance) with full IPv4 + IPv6 support

[ -f "/etc/xbox/setting.ini" ] && eval "$(sed -n "s/^[[:space:]]*\([a-zA-Z_][a-zA-Z0-9_]*\)[[:space:]]*=[[:space:]]*\(.*\)/\1=\2/p" /etc/xbox/setting.ini)"

apply_nftables_atomic() {
  [ -f "/etc/xbox/setting.ini" ] && eval "$(sed -n "s/^[[:space:]]*\([a-zA-Z_][a-zA-Z0-9_]*\)[[:space:]]*=[[:space:]]*\(.*\)/\1=\2/p" /etc/xbox/setting.ini)"
  lan_if="${lan_bridge:-br-lan}"
  tun_dev="${tun_device:-tun0}"
  t_port="${tproxy_port:-9898}"
  r_port="${redir_port:-9797}"
  d_port="${mihomo_dns_port:-1053}"
  r_mark="${routing_mark:-0x29a}"
  p_mark="${proxy_fwmark:-0x1000000}"
  net_mode="${network_mode:-tproxy}"
  quic_opt="${quic:-disable}"
  ipv6_opt="${ipv6:-false}"
  block_doh_opt="${block_doh:-false}"
  tmp_nft="/tmp/xbox_atomic.nft"

  bypass_elem=""
  if [ -n "${bypass_ips:-}" ]; then
    clean_byp=$(echo "$bypass_ips" | tr ',' '\n' | sed 's/^[ \t]*//;s/[ \t]*$//' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+(/[0-9]+)?$' | paste -sd ', ' -)
    [ -n "$clean_byp" ] && bypass_elem="elements = { $clean_byp }"
  fi

  quic_mangle=""
  if [ "$quic_opt" = "disable" ]; then
    quic_mangle="iifname \"${lan_if}\" udp dport { 80, 443 } reject"
  fi

  ipv6_guard=""
  if [ "$ipv6_opt" != "true" ]; then
    ipv6_guard="
    chain ipv6_input_guard {
        type filter hook input priority filter - 15; policy accept;
        iifname \"${lan_if}\" meta nfproto ipv6 th dport { 53, 853 } drop
    }
    chain ipv6_forward_guard {
        type filter hook forward priority filter - 15; policy accept;
        iifname \"${lan_if}\" meta l4proto { tcp, udp } th dport 853 drop
        iifname \"${lan_if}\" meta nfproto ipv6 drop
    }"
  else
    ipv6_guard="
    chain dot_guard {
        type filter hook forward priority filter - 15; policy accept;
        iifname \"${lan_if}\" meta l4proto { tcp, udp } th dport 853 drop
    }"
  fi

  pre_mangle_rules=""
  pre_nat_rules=""
  fwd_filter_block=""
  out_route_rules=""
  tun_extra_chains=""

  case "$net_mode" in
    tproxy)
      if [ "$ipv6_opt" = "true" ]; then
        pre_mangle_rules="
        ip daddr 198.18.0.0/15 meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        ip6 daddr fc00::/18 meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip6 to [::1]:${t_port} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta nfproto ipv4 meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"${lan_if}\" meta nfproto ipv6 meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip6 to [::1]:${t_port} accept
        iifname \"lo\" meta nfproto ipv4 meta mark ${p_mark} meta l4proto { tcp, udp } tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"lo\" meta nfproto ipv6 meta mark ${p_mark} meta l4proto { tcp, udp } tproxy ip6 to [::1]:${t_port} accept"
        out_route_rules="
        ip daddr 198.18.0.0/15 meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
      else
        pre_mangle_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta l4proto { tcp, udp } meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"lo\" meta nfproto ipv4 meta mark ${p_mark} meta l4proto { tcp, udp } tproxy ip to 127.0.0.1:${t_port} accept"
        out_route_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
      fi
      ;;
    tun)
      if [ "$ipv6_opt" = "true" ]; then
        pre_mangle_rules="
        iifname \"${tun_dev}\" return
        ip daddr 198.18.0.0/15 meta l4proto { tcp, udp } meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta l4proto { tcp, udp } meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
        out_route_rules="
        ip daddr 198.18.0.0/15 meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
      else
        pre_mangle_rules="
        meta nfproto != ipv4 return
        iifname \"${tun_dev}\" return
        ip daddr 198.18.0.0/15 meta l4proto { tcp, udp } meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
        out_route_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        meta l4proto { tcp, udp } meta mark set ${p_mark} accept"
      fi
      tun_extra_chains="
      chain forward_tun {
        type filter hook forward priority filter - 5; policy accept;
        iifname \"${tun_dev}\" accept
        oifname \"${tun_dev}\" accept
      }
      chain forward_tun_mss {
        type filter hook forward priority mangle; policy accept;
        oifname \"${tun_dev}\" tcp flags syn tcp option maxseg size set rt mtu
      }
      chain srcnat_tun {
        type nat hook postrouting priority srcnat; policy accept;
        oifname \"${tun_dev}\" masquerade
      }"
      ;;
    tun-auto)
      pre_mangle_rules="
        return"
      out_route_rules="
        return"
      tun_extra_chains="
      chain forward_tun {
        type filter hook forward priority filter - 5; policy accept;
        iifname \"${tun_dev}\" accept
        oifname \"${tun_dev}\" accept
      }
      chain forward_tun_mss {
        type filter hook forward priority mangle; policy accept;
        oifname \"${tun_dev}\" tcp flags syn tcp option maxseg size set rt mtu
      }
      chain srcnat_tun {
        type nat hook postrouting priority srcnat; policy accept;
        oifname \"${tun_dev}\" masquerade
      }"
      ;;
    enhance)
      if [ "$ipv6_opt" = "true" ]; then
        pre_mangle_rules="
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        ip6 daddr fc00::/18 meta l4proto udp meta mark set ${p_mark} tproxy ip6 to [::1]:${t_port} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta nfproto ipv4 meta l4proto udp meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"${lan_if}\" meta nfproto ipv6 meta l4proto udp meta mark set ${p_mark} tproxy ip6 to [::1]:${t_port} accept
        iifname \"lo\" meta nfproto ipv4 meta mark ${p_mark} meta l4proto udp tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"lo\" meta nfproto ipv6 meta mark ${p_mark} meta l4proto udp tproxy ip6 to [::1]:${t_port} accept"
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        ip6 daddr fc00::/18 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        iifname \"${lan_if}\" meta l4proto tcp redirect to :${r_port}"
        out_route_rules="
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        meta l4proto udp meta mark set ${p_mark} accept"
      else
        pre_mangle_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta l4proto udp meta mark set ${p_mark} tproxy ip to 127.0.0.1:${t_port} accept
        iifname \"lo\" meta nfproto ipv4 meta mark ${p_mark} meta l4proto udp tproxy ip to 127.0.0.1:${t_port} accept"
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        iifname \"${lan_if}\" meta nfproto ipv4 meta l4proto tcp redirect to :${r_port}"
        out_route_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        meta l4proto udp meta mark set ${p_mark} accept"
      fi
      ;;
    mixed)
      if [ "$ipv6_opt" = "true" ]; then
        pre_mangle_rules="
        iifname \"${tun_dev}\" return
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        iifname \"${lan_if}\" meta l4proto udp meta mark set ${p_mark} accept"
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        ip6 daddr fc00::/18 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        iifname "${lan_if}" meta l4proto tcp redirect to :${r_port}"
        out_route_rules="
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip6 daddr fc00::/18 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        ${quic_mangle}
        meta l4proto udp meta mark set ${p_mark} accept"
      else
        pre_mangle_rules="
        meta nfproto != ipv4 return
        iifname "${tun_dev}" return
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        iifname "${lan_if}" meta l4proto udp meta mark set ${p_mark} accept"
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        iifname "${lan_if}" meta nfproto ipv4 meta l4proto tcp redirect to :${r_port}"
        out_route_rules="
        meta nfproto != ipv4 return
        ip daddr 198.18.0.0/15 meta l4proto udp meta mark set ${p_mark} accept
        ip daddr @ReservedIP4 return
        ${quic_mangle}
        meta l4proto udp meta mark set ${p_mark} accept"
      fi
      tun_extra_chains="
      chain forward_tun {
        type filter hook forward priority filter - 5; policy accept;
        iifname "${tun_dev}" accept
        oifname "${tun_dev}" accept
      }
      chain forward_tun_mss {
        type filter hook forward priority mangle; policy accept;
        oifname "${tun_dev}" tcp flags syn tcp option maxseg size set rt mtu
      }
      chain srcnat_tun {
        type nat hook postrouting priority srcnat; policy accept;
        oifname "${tun_dev}" masquerade
      }"
      ;;
    redirect|*)
      pre_mangle_rules="
        return"
      if [ "$ipv6_opt" = "true" ]; then
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        ip6 daddr fc00::/18 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        ip6 daddr @ReservedIP6 return
        iifname "${lan_if}" meta l4proto tcp redirect to :${r_port}"
      else
        pre_nat_rules="
        ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        ip daddr @ReservedIP4 return
        iifname "${lan_if}" meta nfproto ipv4 meta l4proto tcp redirect to :${r_port}"
      fi
      fwd_filter_block="
      chain forward_redirect_udp {
        type filter hook forward priority filter; policy accept;
        iifname "${lan_if}" oifname != "${lan_if}" ip saddr @bypass_ipv4 accept
        iifname "${lan_if}" oifname != "${lan_if}" meta l4proto udp drop
      }"
      out_route_rules="
      return"
      ;;
    esac
    if [ "$net_mode" = "tproxy" ] || [ "$net_mode" = "tun" ] || [ "$net_mode" = "tun-auto" ] || [ "$net_mode" = "ebpf" ]; then
      pre_nat_rules="
      fib daddr type local return
      ip saddr @bypass_ipv4 return
      ip daddr @ReservedIP4 return"
      [ "$ipv6_opt" = "true" ] && pre_nat_rules="${pre_nat_rules}
      ip6 daddr @ReservedIP6 return"
    fi

    if [ "$ipv6_opt" = "true" ]; then
      pre_dns_rule="ip saddr @bypass_ipv4 return
      iifname "${lan_if}" meta l4proto { tcp, udp } th dport 53 redirect to :${d_port}"
    else
      pre_dns_rule="ip saddr @bypass_ipv4 return
      iifname "${lan_if}" meta nfproto ipv4 meta l4proto { tcp, udp } th dport 53 redirect to :${d_port}"
    fi

    if [ "$net_mode" = "redirect" ] || [ "$net_mode" = "mixed" ] || [ "$net_mode" = "enhance" ]; then
      if [ "$ipv6_opt" = "true" ]; then
        out_nat_block="
        chain output_dns {
          type nat hook output priority dstnat; policy accept;
          meta mark ${r_mark} return
          fib daddr type local return
          meta l4proto { tcp, udp } th dport 53 redirect to :${d_port}
          ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
          ip6 daddr fc00::/18 meta l4proto tcp redirect to :${r_port}
          ip saddr @bypass_ipv4 return
          ip daddr @ReservedIP4 return
          ip6 daddr @ReservedIP6 return
          meta l4proto tcp redirect to :${r_port}
        }"
      else
        out_nat_block="
        chain output_dns {
          type nat hook output priority dstnat; policy accept;
          meta mark ${r_mark} return
          meta l4proto { tcp, udp } th dport 53 redirect to :${d_port}
          ip daddr 198.18.0.0/15 meta l4proto tcp redirect to :${r_port}
          ip saddr @bypass_ipv4 return
          ip daddr @ReservedIP4 return
          meta l4proto tcp redirect to :${r_port}
        }"
      fi
    elif [ "$net_mode" = "ebpf" ]; then
      out_nat_block=""
      pre_dns_rule="return"
    else
      out_nat_block="
      chain output_dns {
        type nat hook output priority dstnat; policy accept;
        meta mark ${r_mark} return
        meta l4proto { tcp, udp } th dport 53 redirect to :${d_port}
      }"
    fi
  cat << NFT > "$tmp_nft"
table inet x-box
delete table inet x-box
table inet x-box {
  set bypass_ipv4 {
    type ipv4_addr
    flags interval
    ${bypass_elem}
  }
  set ReservedIP4 {
    type ipv4_addr
    flags interval
    elements = { 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8,
      169.254.0.0/16, 172.16.0.0/12, 192.0.0.0/24, 192.0.2.0/24,
      192.88.99.0/24, 192.168.0.0/16, 198.51.100.0/24,
      203.0.113.0/24, 224.0.0.0/3 }
  }
  $( [ "$ipv6_opt" = "true" ] && cat << 'RES6'
  set ReservedIP6 {
    type ipv6_addr
    flags interval
    elements = { ::/128, ::1/128, ::ffff:0:0/96, 64:ff9b::/96,
      100::/64, 2001::/32, 2001:db8::/32, 2002::/16,
      fe80::/10, ff00::/8 }
  }
RES6
)
  set PublicDoH4 {
    type ipv4_addr
    elements = { 1.1.1.1, 1.0.0.1, 8.8.8.8, 8.8.4.4, 9.9.9.9, 149.112.112.112, 94.140.14.14, 94.140.15.15, 208.67.222.222, 208.67.220.220 }
  }
  $( [ "$ipv6_opt" = "true" ] && cat << 'DOH6'
  set PublicDoH6 {
    type ipv6_addr
    elements = { 2606:4700:4700::1111, 2606:4700:4700::1001, 2001:4860:4860::8888, 2001:4860:4860::8844, 2620:fe::fe, 2620:fe::9, 2a10:50c0::ad1:ff, 2a10:50c0::ad2:ff }
  }
DOH6
  )
  ${ipv6_guard}
  chain prerouting_proxy {
        type filter hook prerouting priority mangle; policy accept;
        meta l4proto { tcp, udp } th dport { 53, ${d_port} } return
        fib daddr type local return
        ip saddr @bypass_ipv4 return
        meta mark ${r_mark} return
        $( [ "$block_doh_opt" = "true" ] && echo "iifname \"${lan_if}\" ip daddr @PublicDoH4 meta l4proto { tcp, udp } th dport { 443, 853 } reject with icmp port-unreachable" )
        $( [ "$block_doh_opt" = "true" ] && [ "$ipv6_opt" = "true" ] && echo "iifname \"${lan_if}\" ip6 daddr @PublicDoH6 meta l4proto { tcp, udp } th dport { 443, 853 } reject with icmpv6 port-unreachable" )
        ${pre_mangle_rules}
    }
    chain prerouting_dns {
        type nat hook prerouting priority dstnat; policy accept;
        ${pre_dns_rule}
        ${pre_nat_rules}
    }
    ${fwd_filter_block}
    ${tun_extra_chains}
    chain output_proxy {
      type route hook output priority mangle; policy accept;
      meta mark ${r_mark} return
      oifname "lo" return
      ip saddr @bypass_ipv4 return
      meta l4proto { tcp, udp } th dport { 53, ${d_port} } return
      ${out_route_rules}
    }
    ${out_nat_block}
}
NFT
nft -f "$tmp_nft"
rc=$?
rm -f "$tmp_nft" 2>/dev/null || true
return $rc
}

# Izinkan paket keluar dari core (mark 0x29a / 666) melewati filter ct state invalid di fw4

if nft list chain inet fw4 accept_to_wan >/dev/null 2>&1; then
  if ! nft list chain inet fw4 accept_to_wan | grep -q "0x29a"; then
    nft insert rule inet fw4 accept_to_wan meta mark 0x29a accept 2>/dev/null || true
  fi
fi
