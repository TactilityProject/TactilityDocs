# Device

A device generally relates to a specific piece of hardware. A [driver](driver.md) is bound to it to make it usable.
There can also more abstract instances of devices that help facilitate other devices.

```c
/** Represents a piece of hardware */
struct Device {
    int32_t address;
    const char* name;
    const void* config;
    struct Device* parent;
    device_flags_t flags;
    struct DeviceInternal* internal;
}
```

A device has a name for debugging/logging purposes.
It has an optional `config`, and an `address` that can represent an index, a memory address, or some other kind of offset.

`flags` is a bitmask of `DEVICE_FLAG_*` (`tactility/device.h`): `DEVICE_FLAG_DTS` (instantiated from a `.dts` file), `DEVICE_FLAG_DYNAMIC` (dynamically allocated), `DEVICE_FLAG_VIRTUAL` (no physical hardware), `DEVICE_FLAG_REMOVABLE` (may disappear, e.g. USB/SDIO), `DEVICE_FLAG_HOTPLUG` (set by `device_hotplug_register()` when the driver has a `probe`).

For example:

```c
static struct Device i2c_internal = {
	.name = "i2c_internal",
	.config = &i2c_internal_config,
	.parent = &root,
	.internal = NULL
};
```

Devices are part of a devicetree. This tree starts with a root node and all devices are attached to it.
This means that all devices have a parent, except for the root node itself. More on that in [Devicetree](devicetree.md).

So its lifecycle is as follows:

```plantuml
@startuml
[*] --> device_construct : device is created (fields initialized)
device_construct --> device_add : device is added and becomes discoverable
device_add --> device_start : device is started and starts being usable
device_start --> device_stop : device is stopped and stops being usable
device_stop --> device_remove : device is removed and stops being discoverable
device_remove --> device_destruct : device memory is cleaned up
device_destruct --> [*]
skinparam ranksep 25
skinparam padding 2
@enduml
```

While a device moves between these steps, it is in one of these states: Constructed, Added, Starting, Started, Stopping and Removing. Starting, Stopping and Removing only last while `device_start()`, `device_stop()` or `device_remove()` runs. When one of them fails, the device goes back to the state before it. `device_is_added()` is true from Added to Stopping, and `device_is_ready()` in Started and Stopping.

A call in the wrong state returns an error and changes nothing:

| State | `device_add()` | `device_start()` | `device_stop()` | `device_remove()` | `device_destruct()` |
|---|---|---|---|---|---|
| Constructed | `ERROR_NONE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` | `ERROR_NONE` |
| Added | `ERROR_INVALID_STATE` | `ERROR_NONE` | `ERROR_NONE` | `ERROR_NONE` | `ERROR_INVALID_STATE` |
| Starting | `ERROR_INVALID_STATE` | `ERROR_RESOURCE_BUSY` | `ERROR_NONE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` |
| Started | `ERROR_INVALID_STATE` | `ERROR_NONE` | `ERROR_NONE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` |
| Stopping | `ERROR_INVALID_STATE` | `ERROR_NONE` | `ERROR_RESOURCE_BUSY` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` |
| Removing | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` | `ERROR_INVALID_STATE` |

The errors that the steps themselves return, such as a driver that fails to start, are described in `tactility/device.h`.

The code could look like this:

```c
// Find the driver
struct Driver* driver = driver_find_compatible("espressif,esp32-i2c");

check(device_construct(&i2c_internal) == ERROR_NONE);
device_set_driver(&i2c_internal, driver);
check(device_add(&i2c_internal) == ERROR_NONE);
check(device_start(&i2c_internal) == ERROR_NONE);

// The device is now usable

check(device_stop(&i2c_internal) == ERROR_NONE);
check(device_remove(&i2c_internal) == ERROR_NONE);
check(device_destruct(&i2c_internal) == ERROR_NONE);
```

`device_construct_add_start(device, compatible)` does the first steps in one call: it constructs the device, finds the driver with that `compatible` string, adds the device and starts it. `device_construct_add()` does the same without starting it.

Drivers that create devices themselves use one of these functions, which take the parent and the driver:

