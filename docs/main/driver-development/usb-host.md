# USB Host Devices

When a USB device is connected to a USB host port, the USB host driver adds a `USB_HOST_DEVICE_TYPE` device for it, and the kernel binds a driver to the device or to its functions. A module can add such a driver, e.g. for a serial adapter or a gamepad with its own protocol. This works on ESP32 targets with a USB host.

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how drivers, devices and modules work in general. The [user guide](../user-guide/usb-devices.md) tells how to turn the USB host on, and what works behind a hub.

## Binding

Drivers match by compatible string (`tactility/drivers/usb_host_device.h`), with the numbers in lower case hex:

| Compatible | Matches | Device type |
|---|---|---|
| `usb,vvvv:pppp` | One product: vendor and product id (`usb,1a86:7523`). The driver owns every interface | `USB_HOST_DEVICE_TYPE` |
| `usb,class:cc.ss.pp` | A function with this class, subclass and protocol (`usb,class:03.01.01`, a boot keyboard) | `USB_HOST_INTERFACE_TYPE` |
| `usb,class:cc.ss` | A function with this class and subclass | `USB_HOST_INTERFACE_TYPE` |
| `usb,class:cc` | A function with this class (`usb,class:02`, CDC) | `USB_HOST_INTERFACE_TYPE` |

A driver for the product gets the whole device, named `usb<address>` (e.g. `usb1`). Without one, every function of the device gets a `USB_HOST_INTERFACE_TYPE` child device, named after its first interface (e.g. `usb1.0`), which is bound to the most specific driver for its class. A function without a driver gets no device.

A function is one interface, or the interfaces of an interface association (e.g. the two interfaces of a CDC serial port). The class, subclass and protocol of an association come from its association descriptor. When no driver supports an association, each of its interfaces is a function of its own.

A driver only binds to devices of its `device_type`: a driver for `USB_HOST_DEVICE_TYPE` never gets a function, also not with a `usb,class:` string.

### What the system handles

| Devices | Handled by | To support one kind of device |
|---|---|---|
| HID: keyboards, mice, gamepads | The kernel's `usb_host_hid` driver (`usb,class:03`), which puts each HID interface on the [HID](hid.md) bus | Write a HID driver (`hid,vvvv:pppp`). It also works over Bluetooth |
| MIDI | The kernel's `usb_host_midi` driver (`usb,class:01.03`), which adds a `MIDI_TYPE` device per MIDI Streaming interface (`tactility/drivers/midi.h`) | |
| Mass storage and audio | The USB host driver of ESP32 itself | |

A driver on the bus that is more specific wins: a driver for the product takes a device before any of these do, and so does a driver with a longer class string such as `usb,class:03.01.01`. Two drivers with the same compatible string can't be told apart, so don't reuse the strings of the kernel's drivers.

### Drivers that are added later

A driver that is added while its device is connected, such as the driver of a module that is loaded later, is bound to the device shortly after. The module doesn't have to do anything for that. A driver for a product then takes the device from the drivers of its functions. A driver for a class only gets the functions that have no driver: a function that has a driver keeps it, also when the new driver is more specific, and so does a function that mass storage or audio uses. They change driver when the device is connected again.

A module can't be unloaded while one of its drivers is bound to a connected device: unplug the device first.

## The driver

A USB driver is a `Driver` with `device_type` set to `&USB_HOST_DEVICE_TYPE` or `&USB_HOST_INTERFACE_TYPE`, and an `api` that points to a `UsbHostDriverApi`:

| Function | Purpose |
|---|---|
| `on_data(device, endpoint_address, data, length)` | Data from an IN endpoint that the driver listens to. Runs on the task of the transport: copy the data, don't block and don't do file operations |
| `on_data_lost(device, endpoint_address)` | Optional. Receiving failed, so data can be missing before the next `on_data()`. Drivers that combine packets drop an incomplete message here |

In `start_device`, the driver finds its interface and endpoints, claims the interface and sets up the device. It releases the interface in `stop_device`. The functions below work on a USB device and on an interface device:

| Function | Purpose |
|---|---|
| `usb_host_get_info()` | The vendor and product id, version, class, speed and address of the device |
| `usb_host_get_interface()` | The first interface, the number of interfaces and the class of the function. Only for an interface device |
| `usb_host_get_configuration_descriptor()`, `usb_descriptor_next()` | The configuration descriptor, to read class specific descriptors |
| `usb_host_find_interface()`, `usb_host_find_endpoint()` | Find an alternate setting of an interface, and its endpoints by type and direction |
| `usb_host_claim_interface()`, `usb_host_release_interface()` | Claim an interface with an alternate setting, which opens its endpoints |
| `usb_host_control_transfer()`, `usb_host_get_string()` | A control transfer on the default endpoint, and reading a string descriptor as UTF-8 |
| `usb_host_transfer()` | Send to or receive from a bulk or interrupt endpoint |
| `usb_host_endpoint_listen()` | Receive continuously from an IN endpoint, into `on_data()` |
| `usb_host_clear_halt()` | Clear a stalled endpoint |

