# Configuration

User data files are stored in a `tactility/` folder on the device's storage path, usually `/sdcard/tactility/` or `/data/tactility/`.

The `/data` partition is only used on devices that don't keep their data on an SD card. Devices that use an SD card must have one present when booting. 

## Boot

During the boot process, the system tries to load `/{user_data}/settings/boot.properties`. `{user_data}` resolves to the device's storage path (e.g. the SD card or internal storage), set by its `storage.path` property (see [Device Properties](../device-development/device-properties.md)). When the file is missing, or doesn't override a property, the system defaults are used.

Properties:
- `launcherAppId`: The application identifier for the launcher app. This parameter is optional. The default is `tactility.launcher`, which is also used when the app doesn't exist and in [safe mode](safe-mode.md).
- `autoStartAppId`: An optional application to start after the launcher is started. This parameter is optional. There is no default value.

### Boot logo

Place an image in `/{user_data}` to replace the Tactility logo on the boot screen. Tactility uses the first of these files that exists:

- `boot.svg`: an SVG image, scaled to fill about a ninth of the display. Text must be converted to paths (in Inkscape: **Path → Object to Path**), and embedded images aren't shown.
- `boot.png`: a PNG image, shown at its own size.
- `boot.jpg` or `boot.jpeg`: a baseline JPEG image, shown at its own size. Progressive JPEG images aren't supported.

The image is centered, and transparent pixels show the background. Pick a size that fits the display for a PNG or JPEG image, as it isn't scaled. A large image slows down the boot: a warning is logged when reading and showing it takes more than half a second. A file larger than 512 KiB, or one that doesn't fit in memory or can't be decoded, is skipped and the Tactility logo is shown instead. The logo of the USB mass storage mode isn't replaced.

## System

General system settings are stored in `system.properties` which is loaded from `/{user_data}/settings`

Location: `/{user_data}/settings/system.properties`

