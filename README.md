# Wake-on-LAN (WoL) Manager

A modern, lightweight, self-hosted **Wake-on-LAN Manager** designed specifically to run on a **Raspberry Pi alongside an existing Pi-hole installation**.

Turn on your gaming PC, home server, NAS, or workstation directly from your phone, tablet, or browser with one click, and watch live boot detection in real-time.

```text
📱 Phone / Browser (LAN or VPN)
         │
         │ HTTP (e.g. port 8080)
         ▼
┌────────────────────────────────────────────────────────┐
│ Raspberry Pi (Raspberry Pi OS 64-bit / ARM64)          │
│                                                        │
│  ┌───────────────────────┐   ┌───────────────────────┐ │
│  │ Pi-hole               │   │ WoL Manager           │ │
│  │ • DNS (Port 53)       │   │ • Web GUI (Port 8080) │ │
│  │ • Web Admin (Port 80) │   │ • Express REST API    │ │
│  │ • DHCP (Port 67)      │   │ • SQLite Database     │ │
│  │                       │   │ • WoL UDP Service     │ │
│  └───────────────────────┘   └───────────┬───────────┘ │
└──────────────────────────────────────────┼─────────────┘
                                           │
                                  UDP Magic Packet
                                   (Port 9 / 7)
                                           │
                                           ▼
                 ┌──────────────────┬───────────────┐
                 │                  │               │
                 ▼                  ▼               ▼
          ┌─────────────┐    ┌─────────────┐ ┌─────────────┐
          │  Gaming PC  │    │ Home Server │ │ NAS Storage │
          └─────────────┘    └─────────────┘ └─────────────┘
```

---

## Key Features

- ⚡ **Native UDP Magic Packet Transmission**: Built-in UDP socket broadcaster implementing the standard 102-byte Magic Packet (`6x 0xFF + 16x MAC`). No external cloud dependencies or third-party relays.
- ⏱️ **Active Boot Detection & Live Monitoring**: Automatically polls devices upon wake across multiple layers (TCP Syn/Rst, ICMP ping, and Linux ARP cache) to report exact boot times (e.g. *"Boot detected after 24s"*).
- 🥧 **Pi-hole Coexistence**: Pre-configured on port `8080` (customizable) to avoid conflicts with Pi-hole's web admin (port 80) and DNS server (port 53).
- 📱 **Mobile-First Touch GUI**: Designed with thumb-friendly controls, dark mode, high-contrast status badges, instant MAC address copying, and quick filter controls.
- 📦 **SQLite Volume Persistence**: Stores all devices, settings, and historical wake events in an SQLite database that persists outside the container across reboots and image updates.
- 🔒 **LAN-First Security**: Password-protected dashboard with bcrypt hashing, signed JWT sessions, login rate-limiting (brute-force defense), and non-root Docker execution.
- 🚀 **Raspberry Pi & ARM64 Ready**: Multi-architecture Docker image built specifically for `linux/arm64` and `linux/amd64`.

---

## Quick Start (Raspberry Pi Installation)

### Requirements
- **Raspberry Pi 4, 400, or 5** recommended (Raspberry Pi 3B+ also supported)
- **Raspberry Pi OS 64-bit** (Debian Bookworm or Bullseye)
- **Docker & Docker Compose** installed
- Network cable (Ethernet recommended for the Pi and target gaming PC)

### 1. Clone & Configure
Log into your Raspberry Pi via SSH:

```bash
git clone https://github.com/your-username/wol-manager.git
cd wol-manager

# Copy environment configuration
cp .env.example .env
```

*(Optional)* Review `.env`:
```bash
# Set a custom port if 8080 is in use
HOST_PORT=8080

# Generate a secure secret for JWT tokens
JWT_SECRET=$(openssl rand -hex 32)
```

### 2. Start with Docker Compose
```bash
docker compose up -d --build
```

### 3. Open the Dashboard
Navigate to the Raspberry Pi's IP in your browser or phone:
```text
http://<RASPBERRY_PI_IP>:8080
```
*(Example: `http://192.168.1.15:8080`)*

On first launch, you will be prompted to create your administrator username and password.

---

## Common Docker Commands

```bash
# View live logs
docker compose logs -f

# Restart container
docker compose restart

# Stop container
docker compose down

# Rebuild / update container
docker compose build --pull
docker compose up -d
```