### Interfaces and endpoints

A driver for a function gets its interfaces from `usb_host_get_interface()`. A driver for a product knows the interface numbers of its device. `usb_host_find_interface()` gives one alternate setting of an interface, and `usb_host_find_endpoint()` its first endpoint of a transfer type and direction. For anything else, such as class specific descriptors, walk the descriptors that follow `UsbInterfaceInfo::descriptor` with `usb_descriptor_next()`, up to the next interface descriptor.

Claim an interface before using its endpoints. To change the alternate setting, release the interface and claim it again with the other setting.

### Transfers

The transfer functions block until the transfer is done or the timeout passed. The timeout is in ticks: use `millis_to_ticks()` (`tactility/time.h`). Call them from `start_device` and `stop_device`, or from a task that the driver starts and stops there.

Never call them from `on_data()`, with one exception: a transfer that only sends (to an OUT endpoint, or a control transfer without data from the device) with a timeout of 0 is copied, queued and returns right away. Nothing tells the driver whether it arrived.

A transfer that times out is cancelled together with the other transfers of its endpoint, so use an endpoint from one task at a time.

A control transfer takes a `UsbSetupPacket` with the fields of the setup stage in the byte order of the CPU:

```c
// A vendor request that reads 2 bytes from the device
uint8_t status[2];
size_t received = 0;
const struct UsbSetupPacket setup = {
    .request_type = USB_DIRECTION_IN | 0x40,
    .request = 0x05,
    .value = 0,
    .index = 0,
    .length = sizeof(status),
};
error_t error = usb_host_control_transfer(device, &setup, status, &received, millis_to_ticks(1000));
```

