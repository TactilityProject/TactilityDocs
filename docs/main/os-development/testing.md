# Testing

Most tests use [Doctest](https://github.com/doctest/doctest) and run on the simulator (POSIX) target.

## Building and running

```bash
cmake -B buildsim -G Ninja
ninja -C buildsim build-tests
cd buildsim && ctest --test-dir Tests
```

Run a single suite instead of all of them with `-R` (matches by regex against the suite name):

```bash
ctest --test-dir buildsim/Tests -R TactilityKernelTests
```

Or run its binary directly (useful for Doctest's own filters, e.g. `-tc="some test case"` to run one test case):

```bash
buildsim/Tests/TactilityKernel/TactilityKernelTests
```

## Test suites

Each suite is its own executable, named after its project (e.g. `TactilityKernelTests`, `AppModuleTests`, `MeshModuleTests`), and registered in `Tests/CMakeLists.txt`. The kernel, `TactilityFreeRtos`, `Tactility`, `platform-esp32` and most modules and some drivers have one. `AppPosixModuleTests` also tests loading [modules from a package](../app-development/modules.md) with a fixture module.

## Release tests

`Buildscripts/release-test.py` checks that the main features work, on the simulator or a device. Run it before a release:

```bash
python Buildscripts/release-test.py                      # on a new simulator
python Buildscripts/release-test.py -h 192.168.1.100     # on a device
```

It opens and closes every built-in app that the launcher shows, and then runs the [UI tests](../app-development/ui-tests.md) in `Tactility/Tests/Scripts/` and `Modules/*/tests/scripts/`. Tests that need an app that the device doesn't have are skipped. New built-in apps are included automatically.

The tests in `Buildscripts/release_test_steps.py` follow. They restart the device, copy files to it or use its shell:

| Test | Checks |
|------|--------|
| `shell` | `Tactility/Tests/Scripts/shell_test.sh` passes |
| `settings-restart` | A changed setting is kept after a restart |
| `theme`, `orientation` | The UI comes back after changing them |
| `image-viewer` | PNG, JPEG and SVG files are shown |
| `install-package` | The app of `--app` can be installed, opened and uninstalled. Skipped when its package is installed already |
| `app-hub` | The catalog is downloaded, and an app that isn't installed yet can be installed, opened and removed |
| `clock` | The date is right |
| `wifi` | Scanning, and reconnecting after turning the radio off and on (devices only) |
| `bluetooth` | Turning the radio on, and scanning |

They restore the settings they change. `--only <text>` runs the tests with that text in their name, and `--offline` skips those that need the internet.

CI runs the tests on the simulator with `--offline`, at the end of the `BuildPosix` job of `build.yml`. It uploads the results when a test fails.

These need a manual check: firmware updates and rollback, messages between mesh devices, pairing Bluetooth devices, USB devices, sound, GPS, standby and battery, and custom fonts.

- **Simulator**: the script builds it in `build-release-test/` and runs it without a window, with an empty data folder. `--simulator` runs one that was built before. Port 6667 must be free, so stop other simulators first.
- **Device**: flash the firmware first, and connect to the device once with `tt shell`. The language must be English. Devices with 4 MB of flash don't have the `automatron` command, so they can't run these tests.

The report, a screenshot of every failure and the log of the simulator are saved in `build-release-test/results/`, or the folder of `--output`. A test during which the simulator ends or the device restarts gets an error. The exit code is 0 when no test failed.

## SDK integration test

`Tests/SdkIntegration` isn't a Doctest suite. It's a real app project that verifies a generated `TactilitySDK` release actually builds and links against. Generate an SDK bundle first, then build against it:

```bash
python3 Buildscripts/release-current.py
cd Tests/SdkIntegration
TACTILITY_SDK_PATH=../../release python3 ../../tt.py app build -a linux-x86_64
```

CI does the same for every ESP32 target and the simulator, with `tt.py`, so it also tests the tools. It also generates a new project from `Buildscripts/TactilitySDK/NewProject/` and builds it: a `gui`, a `terminal` and a `module` project on the simulator, and a `module` project on every ESP32 target. The ESP32 build catches a module whose entry point got lost, because the ELF is almost empty then.

Run it after any change to `Buildscripts/TactilitySDK/`, `tactility_component_register()`, or what a released SDK bundles. A passing `ninja build-tests` doesn't catch a broken SDK release, since that's a completely separate packaging/consumption path.

## tt tests

The [tt tool](../app-development/tt.md) and its update tools have Python tests, which use a local fake CDN:

```bash
python3 -m unittest discover -s Tests/Python -p '*_test.py'
```

CI runs them before it packages `tt`.

## Where tests live

Tests for a project go in a `Tests/` or `tests/` subfolder of that project (e.g. `Modules/app-module/tests/`), following the same layout as the existing suites above. Each test project has its own `CMakeLists.txt` that builds a Doctest executable from its `source/*.cpp` files and registers it with `add_test()`.

To add a new suite, wire its subdirectory into the top-level `Tests/CMakeLists.txt` (`add_subdirectory()` plus an `add_dependencies(build-tests ...)` line so it's included in `ninja build-tests`).

## Linking app-module or Tactility code in a test

`app-module` compiled with `TT_APP_IO_WRAPS_STDIO` calls `__real_read()`/`__real_write()`/`__real_close()` in `io.cpp` for its real-syscall fallback, because the platform module wraps `read()`, `write()` and `close()`:

- On POSIX, `app-posix-module` replaces them in `Modules/app-posix-module/source/stdio_wrap.cpp` (with `stdio_wrap_elf.cpp` and `stdio_wrap_apple.cpp`) and defines the `__real_*()` functions.
- On ESP32, the top-level `CMakeLists.txt` wraps them with `-Wl,--wrap=` for `app-esp32-module`, and the linker provides the `__real_*()` functions.

A test binary linking `app-module` or `Tactility` must also link `app-posix-module` (see `Modules/app-module/tests/CMakeLists.txt`). Without it, the link fails with `undefined reference to __real_write` (or `read`/`close`).
