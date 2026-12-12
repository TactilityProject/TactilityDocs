# Architecture

## Layer Stack

- **Tactility**: The main project which is used to build the firmware and simulator builds. It ties everything together with wrappers and some basic applications.
- **TactilityKernel**: The kernel with C API: device/driver/module lifecycle, concurrency primitives (thread, mutex, timer, dispatcher), filesystem, logging. Header convention: `<tactility/*.h>` (lowercase snake_case). See the Kernel Concepts ([Driver](../kernel-concepts/driver.md), [Device](../kernel-concepts/device.md), [Module](../kernel-concepts/module.md)) for the device/driver/module system.
- **TactilityFreeRtos**: Thin C++ wrappers around FreeRTOS primitives.

## App Framework

Apps implement `tt::app::App` (or provide plain callbacks). Each app has an `AppManifest` with `appId`, `appName`, `appCategory` and a factory function `createApp`. Internal apps are registered at startup in `Tactility.cpp`. External apps can be loaded from SD card via `manifest.properties` files, or side-loaded as ELF binaries on ESP32 — see [App Development](../app-development/fundamentals.md).

## Service Framework

Services implement `tt::service::Service` with a `ServiceManifest`. Services are long-running background processes: GUI, Wi-Fi, the app loader, the statusbar, GPS, and more.

## Hardware Abstraction Layer

The main driver abstractions are in TactilityKernel. Implementations of drivers are found in `Drivers/`.
Secondary driver modules are located at `Modules/`.

Drivers are based on the Linux driver subsystem model described in [Driver](../kernel-concepts/driver.md): modules register drivers, drivers bind to [devices](../kernel-concepts/device.md) via `compatible` strings from the [devicetree](../kernel-concepts/devicetree.md).

### Audio and sound

Code at the kernel level is named **audio**: the `AUDIO_CODEC_TYPE` and `AUDIO_STREAM_TYPE` device types in TactilityKernel, the codec drivers and `Drivers/audio-stream-module`. Systems built on top of it are named **sound**: `Modules/sound-module` (device choice and settings), the `tactility.sound` service (`Tactility/Source/service/sound/`) and the Sound settings app. New code follows the same split.

## Platform Abstraction

- `Platforms/platform-esp32/` — ESP-IDF specific implementations
- `Platforms/platform-posix/` — POSIX implementations for the simulator and [Linux Desktop](linux-desktop.md): the FreeRTOS host, UART, I2C and Linux GPIO. The simulator and Linux Desktop get their display from `Drivers/sdl-module` (SDL)

## Build System

The `tactility_add_module()` CMake macro (in `Buildscripts/module.cmake`) wraps ESP-IDF's `idf_component_register` on ESP32 and a standard `add_library`/`add_executable` on POSIX, allowing the same source to build for both targets.

`device.py` reads `Devices/<id>/device.properties` and generates the `sdkconfig` file with all necessary ESP-IDF config (target chip, flash size, SPIRAM, LVGL fonts, Bluetooth, USB, etc.) — see [Device Properties](../device-development/device-properties.md).

## LVGL

User interfaces should scale well for everything between very large (e.g. 1280x720) and small (e.g. 135x240) displays. Vertical and horizontal layouts are both supported.

## Coding Style

Detailed coding style can be found in the project's `CODING_STYLE_C.md` and `CODING_STYLE_CPP.md` files.

### Firmware size

Don't use `std::format`, `std::stringstream`, `std::ifstream`/`std::ofstream`, `<iostream>`, `<regex>`, `std::locale` or `std::to_chars`/`std::from_chars` with floating point numbers in firmware code. They link the locale, stream and floating point formatting code of libstdc++, which takes about 200 KiB: a lot on devices with 4 MB of flash, which have an app partition of 4032 KiB.

Use `snprintf()` or `tt::string::format()` instead. It's in `<tactility/string/Format.hpp>` of the kernel, takes a `printf` format and returns a `std::string`. Use the C file functions (`fopen()`, `fgets()`, `fwrite()`) for files.

The ESP32 build checks this after linking: `Buildscripts/check-libstdcxx.py` reads the linker map, and the build fails when that code is linked. The error names the object and the symbol that need it. Tests and the simulator aren't checked.