Properties:
- `language`: The locale that determines the language. The default is "en-US". Supported languages: en-US, en-GB, nl-NL, fr-FR, es-ES, de-DE, pl-PL, pt-BR, zh-CN, zh-TW, ja-JP and ko-KR. It can be changed in **Settings → Language** (see [Languages](#languages)).
- `timeFormat24h`: Determines the format of the time in the top bar. Supported values: "true" or "false". The default value is "true".
- `dateFormat`: Determines how dates are displayed (e.g. "MM/DD/YYYY" or "DD/MM/YYYY"). The default is "MM/DD/YYYY".

## Setup

The Setup app runs at the first boot. Each step has its own version: after an update that changed some of the steps, the Setup runs again with only those steps, and its welcome page says "Let's update some settings" instead of "It's time to set up". Steps that this device doesn't have, like the satellite time step without a GPS, never make it run. The steps that were done are saved in `/{user_data}/.setup_complete`, as a `step=version` line per step. A device that completed the Setup of an older firmware doesn't run it again. It starts with the settings that were saved before: the language, the time zone and the app location access are picked already, and the lists scroll to them. A language whose language pack isn't installed is shown with the texts that are built into the firmware, and its pack is downloaded in a step after the Wi-Fi step. When that download fails, the step shows the error and a **Retry** button. Going back to the Wi-Fi step and continuing tries the download again.

## Time zone

The time zone is set in the Setup app or in **Settings → Time & Date**. It's saved in `/{user_data}/settings/time.properties`:
- `tz_name`: the name of the time zone, e.g. `Europe/Amsterdam`.
- `tz_code`: its rules as a POSIX `TZ` string, e.g. `CET-1CEST,M3.5.0,M10.5.0/3`.
- `tz_version`: the version of the time zone database (tzdata) that the rules are from, e.g. `2026e`.
- `gps_sync_boot`: `true` or `false`, whether the time is set from the GPS at boot.

The firmware contains the time zone database. After an update with a newer version, the rules of the saved time zone are looked up again at boot, so changes like a country that stops changing its clocks are applied without picking the time zone again. A time zone that isn't in the database anymore is removed. Without a time zone, the time is UTC.

## Sound

**Settings → Sound** has a card for the microphone and one for the speaker, each with the device that is used, mute and volume. The switch next to the title of a card turns the microphone or the speaker on or off. The switch in the last card is **Switch to connected devices**.

- **Device**: **Automatic** picks a device that the hardware has. Pick another device to use it whenever it's connected. A device that you picked stays picked while it's disconnected, e.g. USB audio, and is shown as "(disconnected)". Until it's connected again, a device is picked automatically.
- **Switch to connected devices**: when this is on, a device that is connected after the device booted, like a USB headset, is used for playback and recording. Turn it off to keep the device that you picked.
- Volume and mute are saved for each device separately, also for devices that are disconnected.

The settings are in `/{user_data}/service/tactility.sound/settings.properties`:
- `switchToNewDevices`: `true` or `false`. The default is `true`.
- `input.default`, `output.default`: the name of the device that is used, or empty to pick one automatically.
- `input.enabled`, `output.enabled`: `true` or `false`.
- `device.<name>.input.volume`, `device.<name>.output.volume`: 0 to 100. The defaults are 90 for input and 50 for output.
- `device.<name>.input.muted`, `device.<name>.output.muted`: `true` or `false`.

## Languages

English is part of the firmware. Every other language is a **language pack**, which **Settings → Language** downloads when you pick the language. The download needs Wi-Fi.

- Simplified Chinese, Traditional Chinese, Japanese and Korean packs have a font of their own. They are only offered on devices with PSRAM that can change fonts. Their text is never smaller than 14 pixels, and large text uses the size of the regular text.
- A pack is made for one firmware build. After a firmware update with other translations, the installed pack keeps working: texts that are new show in English. A notification offers the new pack, downloads it when Wi-Fi connects, and asks to restart when it's installed. Its text is in your language. When the pack is missing completely, the system shows English until the new pack is installed.
- Without Wi-Fi, put the pack on an SD card as `languages/<locale>.tar`, e.g. `languages/ja-JP.tar`. It is used instead of a download when it's the pack of the firmware that the device runs. The packs are on the CDN, see [Releases](../os-development/releases.md#language-packs).
- The names of the built-in apps in the Launcher are translated too.
- Installed packs are in `/{user_data}/system/languages/` (the font and `pack.properties`) and `/{user_data}/system/translations/<domain>/<locale>.tlc` (the translations).

## Appearance

**Settings → Appearance** changes the theme, the colors, and how large the UI is:

- **Spacing**: the room between and inside widgets, from 0% (compact) to 100% (regular).
- **Size**: how large the controls are, from 0% (compact) to 150%. Above 100%, the icons in the launcher grow too. It doesn't change the text, which has its own size in the Fonts app.

Press the check mark at the top to apply the changes.

**Windows** is shown on devices with a large screen. It chooses between apps that fill the screen and [floating windows](navigation.md#floating-windows), and is applied right away. With floating windows, **Open apps** sets whether apps start maximized or in a smaller window, and **Background** picks the drawing behind the windows, or none. It uses the primary color of the theme, and shows through the system bar. The mono theme has no background.

## Fonts

**Settings → Appearance → Manage fonts** opens the Fonts app. It sets the font size and the regular and monospace fonts. The firmware contains the system fonts in the device's default size only: to use another size, download the system fonts in the Fonts app first. Fonts that you download or that are part of a language pack are listed there too, with a button that deletes them.

## Kernel

Settings → Kernel lists the kernel modules that came from installed app packages (see [Modules in a Package](../app-development/modules.md)), with their status under the name. The button next to a module starts or stops it. When a module can't be started or stopped, the reason shows in the status. A module that is in use by an app, or one that has a driver in use, can't be stopped.

Modules that are part of the firmware aren't listed.

## Wi-Fi

On ESP32 devices, Wi-Fi roams by itself: when the signal of the access point gets weak, it looks for a stronger access point with the same network name and switches to it.

When several saved networks are in range, it connects to the strongest one. When that fails, it tries the others first, and waits longer after every failure before it tries the same network again (up to 5 minutes, or 10 minutes when the password is wrong). It tries again right away after the settings of a network change or after Wi-Fi is turned off and on.

### Access point provisioning

Access point provisioning files can be placed in `/{user_data}/provisioning`. The folder is read at every boot (except in [safe mode](safe-mode.md)): each entry is imported into the Wi-Fi service's own settings, described below. A network that is saved already isn't imported again.

For each access point that you want to configure, create a unique file in that folder with the name `[name].ap.properties` where `[name]` can be any text you like.

The file content looks like this:

```properties
ssid=SomeWifiName
password=yourplaintextpassword
autoConnect=true
autoRemovePropertiesFile=false
```

Properties:

- `ssid`: The name of the access point
- `password`: The plain text password
- `channel`: Optional Wi-Fi channel to connect on (defaults to automatic channel selection)
- `autoConnect`: Whether Tactility should automatically connect to it when Wi-Fi is enabled (values "true" or "false")
- `autoRemovePropertiesFile`: Whether to automatically delete the file once this configuration has been successfully applied. This is a security feature.

### Wi-Fi settings

General Wi-Fi service settings (not a specific access point) are found in `/{user_data}/service/tactility.wifi/settings.properties`

Properties:

- `enableOnBoot`: turn on Wi-Fi service at boot (values "true" or "false")

### Access point settings

Once an access point has been provisioned (see above) or configured through the Wi-Fi app, its settings persist to `/{user_data}/service/tactility.wifi/ap-[ssid].properties`, where `[ssid]` is the network name in hexadecimal (e.g. `ap-486f6d65.properties` for `Home`). It has the properties `password`, `autoConnect` and `channel`, but the password is stored encrypted.

Don't create these files by hand: use [provisioning files](#access-point-provisioning) instead.

## USB host

The USB host setting is in `/{user_data}/settings/usbhost.properties`, see [USB Devices](usb-devices.md#turning-the-usb-host-on).

## Software updates

The settings of the update service are in `/{user_data}/service/tactility.firmwareupdate/settings.properties`. Change them in the Software app (see [Software Updates](software-updates.md)).

Properties:
- `releaseChannel`: the update channel: `stable`, `beta`, `develop` or `snapshot`. Without it, the channel of the installed firmware is used. A `channel` property of firmware before 0.8.0 is moved to `releaseChannel` with the new channel name.
- `lastCheck`: when the last check for updates happened, in seconds since 1970. It's only stored when the clock is synced.
