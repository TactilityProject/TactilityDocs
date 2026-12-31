# Device Properties

Every device has a `device.properties` file in its folder (`Devices/<device-id>/device.properties`). `device.py` reads it to generate the `sdkconfig` for that device, and the build and release scripts use it for metadata.

## Format

Each line is a `group.key=value` pair:

```properties
general.vendor=LilyGO
general.name=T-Deck

hardware.target=ESP32S3
hardware.flashSize=16MB
```

- Empty lines and lines that start with `#` are ignored.
- Spaces around the key and the value are removed.
- A boolean value must be the literal `true` or `false`. This is case-sensitive.

Below you will find the documentation for each group.

## general

- `general.vendor`: required text value with the device's vendor (e.g. `LilyGO`). If there's no company name, leave it empty or set it to the device name (e.g. `unPhone`).
- `general.name`: required text value with the device's name (e.g. `T-Deck`). For a firmware that supports several devices, separate the names with commas (e.g. `Panda Touch,K Touch`).
- `general.incubating`: optional boolean that marks a device as in development or as having known issues. Defaults to `false`.

The device's full name is the vendor followed by the name. When the vendor is empty or equal to the name, only the name is used.

## apps

- `apps.autoStartAppId`: optional id of an app that is started automatically after boot.

## hardware