- `device_construct_add_start_child()` does the same steps for a `Device` that the caller owns, and sets the driver data before the device starts.
- `device_create_child()` also allocates the `Device`, with `device_create()`. Release it with `device_destroy_child()`. See [Devices that appear while the system runs](#devices-that-appear-while-the-system-runs).

## Finding devices by type

A driver sets a `device_type` (e.g. `&DISPLAY_TYPE`), so the devices it creates can be found by their type. A `struct DeviceType` only has a name: code compares the pointer.

- `device_get_first_by_type()` references the first device of a type, started or not.
- `device_get_first_active_by_type()` references the first started device of a type.
- `device_for_each_of_type()` visits all devices of a type. Return `false` from the callback to stop.
- `device_exists_of_type()` and `device_has_active_by_type()` check whether there is a device, or a started device, of a type.
- `device_get_type()` returns the type of a device.

`device_for_each()` and `device_for_each_child()` visit all devices, or the children of one device.

These functions visit a snapshot that holds a reference to each device, and call the callback without holding a lock. The callback can add, remove, look up, start and stop devices. A device that was removed after the snapshot was taken is skipped.

## Listening to devices

`device_event_channel()` (`tactility/device_event.h`) is an [event channel](events.md#event-channels) with `DEVICE_EVENT_STARTED`, `DEVICE_EVENT_STOPPING`, `DEVICE_EVENT_STOPPED` and `DEVICE_EVENT_REMOVED` of every device. The data is a `struct DeviceEventInfo`. The source is the device, so you can subscribe to the events of one device.

```c
static void on_device_event(const void* source, const void* data, size_t size, void* context) {
    const struct DeviceEventInfo* info = data;
    if (info->event == DEVICE_EVENT_STARTED && device_get_type(info->device) == &KEYBOARD_TYPE) {
        // A keyboard started
    }
}

struct EventSubscription* subscription = NULL;
error_t error = event_subscribe_callback(device_event_channel(), NULL, on_device_event, NULL, &subscription);

// When you're done
event_unsubscribe(subscription);
```

Use a callback, not a queue: the event holds no reference to the device, so the device can be gone when you read the event from a queue. The callback runs on the task that starts, stops or removes the device, which waits for it.

`event_unsubscribe()` waits for a callback that is running. Don't call it while you hold a lock that the callback takes, such as the LVGL lock.

`device_listener_add()` and `device_listener_remove()` are deprecated. They still work, on the same channel, until they are removed.

When a device fails to stop after `DEVICE_EVENT_STOPPING`, subscribers get `DEVICE_EVENT_STOP_FAILED`. The device still runs then, so a subscriber that let go of it can use it again.

## Locking

`device_lock()`, `device_try_lock()` and `device_unlock()` give exclusive access to a device. The lock isn't recursive, and the kernel takes it too: while you hold it, don't call device functions on the same device (such as `device_get()`, `device_put()`, `device_start()` or `device_stop()`), and don't add or remove its children. Keep it to the driver's own work, e.g. a sequence of bus transfers that must not interleave.

The kernel never holds the lock while driver code or event callbacks run. `device_start()` and `device_stop()` run `start_device` and `stop_device` without it, so these can add, start, stop and remove child devices. Starting or stopping their own device from there fails with `ERROR_RESOURCE_BUSY`. `probe` never runs at the same time as `start_device` or `stop_device`: a start or stop waits for a probe that is in progress.

## Referencing a device safely

A device can disappear while you use it, e.g. when a USB keyboard is unplugged. A reference keeps the device's memory valid: `device_destruct()` fails with `ERROR_RESOURCE_BUSY` until every reference is released, and a device from `device_create()` is only freed by the last `device_put()`. Hold one for as long as you use a device or keep a pointer to it.

The lookup functions return a device with a reference:

```c
struct Device* device;
if (device_get_by_name("i2c_internal", &device) == ERROR_NONE) {
    some_api_call(device);
    device_put(device);
}
```

The pointers that `device_for_each()`, `device_for_each_of_type()` and `device_for_each_child()` pass are only valid during the callback. Call `device_get()` in the callback to use a device afterwards, and `device_put()` when you're done.

In C++, `tt::DeviceRef` (`tactility/DeviceRef.hpp`) does this for you. It takes a reference when you assign a device to it, and releases it when it's destroyed or gets another device:

```cpp
tt::DeviceRef uart;
device_for_each_of_type(&UART_CONTROLLER_TYPE, &uart, [](Device* device, void* context) {
    *static_cast<tt::DeviceRef*>(context) = device;
    return false;
});
```

A `DeviceRef` takes a reference of its own, so still call `device_put()` on a device from a lookup function. ESP32 apps can't have static objects with a destructor: keep a `DeviceRef` in a function or in an object that you allocate.

A reference doesn't keep the device running. `device_stop()` waits up to a second for calls into the driver that are in progress, and calls after that fail with `ERROR_INVALID_STATE`. Check the result of the functions that you call.

Release a reference that you keep when the device stops, e.g. in a [device event callback](#listening-to-devices). The memory of the device can't be freed before that. When you only need to find the device again later, keep its name instead.

## Devices that appear while the system runs

Devices of USB, Bluetooth and other buses come and go while the system runs. `device_create()` allocates such a device, with a copy of its name and configuration, so the caller can free its own buffers. The device holds a reference to its parent until it's freed.

```c
struct Device* device;
if (device_create(parent, "usb_keyboard0", &config, sizeof(config), &device) == ERROR_NONE) {
    device_set_driver(device, driver);
    if (device_add(device) != ERROR_NONE || device_start(device) != ERROR_NONE) {
        device_destroy(device);
    }
}

// When the hardware disappears
device_destroy(device);
```

`device_create()` returns the first reference to the device. `device_destroy()` stops and removes the device and releases that reference. The device is freed by the last `device_put()`, so code that still holds a reference can finish safely: the device is removed, and calls into it fail with `ERROR_INVALID_STATE`. When `device_destroy()` fails, e.g. because the driver can't stop yet, call it again later: it continues with the steps that are left. Release the reference only with `device_destroy()`, or the device is never freed.

The configuration of a device can point to memory of the code that created it, such as the transport of a bus. That memory must stay valid until the device is freed, also when the transport is done with the hardware. Free it in a release function, which the last `device_put()` calls:

```c
static void release_peer(void* context) {
    free(context);
}

device_set_release(device, release_peer, peer);
```

The release function runs on the task of the last `device_put()`, so it must not block or do file operations. A transport that still needs its memory after the removal uses `device_stop_remove()`, which stops and removes the device but keeps the reference, and releases that reference with `device_put()` when it's done. Its functions check that the hardware is still connected, because code that holds a reference can call them after the removal.

## Removing a device

Code that owns the memory of a device removes it with `device_stop_remove_destruct()`. It fails with `ERROR_RESOURCE_BUSY` while the device is in use. Keep the memory of the device then, and call the function again later: it continues with the steps that are left. Devices from `device_create()` use `device_destroy()` instead: `device_destruct()` refuses them.

## Devicetree

Devices are usually defined in a device's `.dts` file, which the build turns into `struct Device` instances. See [Devicetree](devicetree.md).