### Automatic Start on Raspberry Pi Reboot
The container is configured with `restart: unless-stopped` in `docker-compose.yml`. As long as the Docker daemon is enabled on your Raspberry Pi:
```bash
sudo systemctl enable docker
```
the WoL Manager will automatically start whenever your Raspberry Pi boots up.

---

## Raspberry Pi Networking & UDP Broadcast

Wake-on-LAN operates by transmitting a UDP broadcast packet to the local network segment.

### Docker Bridge vs Host Networking

1. **Host Networking (`network_mode: host`) — Recommended for WoL**:
   In standard Docker bridge networking (`docker0`), raw UDP broadcast packets (`255.255.255.255`) may be filtered or dropped by the virtual bridge interface and never reach your physical switch.
   
   To use host networking:
   - Edit `docker-compose.yml`
   - Uncomment `network_mode: host`
   - Comment out `ports:`
   - Set `PORT=8080` in `.env`
   
   This shares the Raspberry Pi's native network stack, guaranteeing 100% reliable packet egress onto `eth0`.

2. **Bridge Mode with Subnet-Directed Broadcast**:
   If you prefer Docker port mapping (`8080:3000`), configure your device's **Broadcast Address** to your local subnet broadcast (e.g. `192.168.1.255` instead of `255.255.255.255`). The app includes an interface discovery tool under **Settings > Discovered Interfaces** to help you identify your exact subnet broadcast.

---

## Configuring Wake-on-LAN on a Windows 11 / 10 Gaming PC

To allow your Raspberry Pi to wake your PC from an unpowered/sleep state, ensure the following three steps are configured on your PC:

### Step 1: Motherboard BIOS / UEFI Settings
1. Restart your PC and tap `DEL` or `F2` to enter the BIOS/UEFI.
2. Navigate to **Advanced > APM Configuration** or **Power Management Setup**.
3. Enable **"Power On By PCI-E"** or **"Resume by Onboard LAN"** (varies by motherboard manufacturer: ASUS, MSI, Gigabyte, ASRock).
4. Disable **"ErP Ready"** or **"Deep Sleep"** (ErP shuts off standby +5VSB power to your Ethernet port when the PC is turned off, preventing the NIC from listening for magic packets).
5. Save changes (`F10`) and boot into Windows.

### Step 2: Windows Network Adapter Properties
1. Right-click the Start Menu and select **Device Manager**.
2. Expand **Network adapters**, right-click your Ethernet adapter (e.g., *Intel Ethernet Controller* or *Realtek PCIe GbE*), and select **Properties**.
3. Go to the **Power Management** tab:
   - Check **"Allow this device to wake the computer"**.
   - Check **"Only allow a magic packet to wake the computer"** (prevents random network traffic from waking your PC).
4. Go to the **Advanced** tab:
   - Ensure **"Wake on Magic Packet"** is set to **Enabled**.
   - Ensure **"Shutdown Wake-On-Lan"** or **"Energy Efficient Ethernet"** is enabled or not restricting standby power.

### Step 3: Disable Windows "Fast Startup" (Crucial)
Windows Fast Startup puts the system into a hybrid hibernation state on shutdown that frequently cuts power to the network card.
1. Open the classic **Control Panel** > **Power Options**.
2. Click **"Choose what the power buttons do"** in the left sidebar.
3. Click **"Change settings that are currently unavailable"** (administrator privileges).
4. **Uncheck "Turn on fast startup (recommended)"**.
5. Click **Save changes**.

---

## Manual Testing Procedure

1. **Find PC MAC and IP**:
   Open Command Prompt on your PC and run:
   ```cmd
   ipconfig /all
   ```
   Note the **Physical Address** (e.g., `D8-5E-D3-21-9B-A4`) and **IPv4 Address** (e.g., `192.168.1.50`).

2. **Add Device in Dashboard**:
   - Open `http://<RASPBERRY_PI_IP>:8080`
   - Click **Add Device**
   - Enter Name, MAC Address, IP Address, and Subnet Broadcast (`192.168.1.255`).
   - Click **Save**.

3. **Verify Sleep Wake**:
   - Put your PC into **Sleep** (`Win + X > Shut down or sign out > Sleep`).
   - On your phone or laptop, tap **[ WAKE ]** on the dashboard.
   - The card will indicate `WAKING...`. Within 5–15 seconds, your PC will wake and the card will switch to `ONLINE` displaying:
     *Boot detected after X seconds*.