- `hardware.target`: required hardware target: `ESP32`, `ESP32S3`, `ESP32S31` or `ESP32P4`. The simulator and the Linux desktop build use `POSIX`.
- `hardware.flashSize`: required flash size (e.g. `16MB`).
- `hardware.partitionLayout`: optional partition layout: `app` (app partitions only) or `storage` (also an internal FAT `data` partition). Defaults to `app`. See [Partition table](guide.md#partition-table).
- `hardware.flashMode`: optional flash mode (e.g. `QIO` or `DIO`). Defaults to `QIO`.
- `hardware.esptoolFlashFreq`: optional flash frequency for esptool (e.g. `80M` or `120M`). `120M` also enables the flash's high-performance mode.
- `hardware.spiRam`: required boolean for the availability of SPI RAM (PSRAM).
- `hardware.spiRamMode`: the SPI RAM mode: `QUAD`, `OCT` (or `OPI`), `HEX` or `AUTO`. Required when `hardware.spiRam` is `true`.
- `hardware.spiRamSpeed`: the SPI RAM frequency (e.g. `80M`, `120M` or `200M`). Don't add spaces and always use an upper-case `M`. Required when `hardware.spiRam` is `true`.
- `hardware.bluetooth`: optional boolean to enable Bluetooth (NimBLE). Defaults to `false`. On the ESP32-P4, which has no radio of its own, NimBLE runs over ESP-Hosted on the co-processor.
- `hardware.esp32p4RevisionV3`: optional boolean for ESP32-P4 devices with chip revision v3.x. Without it, the firmware is built for revision v1.0 and later. Defaults to `false`.

### USB device

Only for a board whose USB port is wired to the USB pins of the MCU, on targets with USB OTG (ESP32-S3, ESP32-S31 and ESP32-P4). Both are optional booleans that default to `false`:

- `hardware.usbDeviceModeEnabled`: the device can act as a USB device: mass storage (to access the SD card from a computer), HID (a keyboard) and MIDI (a MIDI controller). The device's `.dts` file must include `dts/esp32-usbdevice.dtsi`, which has the `usbdevice0` node with these classes.
- `hardware.tinyUsbCdc`: a USB serial console next to HID or MIDI. Needs `hardware.usbDeviceModeEnabled`, and a `usbdevicecdc0` node that the device's `.dts` file adds to `usbdevice0`.

```dts
/include/ "dts/esp32s3.dtsi"
/include/ "dts/esp32-usbdevice.dtsi"

// Only with hardware.tinyUsbCdc
&usbdevice0 {
	usbdevicecdc0 {
		compatible = "espressif,esp32-usbdevice-cdc";
	};
};
```

### USB host

USB host support (keyboards, mass storage, hubs, etc.) has no property. The firmware includes it when the device's `.dts` file has an `espressif,esp32-usbhost` node. Only add the node to a board whose USB port is wired to the USB pins of the MCU:

```dts
#include <tactility/bindings/esp32_usbhost.h>

/ {
	usbhost0 {
		compatible = "espressif,esp32-usbhost";
		// For a port that is also used to connect the device to a computer. Users can turn the USB host on in the settings.
		status = "disabled";
	};
};
```

Put the node in the `.dts` file itself: `device.py` doesn't look for it in included `.dtsi` files. Run `device.py` again after you add or remove it.

`hardware.usbHostEnabled` was replaced by this node. `hardware.tinyUsbMsc`, `hardware.tinyUsbHid` and `hardware.tinyUsbMidi` were replaced by `hardware.usbDeviceModeEnabled`.

## modules

- `modules.audio`: optional boolean. Set it to `false` to leave out the audio decoder module and the audio codec library, which saves about 55 KB of flash. Use it on devices without audio hardware, especially those with 4MB of flash. Defaults to `true`. The build fails when it's `false` and the device's `module.yaml` depends on `Drivers/audio-stream-module`. Apps that use the audio decoder can't run on such a device.

## storage

- `storage.path`: required absolute mount path of the storage that holds the user data, e.g. `/data` for the internal data partition or `/sdcard` for an SD card. The older `storage.userDataLocation` (`SD` for `/sdcard` or `Internal` for `/data`) is accepted instead.

The device's `.dts` file must provide the storage at that path. For the internal `data` partition it needs `hardware.partitionLayout=storage` and an `espressif,esp32-flash-fatfs` node with `partition-label = "data"` and `mount-path = "/data"`. Any other storage is provided by its own driver, such as an SD card or SPI NAND flash. The path doesn't influence the partition table. See [Filesystems](../kernel-concepts/filesystems.md).

## display

Devices without a display leave out the `display` and `lvgl` groups.

- `display.size`: required text value with the physical display size, including the `"` (e.g. `1.47"`). It also decides the default [window mode](#window-mode).
- `display.dpi`: required integer with the display's dots per inch (e.g. `247`).

The display's shape (rounded corners or circular) isn't set here: the display driver reports it, based on the device's `.dts` file.

## lvgl

- `lvgl.colorDepth`: required integer with the number of bits per pixel (e.g. `16`).
- `lvgl.fsCacheSize`: optional integer with the size in bytes of the buffer that LVGL allocates on the first read of a file (default `4096`). Lower it on devices without PSRAM, where this allocation can fail when memory is low (e.g. `512`).
- `lvgl.theme`: optional default theme mode: `DefaultDark`, `DefaultLight` or `Mono`. `Mono` starts in light mode. Defaults to `DefaultDark`. Users can change the theme in the Appearance settings.
- `lvgl.fontSize`: optional default font size in pixels, from `10` to `32`. When it's left out, the size is derived from `display.dpi` so that text has the same physical size as on the LilyGO T-Deck (`14` at 143 dpi): `round(14 * dpi / 143)`. For example, 294 dpi gives `29`. Leave it out for most devices. Only set it for small displays with a very high resolution, where the derived size leaves room for little content. A smaller size there gives up some readability for more screen space. For example, the LilyGO T-Lora Pager (2.33", 227 dpi) uses `16` instead of `22`. Users can change the size in the Appearance settings. `font.defaultSize` is accepted as an alternative name for this property.
- `font.bitsPerPixel`: optional, the bits per pixel of the fonts: `1`, `2` or `4`. Without it, the embedded fonts have `4` bits per pixel with PSRAM and `2` without (`1` for SSD1306 and ST7305 displays), and other monochrome displays get its `1` bpp fonts from the font cache, which generates them from TTF files at runtime. Devices with a black and white display (`DISPLAY_COLOR_FORMAT_MONOCHROME`) set `1`, so the 1 bpp fonts are in the firmware. Also set `1` for a display that only shows 1 bit per pixel but takes more, e.g. an e-paper panel that takes 8-bit grayscale.
- `lvgl.uiSpacing`: optional, default spacing of the widgets in percent, from `0` (compact) to `100` (regular). Users can change it in the Appearance app. Defaults to `100`.
- `lvgl.preferExternalRam`: optional boolean. Set it to `true` to allocate LVGL's draw buffers of all displays from external RAM (PSRAM) instead of DMA-capable internal RAM, which frees a lot of internal RAM. Only set it when the display driver accepts a buffer in external RAM: it must either copy from it, or DMA from it directly on a chip that supports that. Direct DMA needs cache line alignment, so also set `sdkconfig.CONFIG_LV_DRAW_BUF_ALIGN` (for example `64` for the Espressif Mosaico). `false` keeps them in internal RAM. Without the property, the buffers of e-paper displays (`DISPLAY_CAPABILITY_SLOW_REFRESH`) are in external RAM when the device has it, and the others in internal RAM. Without PSRAM the buffers fall back to internal RAM. E-paper boards (`DISPLAY_CAPABILITY_SLOW_REFRESH`) don't set it.
- `lvgl.drawBufferLines`: optional, the number of display lines in an LVGL draw buffer, from `0` to `4096`. It's `0` by default, which uses the full height for e-paper displays with their buffer in external RAM, and a tenth of the vertical resolution for other displays. E-paper boards don't set it, so a redraw reaches the driver in one call. A smaller buffer uses less memory and needs more flushes. Displays that don't draw into external RAM keep this buffer in internal RAM, so lowering it helps devices that run short of it. Values above the vertical resolution are capped to it. On a panel that is taller than it is wide, the buffer always holds at least enough lines for one row of the rotated screen, so values below that are raised to it.
- `lvgl.uiSize`: optional, default size of the widgets in percent, from `0` (compact) to `100` (regular). Users can change it in the Appearance app, up to `150`. Defaults to `100`.

## launcher

Settings for the launcher's icon grid. Both are optional and default to `1`. They take decimal values (e.g. `0.8`), and a value of `1` keeps the default. They're applied by `device.py`, so they have no effect in the simulator.

- `launcher.iconSizeScale`: scale of the launcher icons, between `0.25` and `4`. The default icon size is 39 dp (`35` pixels at 143 dpi), so it already follows the display's dpi. It doesn't depend on `lvgl.fontSize`: small displays with a font size below the derived one usually set a lower scale too. Users make the icons larger with a size above 100% in the Appearance app.
- `launcher.iconSpacingScale`: scale of the minimum spacing between the launcher icons, and between the icons and the edges of the grid, between `0` and `4`. The default spacing is `LV_DPX(2)` to `LV_DPX(16)`, depending on `lvgl.uiSpacing`.

```properties
launcher.iconSizeScale=0.8
launcher.iconSpacingScale=1.25
```

## ui

- `ui.systemBarsPortrait`: optional, the layouts of the system bars that portrait orientations (including square ones) can use: `any`, `split` or `side`. `any` lets the user choose in the Appearance settings. Defaults to `any`.
- `ui.systemBarsLandscape`: the same for landscape orientations. Defaults to `any`.

## touch

- `touch.calibrationSupported`: optional boolean that enables touch calibration, for touch screens that need it (e.g. resistive ones). Defaults to `false`.
- `touch.calibrationRequired`: optional boolean that makes the setup process start with the touch calibration. Only works together with `touch.calibrationSupported`. Defaults to `false`.

## cdn

- `cdn.warningMessage`: optional warning message for the device in the CDN (App Hub) metadata.
- `cdn.infoMessage`: optional info message for the device in the CDN (App Hub) metadata.

## sdkconfig

Any property that starts with `sdkconfig.` is copied directly into the `sdkconfig` file by `device.py`. What follows the prefix is written as it is, so it must be the full option name, starting with `CONFIG_` (for example `sdkconfig.CONFIG_LWIP_MAX_SOCKETS=4`). An option without that prefix is ignored by ESP-IDF.

For example, this `device.properties`:

```properties
sdkconfig.CONFIG_ESP_HOSTED_USE_MEMPOOL=n
```

becomes the following `sdkconfig`:

```properties
CONFIG_ESP_HOSTED_USE_MEMPOOL=n
```

### Window mode

Devices with a large display show apps in [floating windows](../user-guide/navigation.md#floating-windows). By default, this depends on the display:

| Display | Default |
|---|---|
| Smaller than 4" | One app at a time. The Appearance settings don't offer floating windows. |
| 4" to 5.5" | Floating windows, and apps open maximized |
| Larger than 5.5" | Floating windows, and apps open in a smaller window |

Displays with a slow refresh (`DISPLAY_CAPABILITY_SLOW_REFRESH`) or with fewer than 480 pixels on their shortest side are treated as smaller than 4", and so are devices without PSRAM.

These options in the "Tactility App" menu of `idf.py menuconfig` override it. Set one of each group:

- `CONFIG_TT_WINDOW_MODE_AUTO` (default), `CONFIG_TT_WINDOW_MODE_BASIC` or `CONFIG_TT_WINDOW_MODE_STACKED`. Basic shows one app at a time, and stacked has floating windows on any display.
- `CONFIG_TT_STACKED_WINDOWS_DEFAULT` (default), `CONFIG_TT_STACKED_WINDOWS_MAXIMIZED` or `CONFIG_TT_STACKED_WINDOWS_FLOATING`: how apps open. Only used with `CONFIG_TT_WINDOW_MODE_STACKED`. The default one depends on the size of the display, as in the table.

```properties
sdkconfig.CONFIG_TT_WINDOW_MODE_STACKED=y
sdkconfig.CONFIG_TT_STACKED_WINDOWS_MAXIMIZED=y
```

What the user picks in the Appearance settings goes before these defaults.

### Disabling the languages

Tactility has French, Dutch, Spanish and German translations built in, which take about 90 KiB of flash. A device with a small app partition can leave them out:

```properties
sdkconfig.CONFIG_TT_LANGUAGE_SELECTION=n
```

The firmware is then English only: no translations are embedded, the Language settings app isn't available, the setup has no language page and the language setting is not applied, so apps with translations of their own also stay English.
