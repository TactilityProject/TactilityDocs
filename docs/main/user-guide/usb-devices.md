# USB Devices

A device with a USB host port can use the USB devices that you connect to it:

- **Keyboards and mice** work like the built-in input devices.
- **USB drives and card readers** show up in the [Files](files.md) app. Eject a drive there before you unplug it.
- **Audio devices**, such as a headset, can be picked in **Settings → Sound** (see [Configuration](configuration.md#sound)).
- **MIDI devices** are available to apps.

## Turning the USB host on

**Settings → USB** has a **USB host** switch. The setting is saved, so it stays the same after a restart.

On most devices the USB port is also used to connect the device to a computer, and it can only do one of the two at a time. The USB host is off on those devices until you turn it on. Devices with a separate port for USB devices, such as the M5Stack Tab5, have it on by default.

When a USB device isn't recognised or doesn't get power, check this switch first. When the USB host couldn't start, **Settings → USB** says "USB host failed to start. Reboot the device to enable it."

The setting is in `/{user_data}/settings/usbhost.properties`:
- `enabled`: `1` or `0`. Without this file, the default of the device is used.

## USB drive mode

**Settings → USB** also has **USB drive mode** on devices that support it. It restarts the device as a USB drive, so a computer can access its SD card or internal storage. On devices with both, there is a button for each: **USB drive mode (SD card)** and **USB drive mode (internal)**.

## USB hubs

USB devices can be connected through a hub, with one limit on devices with a high speed USB port (ESP32-P4 and ESP32-S31, such as the M5Stack Tab5):

| Connected through a hub | Works |
|---|---|
| USB drives and card readers | Yes |
| Keyboards, mice and their wireless receivers | No |
| Other low speed and full speed devices, such as most audio and MIDI devices | No |

A USB 2.0 hub runs at high speed on such a port, and the slower devices behind it aren't supported yet. Connect them directly to the device.

When this happens, the system log (the `log` command in the [shell](shell-and-terminal.md)) shows `transaction translator (TT) is not supported`.
