# Architecture

## Layer Stack

- **Tactility**: The main project which is used to build the firmware and simulator builds. It ties everything together with wrappers and some basic applications.
- **TactilityKernel**: The kernel with C API: device/driver/module lifecycle, concurrency primitives (thread, mutex, timer, dispatcher), filesystem, logging. Header convention: `<tactility/*.h>` (lowercase snake_case). See the Kernel Concepts ([Driver](../kernel-concepts/driver.md), [Device](../kernel-concepts/device.md), [Module](../kernel-concepts/module.md)) for the device/driver/module system.
- **TactilityFreeRtos**: Thin C++ wrappers around FreeRTOS primitives.
- **Modules**: Kernel modules for cross-cutting functionality, such as the app framework (`app-module`), the service framework (`service-module`), LVGL (`lvgl-module`, `lvgl-window-manager-module`), HTTP, Wi-Fi and mesh networking.

## App Framework

Apps are a C API (`app-module`, `<app/*.h>`). Each app has an `AppManifest` (`id`, `name`, `category`, `location`, `flags`, `stack`) and a `main(argc, argv)` entry point, like a C program. Every app instance runs on its own task, and handles events from `app_event_*()` (`<app/event.h>`). Internal apps are registered at startup with `app_manager_add()` in `Tactility/Source/InitApps.cpp`. External apps can be loaded from SD card via `manifest.properties` files, or side-loaded as ELF binaries on ESP32 — see [App Development](../app-development/fundamentals.md).

## Service Framework

Services are a C API (`service-module`, `<service/*.h>`). Each service has a `ServiceManifest` (`id`, `create_service`/`destroy_service` for its data, `on_start`/`on_stop`), registered with `service_manager_add()`. See [Services](../kernel-concepts/services.md). Services are long-running background processes: GUI, Wi-Fi, the app loader, the statusbar, GPS, and more.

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

The `tactility_add_module()` CMake macro (in `Buildscripts/module.cmake`) wraps ESP-IDF's `idf_component_register` on ESP32 and a standard `add_library` on POSIX, allowing the same source to build for both targets.

`device.py` reads `Devices/<id>/device.properties` and generates the `sdkconfig` file with all necessary ESP-IDF config (target chip, flash size, SPIRAM, LVGL fonts, Bluetooth, USB, etc.) — see [Device Properties](../device-development/device-properties.md).

## LVGL

User interfaces should scale well from small displays (about 2", 170x320, and 384x168 for the shortest side) to tablets (7" or larger, up to 1280x720). Vertical and horizontal layouts are both supported. Set margins and padding in density-independent pixels with `LV_DPX()`.

- `lvgl-module` owns the LVGL task and the LVGL lock: hold `lvgl_lock()` before touching LVGL objects. It also has the shared fonts and widgets. It adds and removes displays and input devices when they start and stop. When the default display stops, the UI moves to another display, or waits until one starts.
- `lvgl-window-manager-module` shows one window per app instance, and the statusbar. Only the topmost window has widgets: when a window comes back on top, its widgets are created again. See [UI](../app-development/ui.md).
- Code on the LVGL thread does no file operations. See [UI](../app-development/ui.md).

### Themes

The themes in `Modules/lvgl-module/source/themes/lv_theme_material*.c` are generated: don't edit them. They're compiled from the LVGL Style Sheets in `Modules/lvgl-module/themes/*.lss` by the LSS tool (the submodule `Modules/lvgl-module/lss/`, see its `README.md`). Change `material.lss` and `material_mono.lss` together, then regenerate (requires `pip install lark`):

```sh
cd Modules/lvgl-module
python lss/compile.py themes/material.lss --output source/themes
python lss/compile.py themes/material_mono.lss --output source/themes
```

Surface colours are neutral tones with the hue of the primary colour (`neutral-tone()`), and accent colours are tones of a Material 3 tonal palette (`palette-tone()`).

## Memory

Keep state out of internal RAM. Allocate it with `memory_alloc_with_policy()` and `MEMORY_CAPABILITY_EXTERNAL` (`<tactility/memory.h>`), or `tt::newObject<T>()` in C++. Without PSRAM it falls back to internal RAM. Don't use `static` variables for state of more than about 64 bytes, or for buffers and containers. Long-lived containers use `tt::std::vector`, `tt::std::map`, `tt::std::string` and the others in `TactilityCpp/std/`.

File operations run on the `file_ops` task (`<tactility/file_ops.h>`), because a task with its stack in external RAM can't access files on ESP32. `file_ops_run()` runs work there and waits for it.

Work that shouldn't run on the task that requests it, such as starting a device from a timer, goes to the kernel worker with `kernel_worker_queue()` (`<tactility/kernel_worker.h>`). It runs the work one at a time. Its stack is in external RAM, so the work hands file and flash access to `file_ops`.

## Networking

HTTP(S) goes through the http module (`<http/client.h>`, `<http/download.h>`, `<http/server.h>`). Don't use platform APIs such as `esp_http_client`. On ESP32, connections trust the root certificates of `Data/sources/certificates/cacert.pem` (curl's Mozilla extract). Update it with `Buildscripts/update-ca-bundle.py`, not by hand.

## Architecture Decision Records

The decisions behind the architecture are recorded in [`Documentation/adr/`](https://github.com/TactilityProject/Tactility/tree/main/Documentation/adr). Read the ADRs that cover a part before you change it.

## Coding Style

Detailed coding style can be found in the project's `CODING_STYLE_C.md` and `CODING_STYLE_CPP.md` files. Formatting is enforced by `.clang-format`.

- C code uses `lower_snake_case` for files, functions and variables. C++ code uses `UpperCamelCase` for files and types, and `lowerCamelCase` for functions.
- Never throw exceptions: return errors instead. Use `enum class` in C++.
- Don't use deprecated functions of Tactility, LVGL or ESP-IDF.

### Firmware size

Don't use `std::format`, `std::stringstream`, `std::ifstream`/`std::ofstream`, `<iostream>`, `<regex>`, `std::locale` or `std::to_chars`/`std::from_chars` with floating point numbers in firmware code. They link the locale, stream and floating point formatting code of libstdc++, which takes about 200 KiB: a lot on devices with 4 MB of flash, which have an app partition of 4032 KiB.

Use `snprintf()` or `tt::string::format()` instead. It's in `<tactility/string/Format.hpp>` of the kernel, takes a `printf` format and returns a `std::string`. Use the C file functions (`fopen()`, `fgets()`, `fwrite()`) for files.

The ESP32 build checks this after linking: `Buildscripts/check-libstdcxx.py` reads the linker map, and the build fails when that code is linked. The error names the object and the symbol that need it. Tests and the simulator aren't checked.