| Result | Meaning |
|---|---|
| `ERROR_TIMEOUT` | The device didn't answer in time. A bulk or interrupt transfer was cancelled |
| `ERROR_INVALID_STATE` | The device was unplugged, or a blocking function was called from `on_data()` |
| `ERROR_RESOURCE` | The transfer failed, e.g. the endpoint stalled: see `usb_host_clear_halt()` |
| `ERROR_RESOURCE_BUSY` | `usb_host_claim_interface()`: the interface is claimed already |
| `ERROR_NOT_SUPPORTED` | `usb_host_claim_interface()`: the class of the interface is turned off (see [Classes](#classes)) |
| `ERROR_NOT_FOUND` | The device has no such interface or endpoint |

### Receiving

For data that arrives at any time, such as the reports of a keyboard or the bytes of a serial port, listen to the IN endpoint with `usb_host_endpoint_listen()`. Every packet that arrives is passed to `on_data()`, at most one packet of the endpoint's maximum size per call. Don't use `usb_host_transfer()` on an endpoint that is listened to.

`on_data()` only runs while the device is started, so data that arrives before `start_device` returned is dropped. Use `usb_host_transfer()` for an answer that the driver needs while it starts.

When receiving fails, e.g. because the endpoint stalled, the transport calls `on_data_lost()`, clears the halt and receives again. An endpoint that doesn't recover makes the ESP32 USB host restart the drivers of the device, with `stop_device` and `start_device`. When it fails again within a minute, it stays silent until the device is connected again.

### Starting and stopping

`start_device` runs on a worker task of the USB host with a small stack (4 KB on ESP32). Keep it short, as other USB devices wait for it, and do larger work on a task of the driver.

A driver usually adds a device of its own in `start_device`, of the type that the rest of the system uses (as `usb_host_hid` adds a `HID_DEVICE_TYPE` device), with the USB device as its parent. In `stop_device` it stops listening first, then removes that device, and releases the interface last. When the device of the driver can't be removed yet, because another task holds a reference to it, return that error: `stop_device` is called again until it succeeds.

When the USB device is unplugged, pending transfers fail and `stop_device` is called.

## Example

A driver for a vendor specific function with a bulk IN and a bulk OUT endpoint:

```c
#include <stdlib.h>

#include <tactility/device.h>
#include <tactility/driver.h>
#include <tactility/drivers/usb_host_device.h>

struct MyDevice {
    uint8_t interface_number;
    uint8_t endpoint_in;
    uint8_t endpoint_out;
};

static void on_data(struct Device* device, uint8_t endpoint_address, const uint8_t* data, size_t length) {
    struct MyDevice* my_device = device_get_driver_data(device);
    // Copy the data to a queue of the driver. To answer right away:
    const uint8_t acknowledge[] = { 0x06 };
    usb_host_transfer(device, my_device->endpoint_out, (uint8_t*)acknowledge, sizeof(acknowledge), NULL, 0);
}

static error_t start_device(struct Device* device) {
    struct UsbHostInterface function;
    struct UsbInterfaceInfo interface;
    struct UsbEndpointInfo in, out;
    if (usb_host_get_interface(device, &function) != ERROR_NONE ||
        usb_host_find_interface(device, function.interface_number, 0, &interface) != ERROR_NONE ||
        usb_host_find_endpoint(device, &interface, USB_TRANSFER_BULK, true, &in) != ERROR_NONE ||
        usb_host_find_endpoint(device, &interface, USB_TRANSFER_BULK, false, &out) != ERROR_NONE) {
        return ERROR_NOT_SUPPORTED;
    }

    struct MyDevice* my_device = calloc(1, sizeof(struct MyDevice));
    if (my_device == NULL) {
        return ERROR_OUT_OF_MEMORY;
    }
    my_device->interface_number = function.interface_number;
    my_device->endpoint_in = in.address;
    my_device->endpoint_out = out.address;

    error_t error = usb_host_claim_interface(device, function.interface_number, 0);
    if (error != ERROR_NONE) {
        free(my_device);
        return error;
    }
    device_set_driver_data(device, my_device);
    error = usb_host_endpoint_listen(device, in.address, true);
    if (error != ERROR_NONE) {
        device_set_driver_data(device, NULL);
        usb_host_release_interface(device, function.interface_number);
        free(my_device);
    }
    return error;
}

static error_t stop_device(struct Device* device) {
    struct MyDevice* my_device = device_get_driver_data(device);
    // on_data() isn't called anymore once this returned
    usb_host_endpoint_listen(device, my_device->endpoint_in, false);
    usb_host_release_interface(device, my_device->interface_number);
    device_set_driver_data(device, NULL);
    free(my_device);
    return ERROR_NONE;
}

static const struct UsbHostDriverApi api = {
    .on_data = on_data,
};

struct Driver my_usb_driver = {
    .name = "my_usb_driver",
    .compatible = (const char*[]) { "usb,class:ff.42", NULL },
    .start_device = start_device,
    .stop_device = stop_device,
    .api = &api,
    .device_type = &USB_HOST_INTERFACE_TYPE,
};
```

A driver for a product looks the same, with `"usb,1a86:7523"` as its compatible string and `&USB_HOST_DEVICE_TYPE` as its type. It can't call `usb_host_get_interface()`: it passes the interface numbers of its device to `usb_host_find_interface()`.

The module lists the driver in its `drivers` (see [Module](../kernel-concepts/module.md) and [Modules in a Package](../app-development/modules.md)):

```c
static struct Driver* const drivers[] = { &my_usb_driver, NULL };

static struct Module module = {
    .name = "my-usb-module",
    .drivers = drivers,
};
```

## Classes

The devicetree node of the USB host (`espressif,esp32-usbhost`) has a boolean property per class that the system handles: `hid`, `midi`, `msc` and `audio`. They are `true` by default. `usb_host_set_class_enabled()` (`tactility/drivers/usb_host.h`) turns a class on or off while the host runs, and returns when the drivers were stopped or bound. `usb_host_is_class_supported()` tells whether the host can handle a class at all, and `usb_host_is_class_enabled()` whether it is on.

While HID or MIDI is off, no driver can claim an interface of that class, also not the driver of a module.

## Limits

On ESP32:

- No isochronous transfers, so no audio or video drivers on the bus.
- Interfaces with a number above 31 can't be claimed.
- A control transfer that timed out can't be cancelled. The device stays open until the transfer ended.
- Low speed and full speed devices don't work behind a high speed hub (see the [user guide](../user-guide/usb-devices.md#usb-hubs)).

## Transports

A transport is the driver of a USB host. It creates a device with `device_create()`, with a `UsbHostDeviceConfig` as configuration (the info, the configuration descriptor and a `UsbHostTransportApi`), and calls `usb_host_device_add_start()` from a task that may start drivers, not from the task that handles the events of the USB stack. It passes the data of the endpoints that drivers listen to with `usb_host_device_receive()`, reports failed transfers with `usb_host_device_data_lost()` and receives again, and removes the device with `device_destroy()` or `device_stop_remove()` after it stopped passing data, also when `usb_host_device_add_start()` failed. The removal only fails when a driver can't stop yet: call it again later. The memory that the configuration points to is freed in the release function of the device (see [Device](../kernel-concepts/device.md#devices-that-appear-while-the-system-runs)), and the transport functions fail once the USB device is closed.

`usb_host_device_is_interface_bound()` tells whether a driver uses an interface: the driver of the device, or the driver of the function with that interface. The ESP32 USB host uses it, so its own mass storage and audio handling skips the interfaces that a driver uses.

To bind drivers that are added later, a transport calls `usb_host_device_rescan()` for its devices when `driver_get_add_count()` (`tactility/driver.h`) changed. When that returns `true`, a driver for the product was added: the transport removes the device and adds it again.

## Testing

Drivers can be tested on the simulator with a transport that the test provides: see `usb_host_hid_test.cpp` and `usb_host_midi_test.cpp` in the tests of TactilityKernel.
