# HID

HID devices, such as keyboards, mice and gamepads, are on a bus of their own, independent of how they're connected. USB and Bluetooth LE are transports: each one adds a `HID_DEVICE_TYPE` device per HID interface or peer, and the kernel binds a driver to it.

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how drivers, devices and modules work in general.

## Binding

The device is bound to the most specific driver whose compatible string matches (`tactility/drivers/hid.h`):

| Compatible | Matches |
|---|---|
| `hid,vvvv:pppp` | One product: vendor and product id, lower case hex (`hid,054c:0ce6`) |
| `hid,vvvv` | Every product of a vendor |
| `hid,generic` | Every HID device: the kernel's generic driver for keyboards, mice and media keys |

A module adds support for a device by adding a driver with one of the first two compatible strings. The same driver works over USB and Bluetooth. These only match when the transport knows the vendor id: a Bluetooth peripheral needs the PnP ID characteristic of its Device Information service, otherwise the generic driver binds. When a module with a driver is loaded, devices on the generic driver that match it are bound to it.

## The driver

A HID driver is a `Driver` with `device_type = &HID_DEVICE_TYPE` and an `api` that points to a `HidDriverApi`:

| Function | Purpose |
|---|---|
| `on_input_report(device, report_id, data, length)` | An input report arrived. Runs on the task of the transport: copy the data and don't block |

In `start_device`, the driver reads the report descriptor and creates its own child devices, such as a keyboard or a mouse. It removes them again in `stop_device`.

| Function | Purpose |
|---|---|
| `hid_get_info(device, info)` | The bus (USB or Bluetooth), vendor and product id |
| `hid_get_report_descriptor(device, descriptor, length)` | The report descriptor |
| `hid_send_report(device, type, report_id, data, length)` | Sends an output or feature report, e.g. keyboard LEDs or rumble |
| `hid_descriptor_parse()`, `hid_field_get_value()` | Helpers to find the fields of a report and read their values |
| `hid_field_get_usage()` | The usage of a value, e.g. which key an array field reports |

Keep the report descriptor as long as the parsed fields are used: `hid_field_get_usage()` reads the usage list of an array field from it. The descriptor of `hid_get_report_descriptor()` stays valid while the driver is started.

Media keys (the Consumer page) go to every callback that was added with `hid_consumer_key_callback_add()`. A driver passes them on with `hid_emit_consumer_key()`.

## Transports

A transport creates the device with `device_create()`, with a `HidDeviceConfig` as configuration (the info, the report descriptor and a `HidTransportApi`), and calls `hid_device_add_start()` from a task that may start drivers, not from an event callback of the radio or USB stack. It passes input reports with `hid_report_input()` and removes the device with `device_destroy()`, also when `hid_device_add_start()` failed. The memory that the configuration points to is freed in the release function of the device (see [Device](../kernel-concepts/device.md#devices-that-appear-while-the-system-runs)). Tactility has transports for HID interfaces of USB devices (see [USB Host Devices](usb-host.md)) and for Bluetooth LE peripherals with the HID service (see [Bluetooth LE Peripherals](bluetooth-peripherals.md)).
