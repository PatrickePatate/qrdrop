use std::net::{IpAddr, UdpSocket};

// Connecting a UDP socket sends nothing; it only asks the OS which interface routes outward...
pub fn lan_ip() -> Option<IpAddr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;

    Some(socket.local_addr().ok()?.ip())
}

/// The address a peer on the same network can reach this client at, if any.
pub fn reachable_lan_ip(client: IpAddr) -> Option<IpAddr> {
    match client {
        IpAddr::V4(ip) if ip.is_loopback() => lan_ip().filter(|ip| matches!(ip, IpAddr::V4(v4) if v4.is_private())),
        IpAddr::V4(ip) if ip.is_private() => Some(client),
        IpAddr::V6(ip) => ip.to_ipv4_mapped().and_then(|v4| reachable_lan_ip(IpAddr::V4(v4))),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_private_addresses_are_shared() {
        assert_eq!(
            reachable_lan_ip("192.168.1.20".parse().unwrap()),
            Some("192.168.1.20".parse().unwrap())
        );
        assert_eq!(
            reachable_lan_ip("::ffff:10.0.0.4".parse().unwrap()),
            Some("10.0.0.4".parse().unwrap())
        );
        assert_eq!(reachable_lan_ip("203.0.113.5".parse().unwrap()), None);
        assert_eq!(reachable_lan_ip("2001:db8::1".parse().unwrap()), None);
    }
}
