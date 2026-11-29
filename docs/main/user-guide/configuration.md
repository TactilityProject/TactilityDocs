# Configuration

User data files are stored in a `tactility/` folder on the device's storage path, usually `/sdcard/tactility/` or `/data/tactility/`.

The `/data` partition is only used on devices that don't keep their data on an SD card. Devices that use an SD card must have one present when booting. 

## Boot

During the boot process, the system tries to load `/{user_data}/settings/boot.properties`. `{user_data}` resolves to the device's storage path (e.g. the SD card or internal storage), set by its `storage.path` property (see [Device Properties](../device-development/device-properties.md)). When the file is missing, or doesn't override a property, the system defaults are used.

Properties:
- `launcherAppId`: The application identifier for the launcher app. This parameter is required. The default is "Launcher".
- `autoStartAppId`: An optional application to start after the launcher is started. This parameter is optional. There is no default value.

## System

General system settings are stored in `system.properties` which is loaded from `/{user_data}/settings`

Location: `/{user_data}/settings/system.properties`

Properties:
- `language`: The locale that determines the language. The default is "en-US". Supported languages: en-US, en-GB, nl-NL, fr-FR, es-ES, de-DE, zh-CN, zh-TW, ja-JP and ko-KR. It can be changed in **Settings → Language** (see [Languages](#languages)).
- `timeFormat24h`: Determines the format of the time in the top bar. Supported values: "true" or "false". The default value is "true".
- `dateFormat`: Determines how dates are displayed (e.g. "MM/DD/YYYY" or "DD/MM/YYYY").

## Setup

The Setup app runs at the first boot. It runs again after an update that changed it, also when Tactility was updated from an older version. It starts with the settings that were saved before: the language, the time zone and the app location access are picked already, and the lists scroll to them. A language whose language pack isn't installed is shown with the texts that are built into the firmware, and its pack is downloaded in a step after the Wi-Fi step. When that download fails, the step shows the error and a **Retry** button. Going back to the Wi-Fi step and continuing tries the download again.

## Languages

English is part of the firmware. Every other language is a **language pack**, which **Settings → Language** downloads when you pick the language. The download needs Wi-Fi.

- Simplified Chinese, Traditional Chinese, Japanese and Korean packs have a font of their own. They are only offered on devices with PSRAM that can change fonts. Their text is never smaller than 14 pixels, and large text uses the size of the regular text.
- A pack is made for one firmware build. After a firmware update with other translations, the installed pack keeps working: texts that are new show in English. A notification offers the new pack, downloads it when Wi-Fi connects, and asks to restart when it's installed. Its text is in your language. When the pack is missing completely, the system shows English until the new pack is installed.
- Without Wi-Fi, put the pack on an SD card as `languages/<locale>.tar`, e.g. `languages/ja-JP.tar`. It is used instead of a download when it's the pack of the firmware that the device runs. The packs are on the CDN, see [Releases](../os-development/releases.md#language-packs).
- Installed packs are in `/{user_data}/system/languages/` (the font and `pack.properties`) and `/{user_data}/system/translations/<domain>/<locale>.tlc` (the translations).

## Fonts

**Settings → Appearance → Manage fonts** opens the Fonts app. It sets the font size and the regular and monospace fonts. The firmware contains the system fonts in the device's default size only: to use another size, download the system fonts in the Fonts app first. Fonts that you download or that are part of a language pack are listed there too, with a button that deletes them.

## Kernel

Settings → Kernel lists the kernel modules that came from installed app packages (see [Modules in a Package](../app-development/modules.md)), with their status under the name. The button next to a module starts or stops it. When a module can't be started or stopped, the reason shows in the status. A module that is in use by an app, or one that has a driver in use, can't be stopped.

Modules that are part of the firmware aren't listed.

## Wi-Fi

## Wi-Fi Access Point Provisioning

Access point provisioning files can be placed in `/{user_data}/provisioning`. This location is only read once: on first boot (or whenever a matching properties file is found), each entry is imported into the Wi-Fi service's own settings, described below.

For each access point that you want to configure, create a unique file in the root of the SD card with the name `[name].ap.properties` where `[name]` can be any text you like.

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
- `autoRemovePropertiesFile`: Whether to automatically delete the files from SD card once this configuration has been successfully applied. This is a security feature.

## Wi-Fi Settings

General Wi-Fi service settings (not a specific access point) are found in `/{user_data}/service/wifi/settings.properties`

Properties:

- `enableOnBoot`: turn on Wi-Fi service at boot (values "true" or "false")

## Wi-Fi Access Point Settings

Once an access point has been provisioned (see above) or configured through the Wi-Fi app, its settings persist to `/{user_data}/service/wifi/[ssid].ap.properties`, using the same properties as the provisioning file format.

## Software updates

The settings of the update service are in `/{user_data}/service/tactility.firmwareupdate/settings.properties`. Change them in the Software app (see [Software Updates](software-updates.md)).

Properties:
- `channel`: the update channel: `stable` (shown as Main), `unstable` (shown as Beta) or `develop`. Without it, the channel of the installed firmware is used.
- `lastCheck`: when the last check for updates happened, in seconds since 1970. It's only stored when the clock is synced.
