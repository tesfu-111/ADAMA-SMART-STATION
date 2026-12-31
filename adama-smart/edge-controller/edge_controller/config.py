from pydantic_settings import BaseSettings, SettingsConfigDict


class EdgeSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    gate_device_code: str = "SCN-ENTRY-01"
    gate_device_api_key: str = ""
    gate_direction: str = "Entry"
    fastapi_base_url: str = "https://localhost:8000"
    barrier_command_hmac_secret: str = ""
    ethernet_scanner_host: str = "192.168.10.21"
    ethernet_scanner_port: int = 9001
    usb_serial_port: str = "/dev/ttyACM0"
    usb_serial_baud: int = 9600
    relay_modbus_host: str = "192.168.10.45"
    relay_modbus_port: int = 502
    relay_open_coil: int = 0
    relay_pulse_ms: int = 600
    heartbeat_interval_sec: int = 15
    command_cooldown_sec: int = 8
    offline_db_path: str = "./offline_queue.db"


edge_settings = EdgeSettings()
