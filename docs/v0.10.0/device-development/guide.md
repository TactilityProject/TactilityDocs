# Guide

This page explains how to create a new device implementation.

## Device identifier

Your device needs a unique identifier. There are generally 2 kinds: devices from a named manufacturer and devices without a named manufacturer.

The naming convention is as follows:

- With a manufacturer name: `manufacturer-model`
- Without a manufacturer name: `model`

Naming specifications:

- Valid characters are: `0-9`, `-`, `a-z` (lower-case)
- Spaces become `-`
- Invalid characters are removed. For example: `1.3"` becomes `13`

Examples:

- `LilyGO T-Deck Plus` -> `lilygo-tdeck-plus`
- `unPhone` -> `unphone`
- `Elecrow CrowPanel Basic 2.8"` -> `elecrow-crowpanel-basic-28`

## Create project folder

Make an empty new folder in `Devices/` with a name that matches the device identifier exactly (case-sensitive).

## Create device.properties

The `sdkconfig` is generated from `device.properties` file in `Devices/your-device-identifier/`

Run `python device.py your-device-identifier` to generate the `sdkconfig` file for the device. It replaces the `sdkconfig` in the project root, and removes the `build/` folder when the target changes. A part of the identifier is enough when it matches only one device.

`python device.py your-device-identifier --debug` optimizes the firmware for debugging instead of for size, and enables runtime checks: stack protection, heap poisoning and LVGL object asserts. Debug builds are slower. On devices with 4 MB of flash, the firmware stays optimized for size, as it doesn't fit otherwise.

See the [device.properties documentation](device-properties.md) for more info.

## Partition table

`device.py` uses `partitions-<size>mb-<layout>.csv`, from `hardware.flashSize` and `hardware.partitionLayout` in [device.properties](device-properties.md). The layout is `app` by default: app partitions only. Devices that keep their data in internal flash use `storage`, which adds a FAT `data` partition. The device's `.dts` file must have an `espressif,esp32-flash-fatfs` node for every FAT partition of the table, and the build fails when they don't match.

| Table | App partitions | Updates over Wi-Fi |
|---|---|---|
| 4 MB and 8 MB `app` | One `factory` partition | No |
| 8 MB `storage` | One `factory` partition of 6 MB, and a `data` partition | No |
| 16 MB `app` | Two OTA partitions of 7.75 MB | Yes |
| 16 MB `storage` | One `factory` partition of 7.75 MB, and a `data` partition | No |
| 32 MB `app` and `storage` | Two OTA partitions of 7.75 MB (and a `data` partition for `storage`) | Yes |

Updates over Wi-Fi follow from the table: they are available when it has OTA partitions. A device-specific layout is a new CSV file with its own layout name.

Tables with OTA partitions also turn on app rollback in the bootloader (see [Firmware](../kernel-concepts/firmware.md)). The partition table isn't part of an update over Wi-Fi: devices only get a changed table with the [Web Installer](../user-guide/installing-firmware.md).

## Implementation

Use `Devices/lilygo-tdeck/` as a reference.

You'll also need a `module.yaml` file and a `.dts` file (see [Devicetree](../kernel-concepts/devicetree.md)).

`module.yaml` lists the modules whose bindings the `.dts` file uses, and names the `.dts` file:

```yaml
dependencies:
  - Platforms/platform-esp32
  - Drivers/st7789-module
  - Drivers/gt911-module
dts: lilygo,tdeck.dts
```

A device with drivers of its own adds `bindings: bindings`, the folder with their YAML bindings.

Create a `source/module.cpp` or an equivalent `.c` file.
This file must contain a `struct Module your_device_identifier_module = { ... }` (see [Module](../kernel-concepts/module.md))

If your device doesn't need any module start/stop logic (an "empty" module, with `.start`/`.stop`
set to `nullptr`), you can skip the `source/` folder and `CMakeLists.txt` entirely and set
`dts-only: true` in `module.yaml` instead. This tells the devicetree compiler not to look for a
module symbol for this device, and keeps it out of the CMake component tree.

Drivers are built on the `TactilityKernel` subproject. They are found in `Platforms/` and `Drivers/`.

Explore the [Kernel Concepts](../kernel-concepts/driver.md) for how [drivers](../kernel-concepts/driver.md), [devices](../kernel-concepts/device.md) and [modules](../kernel-concepts/module.md) work.


## Devicetree

The `.dts` file of an ESP32 device includes the `.dtsi` file of its MCU from `Platforms/platform-esp32/dts/`: `esp32.dtsi`, `esp32s3.dtsi`, `esp32s31.dtsi` or `esp32p4.dtsi`. It has the nodes that the chip has: `gpio0` with its GPIO count, `sleep0`, and `wifi0` and `ble0` on chips with a radio. ESP32-P4 boards define `wifi0` themselves, as their radio is a companion chip.

A board changes an included node with `&<label> { ... };`. The properties replace those of the included node, and child nodes are merged:

```dts
/include/ "dts/esp32s3.dtsi"

// A board without Bluetooth
&ble0 {
	status = "disabled";
};

// Wake up from sleep with a button
&sleep0 {
	wakeup-gpios = <&gpio0 6 GPIO_FLAG_ACTIVE_LOW>;
};
```

Nodes that depend on how a board is wired don't belong in the `.dtsi` file of an MCU. They get a `.dtsi` file of their own, such as `dts/esp32-usbdevice.dtsi` for boards whose USB port is wired to the USB pins of the MCU (see [USB device](device-properties.md#usb-device)).

## Overriding system assets

The files in `Data/system/` are embedded in the firmware.
A device can replace any of them by placing a file at the same relative path in `Devices/your-device-identifier/system/`.

For example, to use a custom boot logo:

```
Devices/your-device-identifier/system/boot.png
```

The PNG image is shown at its own size, so pick one that fits the display. Without it, the boot screen shows the Tactility logo from `boot.svg`, scaled to the display. The logo of the USB mass storage mode (`boot_usb.svg`) can be replaced with an SVG image at the same path.
