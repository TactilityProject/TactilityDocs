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

Each suite is its own executable, registered in `Tests/CMakeLists.txt`:

- `ServiceModuleTests` — `service-module`
- `TactilityFreeRtosTests` — `TactilityFreeRtos`
- `TactilityKernelTests` — `TactilityKernel`
- `TactilityTests` — the `Tactility` layer itself
- `CryptModuleTests` — `crypt-module`
- `AppModuleTests` — `app-module`
- `AppPosixModuleTests` — `app-posix-module`, including loading [modules from a package](../app-development/modules.md) with a fixture module
- `HttpModuleTests` — `http-module`

## SDK integration test

`Tests/SdkIntegration` isn't a Doctest suite. It's a real app project that verifies a generated `TactilitySDK` release actually builds and links against. Generate an SDK bundle first, then build against it:

```bash
python3 Buildscripts/release-current.py
cd Tests/SdkIntegration
TACTILITY_SDK_PATH=../../release python3 ../../tt.py app build -a posix-x86_64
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