4. **Verify Power-Off (Cold) Wake**:
   - Shut down the PC completely.
   - Tap **[ WAKE ]**.
   - The PC should power on, fans spin up, and Windows starts.

---

## Coexistence with Pi-hole

This application was engineered specifically not to interfere with Pi-hole:

| Service | Port | Protocol | Purpose | Conflict? |
|---|---|---|---|---|
| **Pi-hole** | 53 | UDP/TCP | Local DNS resolution | None |
| **Pi-hole** | 80 | TCP | Admin web interface (`lighttpd`) | None |
| **Pi-hole** | 67 | UDP | Local DHCP server (optional) | None |
| **WoL Manager** | 8080 | TCP | Dashboard Web GUI & REST API | None (independent port) |
| **WoL Manager** | 9 / 7 | UDP | Magic packet broadcast egress | None (outbound broadcast) |

If you have assigned a custom port to Pi-hole or use a reverse proxy (e.g. Nginx Proxy Manager, Caddy, Traefik), you can change `HOST_PORT` in `.env` to any port (e.g. `8090`, `3001`).

---

## Database Backups & Restore

The application stores all data in a single SQLite database: `./data/wol.db`.

### 1-Click GUI Backup
Navigate to **Settings > Database & Backup** and click **Download Backup (.db)** to save a copy directly to your client machine.

### Command-Line Backup
```bash
# Create a timestamped copy of the database
cp ./data/wol.db ./data/wol-backup-$(date +%Y%m%d).db
```

### Restore Procedure
```bash
# 1. Stop container
docker compose down

# 2. Replace database file
cp /path/to/backup.db ./data/wol.db

# 3. Start container
docker compose up -d
```

---

## Remote Access (Without Exposing Ports to Internet)

**Never expose your WoL Manager port directly to the public internet** using router port forwarding, as Wake-on-LAN can power on machines in your home.

Instead, use a secure, encrypted peer-to-peer mesh VPN:
- **Tailscale**: Install Tailscale on your Raspberry Pi (`curl -fsSL https://tailscale.com/install.sh | sh`) and enable Subnet Routing. You can then access `http://192.168.1.15:8080` securely from your phone anywhere in the world.
- **WireGuard**: Use PiVPN alongside Pi-hole.

---

## Architecture & REST API

The backend is built with modular services ready for homelab expansion:

```text
/server
  /db/
    database.ts           # SQLite initialization, WAL mode, schema
  /services/
    wolService.ts         # Magic packet construction & UDP broadcast
    networkService.ts     # Multi-layer probe (TCP RST/SYN, ICMP, ARP)
    monitoringService.ts  # Boot polling & live elapsed timer
    deviceService.ts      # Device validation & CRUD
    historyService.ts     # Audit log & CSV export
    authService.ts        # Bcrypt, JWT, and brute-force rate limiter
    settingsService.ts    # Persistent configuration
  /routes/
    deviceRoutes.ts       # /api/devices, /api/devices/:id/wake
    authRoutes.ts         # /api/auth/login, /api/auth/setup
    historyRoutes.ts      # /api/history
    settingsRoutes.ts     # /api/settings
    systemRoutes.ts       # /api/system/interfaces, /api/system/health, /api/system/backup
```

### REST API Endpoints

- `GET /api/devices` — List all configured devices
- `POST /api/devices` — Add new device
- `PUT /api/devices/:id` — Update device configuration
- `DELETE /api/devices/:id` — Remove device
- `POST /api/devices/:id/wake` — Transmit magic packet and begin boot polling
- `POST /api/devices/:id/test` — Test reachability probe (TCP, Ping, ARP)
- `POST /api/devices/wake-all` — Wake all enabled devices
- `GET /api/history` — Retrieve wake history logs
- `DELETE /api/history` — Clear history logs
- `GET /api/settings` — Get application settings
- `PUT /api/settings` — Update network and app settings
- `GET /api/system/interfaces` — Discover host network cards and broadcast addresses
- `GET /api/system/backup` — Download SQLite database file

---

## Running Automated Tests

Run the comprehensive test suite (testing MAC validation, magic packet construction, SQLite persistence, and security controls):

```bash
npm test
```

All tests execute using Node's native test runner (`node:test`).

---

## License

Distributed under the [MIT License](LICENSE).
