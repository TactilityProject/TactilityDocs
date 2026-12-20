# Safe Mode

Apps run in the same memory as the system, so an app that crashes restarts the whole device. When that app starts at every boot (an auto-start app, or a module that an app installed), the device would crash again right after the restart. Safe mode starts the device without the things that run automatically, so you can remove the app that causes the crash.

## What safe mode turns off

Safe mode lasts until the next restart. While it's active:

- Wi-Fi, Bluetooth and the mesh radio aren't turned on automatically. You can still turn them on yourself.
- Wi-Fi networks from provisioning files aren't imported.
- Apps don't start automatically, and the default launcher is used.
- The modules that apps install aren't loaded.
- [Boot scripts](shell-and-terminal.md) don't run.
- A missing language pack isn't downloaded automatically.

A **Safe mode** notification reminds you that it's active. It can't be cleared: restart the device to leave safe mode.

## Starting in safe mode

Safe mode is chosen in the boot menu, which has two options: **Normal** and **Safe mode**. Normal is selected first.

- **Keyboard:** move with the arrow keys or Tab, confirm with Enter.
- **Touchscreen:** tap to select the other option, hold to confirm.

The boot menu shows:

- **After a crash in an app:** the crash screen (with a QR code to report the crash) comes first. After you continue, the boot menu shows which app crashed.
- **After repeated crashes:** when the device crashed twice in a row, each time within a minute after it started.
- **When you ask for it:** press a key, or touch the screen, during the first second after the boot logo appears. Keep pressing or tapping from the moment you turn the device on: a key or finger that is already down when the device starts may not count.

Devices without a keyboard or touchscreen can't show the boot menu, and always start normally.

## Removing the app that crashed

In safe mode, long press the tile of the app that the boot menu named and select **Uninstall** (see [Navigation](navigation.md)). Then restart the device.

The crash details, including the app that crashed, are also saved in `/{user_data}/crash.txt` (see [Configuration](configuration.md)).

After a crash, the device also starts without [boot scripts](shell-and-terminal.md#boot-scripts) and shows the Tactility logo instead of a custom [boot logo](configuration.md#boot-logo), even when you choose **Normal**.
