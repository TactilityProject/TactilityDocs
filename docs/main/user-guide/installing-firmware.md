# Installing Firmware

## Web Installer

The easiest way to install Tactility is the [Web Installer](https://install.tactilityproject.org). It runs in a browser with Web Serial support (e.g. Chrome or Edge on a computer):

1. Connect the device with a USB cable.
2. Select your device in the Web Installer, and choose **Stable** (the official release) or **Beta** (the next release, for testing). Turn on **Show Develop builds** to also get **Develop**, with the latest changes. See [Release Channels](../release-channels.md).
3. Press **Install now**, choose the device's serial port and confirm. **Erase the device first** is recommended for a first installation. It deletes all data on the device.

Some devices have to be put in download (boot) mode manually before they can be flashed. This usually means holding the BOOT button (on some devices the trackball or another button) while pressing and releasing RESET. Check your device's documentation.

## Downloaded releases

Firmware releases can also be flashed with [esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/installation.html) and the scripts in the release:

**Linux and macOS**

```bash
./flash.sh /dev/ttyACM0
```

The serial port is often `/dev/ttyACM0` or `/dev/ttyUSB0` on Linux, and `/dev/cu.usbmodem*` on macOS.

**Windows**

```powershell
.\flash.ps1 COM3
```

The scripts need `esptool` and `jq` (`pip install esptool jq`).

If you get an error like `function: not found` on Linux, your `sh` is probably a shell without functions (like `dash`): run the script with bash (`bash ./flash.sh /dev/ttyACM0`).

## Building it yourself

To build and flash Tactility from source, see [Building Tactility](../os-development/building-tactility.md):

```bash
python device.py <device-id>
idf.py build flash monitor
```

## After installing

Devices that can update themselves get later versions over Wi-Fi, see [Software Updates](software-updates.md). An update that changes the partition table still needs the Web Installer. On devices with an internal data partition, that partition then starts empty, so their settings and installed apps are lost.

On the first start, Tactility runs its setup. Devices with an SD card store their data on it, so insert one before you start (see the device's `storage.path` in its [device properties](../device-development/device-properties.md)).

To install apps from your computer, connect the device to Wi-Fi and turn on the development server in Settings → Development (see [Remote Access](remote-access.md)).
