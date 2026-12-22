# Project Structure

- `Buildscripts`: CMake helpers, the devicetree compiler, release/CDN scripts and other build tooling
- `Data`: `system/` is embedded in the firmware as C byte arrays, and a device overrides a file by placing one at the same path in `Devices/<id>/system/`. `system_resources/` (fonts) is downloaded from the CDN. `data/` is the user data folder of the simulator. `sources/` holds source files, such as the trusted root certificates
- `Documentation`: The [Architecture Decision Records](https://github.com/TactilityProject/Tactility/tree/main/Documentation/adr) (`adr/`) and other developer notes
- `Devices`: Device implementation projects
- `Drivers`: Device drivers, each a kernel module (`*-module`). Some are for POSIX only: `sdl-module`, `networkmanager-module` and `bluez-module` (see [Linux Desktop](linux-desktop.md))
- `Libraries`: A mix of regular libraries and ESP components
- `Modules`: Each subproject represents a group of functionality (e.g. `app-module`, `service-module`, `lvgl-module`, `http-module`)
- `Platforms`: The platform-specific driver implementations for TactilityKernel (`platform-esp32`, `platform-posix`, which also starts FreeRTOS on POSIX and has the Linux GPIO driver)
- `Tactility`: The main application/service platform: app framework, HAL, networking, settings, i18n
- `TactilityFreeRtos`: Thin C++ wrappers around FreeRTOS primitives (threads, mutexes, timers, etc.)
- `TactilityKernel`: The core C API kernel: device/driver/module lifecycle, concurrency primitives, filesystem, logging
- `Tests`: Doctest-based unit tests that run on the simulator (POSIX) target
- `Translations`: gettext PO files (`Translations/<domain>/<locale>.po`) that are built into language packs by `Buildscripts/language-pack.py`. See [Localisation](../app-development/localisation.md)

In the root folder:
- `device.py`: generates the `sdkconfig` for a device (see [Building Tactility](building-tactility.md))
- `partitions-<flash size>mb-<layout>.csv`: the partition tables (see [Device Properties](../device-development/device-properties.md))
- `version.txt`: the version of the next release (see [Releases](releases.md))
- `tt`, `tt.py` and `tt.ps1`: the [tt tool](../app-development/tt.md)

See [Architecture](architecture.md) for how these layers fit together.

