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

Run `python device.py your-device-identifier` to generate the `sdkconfig` file for the device.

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

Create a `source/module.cpp` or an equivalent `.c` file.
This file must contain a `struct Module your_device_identifier_module = { ... }` (see [Module](../kernel-concepts/module.md))

If your device doesn't need any module start/stop logic (an "empty" module, with `.start`/`.stop`
set to `nullptr`), you can skip the `source/` folder and `CMakeLists.txt` entirely and set
`dts-only: true` in `module.yaml` instead. This tells the devicetree compiler not to look for a
module symbol for this device, and keeps it out of the CMake component tree.

Drivers based on the `TactilityKernel` subproject. The drivers are found in `Platforms/` and `Drivers/`.

Explore the [Kernel Concepts](../kernel-concepts/driver.md) for how [drivers](../kernel-concepts/driver.md), [devices](../kernel-concepts/device.md) and [modules](../kernel-concepts/module.md) work.


## Overriding system assets

The files in `Data/system/` are embedded in the firmware.
A device can replace any of them by placing a file at the same relative path in `Devices/your-device-identifier/system/`.

For example, to use a custom boot logo:

```
Devices/your-device-identifier/system/boot.png
```

The PNG image is shown at its own size, so pick one that fits the display. Without it, the boot screen shows the Tactility logo from `boot.svg`, scaled to the display. The logo of the USB mass storage mode (`boot_usb.svg`) can be replaced with an SVG image at the same path.
