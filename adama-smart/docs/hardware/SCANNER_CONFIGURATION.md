# Adama Smart Station — QR Scanner Configuration Guide

## 1. Fixed Network (Ethernet) Gate Scanners
Recommended hardware: Industrial IP65 fixed-mount 2D CMOS QR pedestal scanner with Ethernet TCP/IP support (e.g., Datalogic Matrix / Hikrobot ID2000 / Honeywell HF800).

1. **Network Assignment (Dedicated Gate VLAN)**:
   - Entry Gate A Scanner: `192.168.10.21/24`, TCP Server Mode on port `9001`
   - Exit Gate B Scanner: `192.168.10.22/24`, TCP Server Mode on port `9001`
   - Disable Wi-Fi and unnecessary management ports; allow TCP `9001` ONLY from the lane's Edge Controller IP.
2. **Symbology & Output Format**:
   - Enable **QR Code** only (disable 1D barcodes to eliminate accidental sticker reads).
   - Output suffix: `\r\n` (`CR+LF`).
   - Trigger mode: **Continuous / Motion-Activated Auto-Trigger** with `2000 ms` same-code reread delay.
   - Illumination: Adaptive daylight + IR anti-glare for laminated windshield QR cards.

## 2. Backup Handheld USB Scanners
Recommended hardware: Rugged IP54 corded 2D USB QR scanner at each gate booth.

1. **Recommended Mode — USB Virtual COM (CDC Serial)**:
   - Scan the manufacturer's `USB COM Port Emulation` configuration barcode so Linux maps the device to `/dev/ttyACM0` (persist via udev symlink `/dev/adama-usb-scanner`).
   - Suffix: `\n` (`LF`).
   - `edge_controller/scanners.py` automatically reads `/dev/ttyACM0` at `9600 baud` independently of terminal focus.
2. **Alternative Mode — USB HID Keyboard Wedge (Web Admin Booth)**:
   - If using the browser booth directly, set the handheld to `USB HID Keyboard` with `Enter` suffix and activate **USB HID Auto-Capture** in the `Entry & Exit Gates` tab.

## 3. Device Registration & Credential Binding
1. Open **Control Center → Vehicle Gate Access → Scanners & Edge API**.
2. Register each scanner locked strictly to either **Entry** or **Exit**.
3. Copy the issued `adm_scn_...` API key once and place it in `/opt/adama-gate-controller/.env` as `GATE_DEVICE_API_KEY`.
4. Never share credentials across Entry and Exit gates; cross-direction scan attempts are rejected (`403`) and logged.
