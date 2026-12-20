# App Development - Getting Started

## Examples

You can find examples in the [TactilityApps](https://github.com/TactilityProject/TactilityApps) project.

Each app in the [Apps/](https://github.com/TactilityProject/TactilityApps/tree/main/Apps) directory is its own standalone project, e.g. `Apps/HelloWorld`.

## Project structure

An app project looks like this:

```
HelloWorld/
├── CMakeLists.txt
├── manifest.properties
├── icon.svg              (optional)
├── icon_mono.svg         (optional)
├── assets/               (optional)
└── main/
    ├── CMakeLists.txt
    └── Source/
        └── main.c
```

- `manifest.properties` describes the package and its apps (see [Manifest.properties](fundamentals.md#manifestproperties)).
- `icon.svg` and `icon_mono.svg` are the optional launcher icons (see [Icons](fundamentals.md#icons)).
- The top-level `CMakeLists.txt` sets up the project with the SDK. `tt app build` creates it and keeps it up to date, so you don't write it yourself.
- `main/CMakeLists.txt` registers the app's sources and the SDK modules that the app uses (see [SDK modules](fundamentals.md#sdk-modules)):
  ```cmake
  include("$ENV{TACTILITY_SDK_PATH}/TactilitySDK.cmake")

  file(GLOB_RECURSE SOURCE_FILES Source/*.c*)
  tactility_component_register(
      SRCS ${SOURCE_FILES}
      REQUIRES lvgl-module lvgl-window-manager-module
  )
  ```
- `assets/` holds files that are packaged with the app (see [Assets](fundamentals.md#assets)).

The easiest way to start a new app is to let `tt` generate one (see [Starting a new app](tt.md#starting-a-new-app)), or to copy one of the examples and change its manifest.

## Installing the tools

Apps are built, installed and run with the [tt tool](tt.md). See [Installing tt](tt.md#installing-tt). The example apps in [TactilityApps](https://github.com/TactilityProject/TactilityApps) already include it.

Building for ESP32 needs [ESP-IDF v6.1](../requirements.md). Activate it in your shell before you build (e.g. `. $IDF_PATH/export.sh`). Without it, `tt` skips the ESP32 platforms.

## Building

After you went through the [Fundamentals](fundamentals.md) to set up a new application,
or if you downloaded one of the example apps, you can build it from the app's folder:

```bash
# Either build for all platforms in the manifest's target.platforms that this computer can build:
./tt app build
# Or do a quicker build for just 1 platform during development:
./tt app build --architecture esp32s3
```

`tt` downloads the TactilitySDK version from the manifest's `target.sdk` automatically (or from `tactility.properties`, see [The tt Tool](tt.md#sdk-version-of-a-project)). It builds the app for every platform that your computer can build, and creates the package in `build/<package id>.app`.

If you have more than one app in your repository, you can specify its path:

```bash
./tt app build --path Apps/SomeApp
./tt app build --path Apps/OtherApp
```

Run `./tt help` for all commands, and see [The tt Tool](tt.md) for more documentation.

To build against a firmware that you built yourself (e.g. with new symbols), see [Building TactilitySDK locally](symbols.md#building-tactilitysdk-locally).

## Installing and running

First, make sure to set up the Tactility device:
- Wi-Fi should be on, and connected to the same network as your computer
- The development server should be on (via Settings -> Development, see [Remote Access](../user-guide/remote-access.md))

Tell `tt` which device to use. The Development app shows its IP address:

```bash
./tt host 192.168.1.123
```

Make sure you target the right IP address! You can also pass it to a single command with `--host`.

Install the app on your device as follows:

```bash
./tt app install
```

The first time, `tt` shows the device's fingerprint and asks whether to trust it, and the device asks whether to accept your computer. See [Remote Access](../user-guide/remote-access.md). The package contains the binaries for all of its platforms, so the device picks its own.

To install a package that you already have, pass the file. This works outside of an app project too:

```bash
./tt app install my_app.app
```

Once the app is installed, you can start it remotely:

```bash
./tt app run
```

To build, install and run with one command, use `./tt app bir` (see [tt app](tt.md#tt-app)).

To remove the app again:

```bash
./tt app uninstall
```

## Debugging

### Remote shell

`./tt shell` opens a shell on the device, to look at files and run commands while you test your app. `./tt shell log` shows the system log live, without a USB connection. `./tt push` and `./tt pull` copy files to and from the device. See [The tt Tool](tt.md).

### Serial monitor

You can connect your device via USB and use `idf.py monitor` to check the logs for debug or crash details.

To use `idf.py` you must have the [main firmware repository](https://github.com/TactilityProject/Tactility) checked out and run it from there.

To connect faster, run `idf.py -p [PORT] monitor`

When an app fails to load, the log names the missing symbol (see [Symbols](symbols.md#testing)).

### Attaching a debugger

This hasn't been investigated yet, but the [approach from Zephyr](https://docs.zephyrproject.org/latest/services/llext/debug.html) might work.
In the case of Tactility, the mentioned breakpoint could be placed at `esp_elf_relocate()`

**Warning:** This is untested and might not work!
