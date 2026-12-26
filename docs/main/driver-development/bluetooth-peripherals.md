# Bluetooth LE Peripherals

When Tactility connects to a Bluetooth LE peripheral as central, the Bluetooth driver discovers its GATT services and adds a `BLE_PEER_TYPE` device for it. A driver for one of its services then binds to that device. This works on ESP32 (NimBLE) and on Linux (BlueZ).

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how drivers, devices and modules work in general.

## Binding

Drivers match a primary service with the compatible string `ble,svc:<uuid>` (`tactility/drivers/ble_peer.h`), with the UUID in lower case:

- 16-bit services: `ble,svc:180d` (Heart Rate)
- 128-bit services: `ble,svc:6e400001-b5a3-f393-e0a9-e50e24dcca9e`

A peer gets one driver: the one of its first service that has a driver, with the 128-bit (vendor) services before the 16-bit ones, and the Battery service last. The kernel's `hid_over_gatt` driver (`ble,svc:1812`) puts peripherals with the HID service on the [HID](hid.md) bus. On Linux, BlueZ handles HID peripherals itself instead. The kernel's `ble_battery` driver (`ble,svc:180f`) adds a power supply with the battery level of the peripheral, and `hid_over_gatt` adds one too when the peripheral has a battery.

On ESP32, a peer that has no driver stays connected for 30 seconds. BlueZ keeps the connection. A driver that is loaded in that time binds to the peer right away.

## The driver

A peer driver is a `Driver` with `device_type = &BLE_PEER_TYPE` and an `api` that points to a `BlePeerDriverApi`:

| Function | Purpose |
|---|---|
| `on_notify(device, handle, data, length)` | A notification or indication of a characteristic that the driver subscribed to. Runs on the task of the transport: don't block |

In `start_device`, the driver finds its characteristics and subscribes to them. The GATT functions block. Call them from `start_device`, which runs on the transport's worker when the peer connects, or from a task that the driver starts there and stops in `stop_device`. Never call them from `on_notify()`. Keep `start_device` short, as other peers wait for the worker. The worker's stack can be in external RAM, so don't access files or NVS in `start_device` or `stop_device` directly: queue that work with `file_ops_queue()` (`<tactility/file_ops.h>`). Only wait for it when the driver needs the result to start, such as a setting it reads: `file_ops_run()` runs the work and waits for it. Writes run in the background. Notifications only arrive after `start_device` returned:

| Function | Purpose |
|---|---|
| `ble_peer_find_service()`, `ble_gatt_service_find_characteristic()` | Find a service and its characteristics. Use the `handle` of a characteristic for the calls below |
| `ble_peer_read()`, `ble_peer_write()` | Read or write a value. A write with a timeout of 0 doesn't wait, so `on_notify()` may use it |
| `ble_peer_set_notify()` | Turn notifications or indications on or off |
| `ble_peer_get_address()`, `ble_peer_get_name()`, `ble_peer_is_connected()` | About the peer |

On devices, the transport encrypts the link before it uses a bonded peripheral, and disconnects when that fails. It also only binds a peripheral with the HID service when the link is encrypted. A peripheral that lost its keys is unpaired, and only pairs again after the user connects to it.

For other peripherals, the transport pairs or encrypts the link when the peripheral requires it, and repeats the request. Writes that don't wait (a timeout of 0, or without response) are sent once, without this retry.

Optional link functions return `ERROR_NOT_SUPPORTED` when the transport can't do them (BlueZ): `ble_peer_get_rssi()`, `ble_peer_set_connection_params()`, `ble_peer_set_phy()` and `ble_peer_set_data_length()`.

## Testing

In the simulator, the mock Bluetooth driver has fake peripherals with GATT databases, so binding, discovery and reads can be tested without a radio. Its writes and subscriptions do nothing, and it sends no notifications.
