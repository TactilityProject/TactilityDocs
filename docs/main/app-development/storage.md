# App Development - Storage and Settings

## Where files live

Tactility mounts its storage under a few paths:

| Path | Contents |
|---|---|
| `/data` | The internal data partition, on devices that keep their user data in internal flash |
| `/sdcard` | The SD card, when the device has one |

Each device stores its user data at one mount path, such as `/sdcard` or `/data` (its `storage.path` setting). Don't hardcode `/sdcard` or `/data`: use the path functions below, which pick the right one.

User data (settings, installed apps, app data) is kept in a `tactility/` folder on that storage, so it survives firmware updates.

## Your app's folders

`<app/paths.h>` gives each app two folders, based on its app id:

- **Assets:** the read-only files from your package's `assets/` folder. Don't write here: the folder is replaced when the app is updated.
  ```c
  app_paths_get_assets_path(APP_ID, "logo.png", path, sizeof(path));
  ```
- **User data:** a folder for anything your app writes: settings, save files, caches. It survives app updates.
  ```c
  app_paths_get_user_data_path(APP_ID, "save.dat", path, sizeof(path));
  ```

Both have a `_directory` variant that returns the folder itself. `app_paths_get_install_directory()` returns the folder that the package was installed in, which holds `manifest.properties`, `bin/` and `assets/`. It returns `ERROR_NOT_FOUND` for an app that isn't loaded from a path. The user data folder isn't created automatically: create it (and any missing parent folders) with `mkdir()` before writing, or use preferences, which create it for you.

Both functions return an `error_t`, e.g. `ERROR_NOT_FOUND` when the storage isn't available (an SD card that isn't inserted), or `ERROR_BUFFER_OVERFLOW` when the path doesn't fit in the buffer.

## Settings

For settings, use preferences (`<tactility/preferences.h>`): a key-value store that is saved as a `.properties` file.

```c
#include <tactility/preferences.h>

char path[256];
if (app_paths_get_user_data_path(APP_ID, "settings.properties", path, sizeof(path)) == ERROR_NONE) {
    Preferences* prefs = preferences_open(path);
    if (prefs != NULL) {
        bool sound = true;
        preferences_opt_bool(prefs, "sound", &sound); // keeps the default when the key is missing
        preferences_put_int32(prefs, "high_score", 1200);
        preferences_close(prefs); // writes the changes, if there are any
    }
}
```

- `preferences_open()` reads the file into memory, and creates the folder when needed.
- `preferences_opt_*()` read a value: they return `false` and leave the output unchanged when the key doesn't exist, so initialize it with a default first. `preferences_has_*()` checks whether a key exists.
- `preferences_put_*()` change values in memory, and `preferences_remove()` removes a key of any type. **They're only written to the file by `preferences_close()`.**
- Types: `bool`, `int32`, `int64` and strings. `preferences_opt_string()` returns an `error_t` instead of a `bool`: `ERROR_NOT_FOUND` when the key is missing.
- Preferences read and write a file. Use them from your app's own task, not on the LVGL thread (see [No file operations on the LVGL thread](ui.md#no-file-operations-on-the-lvgl-thread)).

For your own key-value files, `<tactility/properties_file.h>` reads and writes plain `.properties` files with string values. `properties_file_remove()` removes a key. `properties_file_close()` only writes when something changed. Check whether a file exists with `properties_file_exists()`, not `file_exists()`: it also restores a file whose save was interrupted by a reset. Line breaks in a value become spaces, as every entry is one line.

## Files

Apps can use the regular C and POSIX file functions: `fopen()`, `fread()`, `fwrite()`, `stat()`, `opendir()`, `readdir()`, `mkdir()`, `rename()`, `remove()`, `rmdir()`, etc. Each app instance has its own current directory (`chdir()`, `getcwd()`), so relative paths work like on a computer.

Keep in mind that:
- The internal partition and SD cards use FAT: file names aren't case-sensitive, and there are no symbolic links or file permissions.
- Writing to an existing file with `fopen(path, "w")` empties it first, so a reset or a full disk loses the old contents. Use `file_write_binary()` for files that matter, see [Replacing files safely](../kernel-concepts/filesystems.md#replacing-files-safely).
- Writing to flash is slow, and wears it out. Don't write files in a tight loop.
- An SD card can be removed at any time. Handle failing file operations gracefully.
- Don't do file operations on the LVGL thread: in LVGL event callbacks, in timers or while you build the widgets of your window. See [No file operations on the LVGL thread](ui.md#no-file-operations-on-the-lvgl-thread).

See [Filesystems](../kernel-concepts/filesystems.md) for how storage is mounted.
