# Building Tactility

Make sure you looked at the [requirements](../requirements.md) first.

## Cloning from git

Ensure you clone the repository including the submodules! For example:

```sh
git clone --recurse-submodules -j8 https://github.com/TactilityProject/Tactility.git
```

## Building on Linux/macOS/WSL2

Select a device by its identifier. The identifier is the name of the subdirectory of `Devices/`.

Use `python device.py <device-id>` to select the device. For example:

```sh
python device.py m5stack-core2
```

Build the firmware:

```sh
idf.py build
```

The firmware is optimized for size (`-Os`). For debugging, select the device with `python device.py <device-id> --debug`: it optimizes for debugging (`-Og`) and enables runtime checks (stack protection, comprehensive heap poisoning and LVGL object asserts). Devices with 4 MB of flash stay optimized for size, because the firmware doesn't fit otherwise. Debug builds are slower, so don't use them to measure performance.

After linking, the ESP32 build fails when firmware code links the locale, stream or floating point formatting code of libstdc++ (see [Firmware size](architecture.md#firmware-size)).

The partition table follows from the device's `hardware.partitionLayout` (see [Device Properties](../device-development/device-properties.md)).

Flash the firmware to a device and monitor the output:

```sh
idf.py -p <port> flash monitor
```

`<port>` is something like `/dev/ttyACM0` or `/dev/ttyUSB0` on Linux/macOS, or `COM3` on Windows.

# Building on Windows 11 natively

**Note:** This guide is updated and checked less frequently as this is not the main development platform.

[Pre-requisites for ESP-IDF](https://docs.espressif.com/projects/vscode-esp-idf-extension/en/latest/prerequisites.html)

[Installation process for ESP-IDF on Windows](https://docs.espressif.com/projects/vscode-esp-idf-extension/en/latest/installation.html)

Install VSCode and the ESP-IDF extension for VSCode.<br/>
**Note:** It might be safer to not use spaces for the install path of ESP-IDF.


Once ESP-IDF is installed, click "File", then "Open Folder".

The "Import ESP-IDF Project" option in the extension as [mentioned in the ESP-IDF documentation](https://docs.espressif.com/projects/vscode-esp-idf-extension/en/latest/startproject.html#esp-idf-existing-esp-idf-project) doesn't seem to work with Tactility.

If you installed the CMake extension: Ignore the "Scan for kits" popup at the top, if it doesn't auto close shortly just hit escape.

Click the "ESP-IDF: Explorer" extension on the left side panel, click "Advanced", "Add .vscode subdirectory files".
This adds the `.vscode` folder to the project with `c_cpp_properties.json`, `launch.json` and `settings.json`.

Take a look at `c_cpp_properties.json`. It should contain a `compilerPath` that refers to your ESP-IDF installation.

You can also double-check `settings.json`. It should refer to the ESP-IDF installation path. Make sure it matches the ESP-IDF version with the version mentioned earlier in the docs.

- Click "File > Save Workspace as..." as save the `Tactility.code-workspace` to the Tactility folder.
- Click the "ESP-IDF: Explorer" extension on the left side panel, click "Open ESP-IDF Terminal".
- Use `python device.py <device-id>` to select the device. For example:
```sh
python device.py m5stack-core2
```

Build and flash with `idf.py build` and `idf.py -p <port> flash monitor`, as on Linux.

### Using PowerShell

Outside of VSCode, activate the ESP-IDF environment in every new PowerShell first. The ESP-IDF installer puts an activation script for each version in the folder of `IDF_TOOLS_PATH` (e.g. `C:\Espressif\tools`):

```powershell
. "$env:IDF_TOOLS_PATH\Microsoft.v6.1.PowerShell_profile.ps1"   # match the installed ESP-IDF version
```

The [simulator](simulator.md) doesn't build on native Windows. Use WSL2 for it.
