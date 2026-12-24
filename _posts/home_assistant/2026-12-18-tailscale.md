---
title: "Home assistant setup 4/N - Tailscale and remote access"
date: 2026-12-18
body: Reaching Home Assistant, SSH and Domovoy when I’m away from home
description: How I use Tailscale to reach my Debian server, Home Assistant VM and Domovoy dashboard remotely.
copy_yaml: true
image: /assets/images/home-assistant/green-portal.jpg
cover:
  alt: "Rick and Morty stand beside a green portal in a school corridor"
  caption: "Rick opens a portal from a school corridor. Tailscale is how I get back to my server when I’m away."
  episode: "Rick and Morty S3E6 · Rest and Ricklaxation"
  source: "https://knowyourmeme.com/memes/20-minutes-adventure#origin"
---

In [part 3]({{ '/domovoy/' | relative_url }}) I moved the heating rules into Domovoy. There’s one bit I skipped. If I’m out of the house, how do I get to the dashboard on my phone to turn the heating up? Same question for SSH if I need to fix something on the server. I use Tailscale for remote access so I can reach them without forwarding ports on the router. At home I want my phone to connect directly over Wi-Fi, with Tailscale off.

## What I use Tailscale for

Tailscale joins my devices to a private network called a tailnet. I sign in on the devices I want to connect, and each one gets its own Tailscale address. I can then use that address even when my phone is outside my home network. The connection uses WireGuard. If the devices can’t connect directly, Tailscale can relay the encrypted traffic. [Tailscale connection types](https://tailscale.com/docs/reference/connection-types)

I have two devices on the tailnet that matter for this setup. One is my home server, which runs Docker and the SSH server. The other is Home Assistant OS, which runs in KVM from [part 1]({{ '/setup/' | relative_url }}). They’re on the same physical machine, but they have separate addresses. This matters when I’m trying to remember which one to put in the browser.

## Getting to the Debian server

Start with the [Tailscale Linux install guide](https://tailscale.com/docs/install/linux) on the server. Once it’s installed, run `sudo tailscale up` and open the sign-in link it prints. Install Tailscale on the laptop or phone too and sign in to the same tailnet. I use MagicDNS so I can use the name I see in the Machines page instead of looking up an IP every time. [MagicDNS](https://tailscale.com/docs/features/magicdns)

```sh
tailscale status
tailscale ping home-server
ssh myuser@home-server
```
Tailscale gets me to the server and OpenSSH still checks my usual key. If `tailscale ping` works but SSH doesn’t, I check that SSH is listening and that the network rules allow the connection. [SSH over Tailscale](https://tailscale.com/docs/reference/ssh-over-tailscale)

## Getting to Home Assistant

Home Assistant OS can run the Tailscale app itself. I add it under **Settings → Apps**, start it and sign it in to the same tailnet. The VM then shows up in the Machines page with its own name. I used that name at first. Once I enabled HTTPS in Home Assistant I needed to use a hostname that appears in its certificate, so the addresses I use now are in the HTTPS section below. [Home Assistant setup guide](https://tailscale.com/blog/remotely-access-home-assistant)

A subnet router would come in handy if I wanted to reach something like a printer that can’t run Tailscale. I haven’t needed one for these two machines. [Subnet routers](https://tailscale.com/docs/use-cases/personal-or-at-home-use/access-devices-without-tailscale)

## Clients

Now you can download Tailscale to your laptop or phone and connect to those machines from anywhere if they are up and alive.


## Opening the Domovoy dashboard

In Part 3 the Docker example bound the dashboard to `127.0.0.1`, so it was reachable from the Docker host. In my deployment I have a Compose override that publishes it on the host’s LAN and Tailscale addresses. Below is just the tailnet mapping. I set `DOMOVOY_TAILSCALE_IP` to the output of `tailscale ip -4` on Debian before running Compose. [Compose port mappings](https://docs.docker.com/reference/compose-file/services/#ports)

```yaml
services:
  domovoy-upstream:
    ports:
      - "${DOMOVOY_TAILSCALE_IP:?Set the Tailscale IPv4 address}:8765:8082"
```

That gives me `http://home-server:8765/dashboard/` over Tailscale. If I keep the loopback binding from Part 3, I can use an SSH tunnel. I run this on the laptop, then open `http://127.0.0.1:8765/dashboard/` there.

```sh
ssh -N -L 127.0.0.1:8765:127.0.0.1:8765 myuser@home-server
```

That’s the remote access bit. One caveat you have to take care of is that your machine has to boot home assistant and automatically boot when it shuts down. In my first months my BIOS settings didn't boot automatically on shutdown and every time a transient electricity cutoff happened I was at the mercy of someone going to my house to restart the server which is far from ideal for your house security.

## Local DNS with AdGuard Home

On home Wi-Fi I want my phone to go straight to the Home Assistant VM without worrying about IP addresses. I want to just type `ha.lcl` and have it take me to Home Assistant. I can add shortcuts like this for other services too. That’s why I use AdGuard for local DNS and DuckDNS for the names I get certificates for.


### Architecture

In these examples Debian has the fixed LAN address `192.168.10.10`, and the Home Assistant VM is at `192.168.10.20`.

At home, AdGuard points both `ha.lcl` and `ha-lan.home-example.duckdns.org` to the VM. When I type `http://ha.lcl`, the browser gets a redirect to `https://ha-lan.home-example.duckdns.org:8123/`. Home Assistant serves HTTPS directly on that port with its own certificate.

Away from home, Tailscale sends lookups under my DuckDNS domain to the same AdGuard server. AdGuard points `ha.home-example.duckdns.org` and `domovoy.home-example.duckdns.org` to Debian’s Tailscale IP. Caddy listens there on `8443` and uses the hostname to forward the request to Home Assistant or Domovoy. [Tailscale split DNS](https://tailscale.com/docs/reference/dns-in-tailscale#restricted-nameservers)

### Run AdGuard Home on Debian

I put this `docker-compose.yml` in `~/adguardhome` and ran `docker compose up -d` from that directory. The two mounts keep AdGuard’s settings and working data across container restarts. [AdGuard Home Docker setup](https://adguard-dns.io/kb/adguard-home/docker/)

```yaml
services:
  adguardhome:
    image: adguard/adguardhome
    container_name: adguardhome
    restart: unless-stopped
    ports:
      - "53:53/tcp"
      - "53:53/udp"
      - "8081:80/tcp"
      - "3000:3000/tcp"
    volumes:
      - ./work:/opt/adguardhome/work
      - ./conf:/opt/adguardhome/conf
```

I opened `http://192.168.10.10:3000` for the first-run wizard. I chose **All interfaces** for both listeners inside the container, left the DNS port on `53` and set the admin web port to `80`. I created an admin account and then signed back in at `http://192.168.10.10:8081`, the host port mapped to the web interface. [AdGuard Home first start](https://adguard-dns.io/kb/adguard-home/getting-started/#first-start)

### Add the Home Assistant DNS record

In **Filters → DNS rewrites**, I added `ha-lan.home-example.duckdns.org` with the answer `192.168.10.20`. The value is the VM’s address. I check both that rewrite and a regular lookup before pointing the router at AdGuard. [AdGuard Home DNS rewrites](https://github.com/AdguardTeam/AdGuardHome/wiki/Configuration#configuration-file)

```sh
dig @192.168.10.10 ha-lan.home-example.duckdns.org A +short
dig @192.168.10.10 example.org A +short
```

The first query should return `192.168.10.20`. The second should return a public IP. At this point I can test DNS before installing the certificate.

### Give Wi-Fi devices the AdGuard address

This applies to almost any router (except the shitty ones from Virgin Media). On my TP-Link I go to **Advanced → Network → LAN Settings → IPv4 → DHCP Server**. I leave DHCP on the router, set **Primary DNS** to `192.168.10.10` and leave **Secondary DNS** blank so clients use AdGuard for these names. The router asks for an IP address here. Port `8081` is for the admin page. [Archer NX210 DHCP settings](https://static.tp-link.com/upload/manual/2025/202505/20250509/1910013657_Archer%20NX210%28EU%291.0_UG_REV1.0.0.pdf#page=43)
This also means you'd make sure that your DNS server is on a machine with a static ip defined on the router settings.

I reconnect to Wi-Fi to get a fresh DHCP lease, then run `dig ha-lan.home-example.duckdns.org A +short` with Tailscale off. If the direct query to AdGuard worked and this one fails, I check the device’s DNS settings and AdGuard’s **Query Log** to see where the request went.

## HTTPS for Home Assistant and Domovoy

Now my phone can find Home Assistant by name on Wi-Fi. The next step is giving the VM a certificate for that name so I can use HTTPS so I can get rid of the annoying tls certificate warning in browser and also allow me to connect local services together over secured ports without tls errors.

### Register a name in DuckDNS

DuckDNS is a free dynamic DNS service. It gives me a public name that can follow my home connection’s IP address when it changes. It also lets me set a TXT record through its API. That’s how I prove I control the name to Let’s Encrypt while my phone still uses the private address it gets from AdGuard. [DuckDNS API](https://www.duckdns.org/spec.jsp)

I registered `home-example.duckdns.org` and saved the account token at `~/.config/duckdns/token` on Debian with permissions `600`. The `duckdns` container in the Compose file below is the updater for the whole setup. It makes an outbound request to DuckDNS every five minutes so the public IPv4 record tracks my router’s current address. The names under that DuckDNS domain share the public address. [DuckDNS API](https://www.duckdns.org/spec.jsp) · [DuckDNS container](https://docs.linuxserver.io/images/docker-duckdns/)

The same DuckDNS account can prove to Let’s Encrypt that I control the name. The ACME client asks DuckDNS to publish a temporary TXT record at `_acme-challenge.ha-lan.home-example.duckdns.org`. Let’s Encrypt looks up that TXT record in public DNS and issues the certificate after it sees the expected value. This is the DNS-01 challenge. It works with the router’s inbound ports closed because the check is a DNS lookup. The phone’s connection to Home Assistant is a separate step. [Let’s Encrypt DNS-01](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge)

### Issue the Home Assistant certificate

I run lego on Debian to request a certificate for `ha-lan.home-example.duckdns.org`. Lego uses the token file to publish the TXT challenge. It saves the certificate chain and key in `~/.config/duckdns/acme/certificates/`. I use the same job for a second certificate for Frigate, which I mount in [part 5]({{ '/cameras/#opening-frigate-over-https' | relative_url }}). The job requests the two names in sequence because DuckDNS shares one TXT value across names under a registration. [Lego’s DuckDNS provider](https://go-acme.github.io/lego/dns/duckdns/) · [DuckDNS TXT records](https://www.duckdns.org/spec.jsp)

```sh
name=ha-lan.home-example.duckdns.org
token_file="$HOME/.config/duckdns/token"
state_dir="$HOME/.config/duckdns/acme"
install -d -m 700 "$state_dir"

docker run --rm --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$token_file,dst=/run/secrets/duckdns_token,readonly" \
  --mount "type=bind,src=$state_dir,dst=/acme" \
  --env DUCKDNS_TOKEN_FILE=/run/secrets/duckdns_token \
  --env DUCKDNS_PROPAGATION_TIMEOUT=150 \
  goacme/lego:v5.10.3 run --server letsencrypt --accept-tos \
  --dns duckdns --domains "$name" --path /acme
```

On Debian the daily `renew-certificates.py` job checks the chain, hostname and matching private key. When Home Assistant needs a new certificate, `deploy-home-assistant-certificate.py` copies the files into `/ssl` through Home Assistant’s authenticated **Terminal & SSH** app. I keep the app’s SSH network port disabled and start it for the copy. The deploy script restarts Home Assistant Core after publishing the certificate and key together. [Terminal & SSH app](https://github.com/home-assistant/apps/blob/master/ssh/DOCS.md)

In Home Assistant, I set these fields under **Settings → System → Network → HTTP server** and confirmed the settings after the restart. Home Assistant serves HTTPS directly on port `8123`. The Duck DNS app on Home Assistant OS is stopped. Debian handles the public DNS updates and certificate renewals. [Home Assistant HTTP settings](https://www.home-assistant.io/integrations/http/)

| HTTP server field | Value |
| --- | --- |
| Server port | `8123` |
| SSL certificate path | `/ssl/duckdns-fullchain.pem` |
| SSL key path | `/ssl/duckdns-privkey.pem` |

### Test Home Assistant on Wi-Fi

Once Home Assistant restarts, I open `https://ha-lan.home-example.duckdns.org:8123/`. AdGuard gives the browser the VM’s address and the browser connects straight to Home Assistant on port `8123`.

```sh
curl -fsS -o /dev/null -w 'HTTP %{http_code}\n' https://ha-lan.home-example.duckdns.org:8123/
```

I get `HTTP 200` with the certificate verified. My `http://ha.lcl` browser shortcut redirects to the same address. I include `:8123` because Home Assistant listens on that port and a browser defaults to port `443` for HTTPS. I can use this URL on home Wi-Fi with Tailscale off as long as the device gets the local DNS answer from AdGuard.

### Add Caddy for HTTPS over Tailscale

I wanted Home Assistant and Domovoy on the same Debian IP and HTTPS port. Caddy takes over once the phone connects to port `8443`. It reads the hostname in the request and sends it to the right app. That’s the reverse proxy, and I added it for this remote path. The Wi-Fi connection above goes straight to the VM. [Caddy reverse proxy](https://caddyserver.com/docs/quick-starts/reverse-proxy)

Caddy gets a wildcard certificate using DuckDNS and DNS-01. It forwards Home Assistant requests to the VM over HTTPS and verifies the VM’s certificate against the LAN hostname. I enabled **Trust X-Forwarded-For** in Home Assistant and added Debian’s LAN IP to **Trusted proxies** (`192.168.10.10/32` in this example). [Caddy HTTPS upstreams](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#https) · [Home Assistant reverse proxy settings](https://www.home-assistant.io/integrations/http/#reverse-proxies)

The Domovoy dashboard from [part 3]({{ '/domovoy/' | relative_url }}) listens on HTTP on Docker port `8082`, published on Debian as `8765`. Caddy gives it an HTTPS address and asks for a password before forwarding requests to that port.

#### Build and run Caddy on Debian

The stock Caddy image needs the DuckDNS module, so my `Dockerfile` builds it with `xcaddy`.

```dockerfile
FROM caddy:2.11.9-builder-alpine AS builder
RUN xcaddy build v2.11.9 --with github.com/caddy-dns/duckdns@v0.5.0

FROM caddy:2.11.9-alpine
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
```

In the same directory I keep `compose.yml`, the `Caddyfile` and a `.env` file. I set `HTTPS_BIND` to the address from `tailscale ip -4` on Debian. The DuckDNS token lives outside the project at `~/.config/duckdns/token`, with permissions `600`.

```dotenv
DUCKDNS_SUBDOMAIN=home-example
HTTPS_BIND=100.90.0.10
HOME_ASSISTANT_UPSTREAM=https://192.168.10.20:8123
DOMOVOY_UPSTREAM=http://192.168.10.10:8765
```

```yaml
services:
  duckdns:
    image: lscr.io/linuxserver/duckdns:latest
    restart: unless-stopped
    environment:
      SUBDOMAINS: ${DUCKDNS_SUBDOMAIN}
      FILE__TOKEN: /run/secrets/duckdns_token
    secrets:
      - duckdns_token

  private-https:
    build: .
    restart: unless-stopped
    network_mode: host
    environment:
      DUCKDNS_SUBDOMAIN: ${DUCKDNS_SUBDOMAIN}
      HTTPS_BIND: ${HTTPS_BIND}
      HOME_ASSISTANT_UPSTREAM: ${HOME_ASSISTANT_UPSTREAM}
      DOMOVOY_UPSTREAM: ${DOMOVOY_UPSTREAM}
    entrypoint:
      - /bin/sh
      - -ec
      - |
        export DUCKDNS_TOKEN="$$(cat /run/secrets/duckdns_token)"
        test -n "$$DUCKDNS_TOKEN"
        exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
    secrets:
      - duckdns_token
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config

secrets:
  duckdns_token:
    file: ${HOME}/.config/duckdns/token

volumes:
  caddy-data:
  caddy-config:
```

Here is the part of my `Caddyfile` for Home Assistant and Domovoy. I replace `PASTE_BCRYPT_HASH_HERE` with the hash generated by `docker compose run --rm --entrypoint caddy private-https hash-password`.

```caddyfile
{
    admin off
    auto_https disable_redirects
    https_port 8443
}

*.{$DUCKDNS_SUBDOMAIN}.duckdns.org {
    bind {$HTTPS_BIND}

    tls {
        issuer acme {
            dir https://acme-v02.api.letsencrypt.org/directory
            dns duckdns {env.DUCKDNS_TOKEN}
        }
    }

    @ha host ha.{$DUCKDNS_SUBDOMAIN}.duckdns.org
    handle @ha {
        reverse_proxy {$HOME_ASSISTANT_UPSTREAM} {
            transport http {
                tls_server_name ha-lan.{$DUCKDNS_SUBDOMAIN}.duckdns.org
            }
        }
    }

    @domovoy host domovoy.{$DUCKDNS_SUBDOMAIN}.duckdns.org
    handle @domovoy {
        basic_auth {
            domovoy PASTE_BCRYPT_HASH_HERE
        }
        reverse_proxy {$DOMOVOY_UPSTREAM} {
            header_up Host {upstream_hostport}
            header_up -Authorization
        }
    }

    handle {
        respond "Unknown service" 404
    }
}
```

I start it with `docker compose up -d --build` and check `docker compose logs private-https` for the certificate request. Caddy stores its ACME account and certificate in the `caddy-data` volume. [Caddy TLS configuration](https://caddyserver.com/docs/caddyfile/directives/tls) · [Caddy DuckDNS module](https://github.com/caddy-dns/duckdns)

#### Use the same AdGuard server from Tailscale

I added two more rewrites to the same AdGuard instance. Both point at Debian’s Tailscale IP since Caddy is the service answering there.

| Name | AdGuard answer | What serves HTTPS |
| --- | --- | --- |
| `ha-lan.home-example.duckdns.org` | Home Assistant VM LAN IP | Home Assistant on `8123` |
| `ha.home-example.duckdns.org` | Debian Tailscale IP | Caddy on `8443` |
| `domovoy.home-example.duckdns.org` | Debian Tailscale IP | Caddy on `8443` |

In the Tailscale admin console under **DNS → Nameservers**, I added Debian’s Tailscale IP as a restricted nameserver for `home-example.duckdns.org`. That sends queries for these names to the same AdGuard instance while I’m away. [Tailscale split DNS](https://tailscale.com/docs/reference/dns-in-tailscale#restricted-nameservers)

### Set the addresses in the Home Assistant app

Under **Settings → System → Network**, I set **Local network** and **Internet** to the same addresses I use in the Companion app.

| Connection | Companion app setting | URL |
| --- | --- | --- |
| Home Wi-Fi | Internal URL | `https://ha-lan.home-example.duckdns.org:8123` |
| Away with Tailscale connected | External URL | `https://ha.home-example.duckdns.org:8443` |

I select my home Wi-Fi network in the Companion app so it knows when to use the Internal URL. The app needs location permission to read the Wi-Fi network name. Domovoy is at `https://domovoy.home-example.duckdns.org:8443/dashboard/` with Tailscale connected. [Companion app connection settings](https://companion.home-assistant.io/docs/troubleshooting/networking/)

### Test from outside the home network

For a phone test, I turn off Wi-Fi, connect Tailscale and open the External URL in the browser. For a laptop test over a phone hotspot, I turn off Wi-Fi on the phone too. My first hotspot test still shared the home internet connection and the laptop could still reach the VM’s LAN address.

On the next switch, the laptop got HTTP 200 from Caddy over Tailscale. The LAN name still resolved to the VM’s LAN address, but connecting to port `8123` timed out. Back on home Wi-Fi, the LAN URL worked again. If the remote URL times out, I check **Use Tailscale DNS settings** and compare the DNS answers. AdGuard should return Caddy’s Tailscale address for the remote name. Public DNS returns the router’s public IP. If the browser works and the app fails, I check that the External URL includes `:8443`. [Tailscale DNS settings](https://tailscale.com/docs/features/client/manage-preferences#use-tailscale-dns-settings)

### When the LAN URL fails on home Wi-Fi

I ran into these issues with my phones, both couldn't use the local lan names for my instances. The LAN URL uses a public DuckDNS name. It reaches the VM because my AdGuard rewrite returns the VM’s private address for that name. If a phone uses a VPN or privacy feature that sends the lookup to a public resolver, the same name can send it to my router’s public IP. The phone settings below are ways to test that explanation on each device.

- **Pixel 9 with VPN by Google.** Google documents that local traffic can stay on Wi-Fi while the VPN handles DNS. Under **Settings → Network & internet → VPN → VPN by Google → Exclude selected apps**, add Home Assistant and retry in the Companion app. For a test in the browser as well, use **Pause VPN on selected networks** for the home Wi-Fi network. [How VPN by Google handles DNS](https://support.google.com/fi/answer/10388412) · [Pixel VPN settings](https://support.google.com/pixelphone/answer/2819573)
- **iPhone with iCloud Private Relay.** Apple keeps traffic it recognizes as local on the LAN. If it treats the DuckDNS hostname as public and sends it through Private Relay, the lookup can miss the rewrite. Under **Settings → Wi-Fi**, tap the info button next to the home network, turn off **Limit IP Address Tracking**, and retry the LAN URL in Safari. Turn it back on if the result is the same. Apple applies that network setting across devices signed in to the same Apple Account. If Safari works and the Companion app fails, check the app’s Internal URL and its permission under **Settings → Privacy & Security → Local Network**. [Private Relay network behaviour](https://www.apple.com/icloud/docs/iCloud_Private_Relay_Overview_Dec2021.pdf#page=9) · [Private Relay settings](https://support.apple.com/en-ie/102022) · [Local Network permission](https://support.apple.com/en-us/102229)

### Direct access from the internet

For remote access without Tailscale, one option would be to forward TCP `443` from the router to a LAN-facing Caddy listener that serves the Home Assistant hostname. This would make the Home Assistant login reachable from the internet. The Caddy listener above binds to the Tailscale address and also serves Domovoy, so I would use a separate listener for that setup. The DNS-01 certificate setup already works with the router’s inbound ports closed. [Caddy listener configuration](https://caddyserver.com/docs/caddyfile/directives/bind) · [Let’s Encrypt DNS-01](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge)
