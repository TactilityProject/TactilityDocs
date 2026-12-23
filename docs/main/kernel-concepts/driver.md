# Driver

A driver contains the code for a type of hardware, like an I2C controller or a display panel. Drivers bind to [devices](device.md), and are registered by [modules](module.md).

## Driver definition

Drivers are defined by `struct Driver` in `tactility/driver.h`:

```c
struct Driver {
    const char* name;
    const char** compatible;
    error_t (*start_device)(struct Device* dev);
    error_t (*stop_device)(struct Device* dev);
    error_t (*probe)(struct Device* device);
    const void* api;
    const struct DeviceType* device_type;
    error_t (*watch)(struct Device* device, bool watch);
    struct DriverInternal* internal;
};
```

For example:

```c
Driver esp32_i2c_master_driver = {
    .name = "esp32_i2c_master",
    .compatible = (const char*[]) { "espressif,esp32-i2c-master", nullptr },
    .start_device = start,
    .stop_device = stop,
    .api = &ESP32_I2C_MASTER_API,
    .device_type = &I2C_CONTROLLER_TYPE,
    .internal = nullptr,
};
```

| Field | Purpose |
|---|---|
| `name` | The driver's name, for logging and debugging |
| `compatible` | A `NULL`-terminated list of the `compatible` strings this driver supports (see [Binding to devices](#binding-to-devices)) |
| `start_device` | Starts a device: sets up the hardware and allocates the driver's data for it |
| `stop_device` | Stops a device: releases everything that `start_device` set up |
| `probe` | Optional: reports whether the hardware is present (see [Hotplug](#hotplug)). `NULL` means it's always present |
| `api` | The functions of the driver's device type, e.g. a `DisplayApi` or an `I2cControllerApi` |
| `device_type` | The type of the devices this driver creates (e.g. `&I2C_CONTROLLER_TYPE`), so that they can be found by type |
| `watch` | Optional: reports presence changes itself instead of being polled (see [Reporting presence changes](#reporting-presence-changes)) |
| `internal` | The kernel's internal state. Initialize it to `NULL`, and don't touch it |

Fields that aren't used can be left out of the initializer, so they're `NULL`.

A module becomes the owner of the drivers it registers when it starts. `driver_get_owner()` returns that module, or `NULL` for a driver that wasn't registered by a module.

`driver_is_in_use()` tells if a device is bound to the driver. A device counts from the moment `driver_bind()` starts, so a driver is in use while `start_device` runs. A module with a driver in use can't be stopped: `module_stop()` returns `ERROR_RESOURCE_BUSY`. Unbind the devices first (see [Module](module.md#references)).

## Starting and stopping devices

`start_device` is called when a device that uses this driver is started. It typically:
1. Reads the device's configuration from the devicetree (`device->config`, cast to the driver's config struct).
2. Acquires what the device needs: GPIO pins, a bus, memory, a task.
3. Initializes the hardware.
4. Stores its own state with `device_set_driver_data()`, so the API functions can find it with `device_get_driver_data()`.

When anything fails, it releases what it already acquired, and returns an error. The device then isn't started, and `device_start()` returns that error.

When the device needs another device that hasn't started yet (e.g. a GPIO expander or a bus that comes later in the devicetree), `start_device` returns `ERROR_PROBE_DEFER`. The kernel tries the start again after another device started, in the same poll at boot. Devices that are still waiting at the end of the boot are logged ("is still waiting for another device"), e.g. when the device they need is missing, or when two devices need each other. `device_get_start_error()` returns the result of the last start, so code can tell a device that waits from one that failed. It is `ERROR_NOT_FOUND` when `probe()` last reported that the hardware is absent. The About tab of System Info lists the devices that failed or still wait, under "Failed devices".

`stop_device` undoes all of it, in reverse order. When it returns an error, the device stays started and `device_stop()` returns that error.

`start_device`, `stop_device` and `probe` run on the task that starts or stops the device, which can be the kernel worker (`<tactility/kernel_worker.h>`) or another task with its stack in external RAM. Such a task can't access the internal flash on ESP32: NVS, preferences, and partitions or file systems on it. Run that work with `file_ops_run()` (`<tactility/file_ops.h>`), which runs it on the file operations task and waits for it. SD cards, USB storage and SPI NAND aren't the internal flash.

The kernel calls `stop_device` when no call into the driver is in progress. `device_stop()` refuses new calls and waits up to a second for the running ones. It returns `ERROR_RESOURCE_BUSY` when they take longer, or when a child device that the driver didn't create is still running. References to the device don't block it: they only keep the memory of the device valid.

A driver can create child devices, e.g. a power supply for a battery chip. Create them with `device_create_child()` in `start_device`, and release them with `device_destroy_child()` in `stop_device`. They are made with `device_create()`, so the last reference frees them. When a child can't stop yet, `device_destroy_child()` fails and keeps it: return that error from `stop_device` before you release anything the child needs. The next `device_stop()` continues. See [Device](device.md#devices-that-appear-while-the-system-runs).

## Binding to devices

The `compatible` strings connect drivers to devices: a device in the devicetree names its `compatible` driver, and the driver's YAML binding describes the properties that device can set. When a device is added, the kernel finds the driver with a matching `compatible` string (`driver_find_compatible()`) and binds it. See [Devicetree](devicetree.md).

## Hotplug

Some hardware can be connected and disconnected while the system runs, like a detachable keyboard or an SD card. Its driver implements `probe`, which checks whether the hardware is present (e.g. by reading a register or a "card detect" pin), and returns `ERROR_NONE` when it is.

At boot, the kernel registers every devicetree device with status `"okay"` with `device_hotplug_register()`. It then calls `probe` of those devices regularly, and starts or stops a device when its presence changes (`device_hotplug_poll_once()`). It polls every 100 ms for the first 2 seconds, and every second after that. A change only takes effect when 2 polls in a row agree. Such devices get `DEVICE_FLAG_HOTPLUG`. Devices with status `"disabled"` are never polled.

A device whose driver has no `probe` is always present: the kernel starts it once, or again after a deferred start. When it fails to start, the kernel logs the error and the boot continues without it, so a broken sensor can't stop the system. The device stays not ready, and isn't started again until it is registered again. Code that uses a device checks whether it's usable with `device_is_ready()`, and decides itself what to do without it.

The polls run on the kernel worker task (`tactility/kernel_worker.h`), so `probe`, `start_device` and `stop_device` of these devices run there, not on the timer task. The next poll only starts after the previous one finished. `probe` never runs at the same time as `start_device` or `stop_device` of its device.

`probe` must be quick, as it delays the other work of the kernel worker, and must not add or remove devices.

### Reporting presence changes

A driver that is told when its hardware comes and goes, e.g. by an interrupt, a file system event or a D-Bus signal, implements `watch` and isn't polled. The kernel calls `watch(device, true)` when it registers the device, and `watch(device, false)` when it unregisters it. While a device is watched, the driver calls `device_hotplug_notify(device)` on every change, also while the device is stopped. The kernel then calls `probe` on the kernel worker and starts or stops the device right away, without waiting for a second poll.

- `watch` must not block. Start the code that waits for events (e.g. a task) there, and let it do the slow setup.
- `device_hotplug_notify()` doesn't block, and combines calls that arrive before the probe ran. Call it from a task, not from an interrupt handler.
- When `watch` returns an error, the device is polled.
- `probe` still runs at boot, and when a notification arrived while the device was starting or stopping.

The drivers of the Linux desktop build watch their devices: `linux_gpio` with inotify on the folder of the GPIO chip, `bluez_bluetooth` and `networkmanager_wifi` with the D-Bus signals of BlueZ and NetworkManager.

## Drivers that are added later

`driver_get_add_count()` counts the drivers that were added since boot. A bus that creates devices at runtime, like a USB host, compares it with the value it saw before, so it can bind its devices to drivers that were added later (e.g. by a module from a package).

## SPI and other shared buses

A driver whose device is on a bus that other devices share, such as SPI, must lock the bus around its operations. See [SPI Controller](../driver-development/spi-controller.md).

## Lifecycle

```plantuml
@startuml
[*] --> driver_construct : driver is created (fields initialized)
driver_construct --> driver_add : driver is added and becomes usable/discoverable
driver_add --> driver_remove : driver is removed and stops being usable/discoverable
driver_remove --> driver_destruct : driver memory is cleaned up
driver_destruct --> [*]
skinparam ranksep 25
skinparam padding 2
@enduml
```

Modules usually do this for you: list the drivers in the module's `drivers` array, and `module_start()`/`module_stop()` construct, add, remove and destruct them (see [Module](module.md)).

## Writing drivers

The [Driver Development](../driver-development/display.md) section describes specific types of drivers: [Bluetooth LE Peripherals](../driver-development/bluetooth-peripherals.md), [Display](../driver-development/display.md), [HID](../driver-development/hid.md), [IO Expander](../driver-development/io-expander.md), [Keyboard](../driver-development/keyboard.md), [NFC](../driver-development/nfc.md), [Radio](../driver-development/radio.md), [SPI Controller](../driver-development/spi-controller.md), [Touch](../driver-development/touch.md), [USB Host Devices](../driver-development/usb-host.md) and [Wi-Fi](../driver-development/wifi.md).
