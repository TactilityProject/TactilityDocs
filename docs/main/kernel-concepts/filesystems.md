# Filesystems

The kernel keeps a list of filesystems (`<tactility/filesystem/file_system.h>`): every storage that can hold files, like the internal flash partitions and SD cards. Drivers register them, and the rest of the system finds them by name or owner, and asks for their mount path.

## Registered filesystems

| Name | Path | Registered by |
|---|---|---|
| `data` | `/data` | The `esp32_flash_fatfs` driver: the internal data partition. The name is the node's `partition-label` |
| `sdcard` | `/sdcard` | SD card drivers (`esp32_sdspi`, `esp32_sdmmc`), when a card is mounted |
| The node's `mount-name` | The node's mount path | The `spi_nand` driver: SPI NAND flash |
| The mount path (`/usb...`) | `/usb...` | The USB host mass storage driver, when a USB drive is connected |

On the simulator, the POSIX platform registers folders on your computer instead: `data` (the `Data/data` folder of the repository) and `root` for your computer's `/`.

The system files (`Data/system/` in the repository) are no filesystem: they are embedded in the firmware.

The `esp32_flash_fatfs` driver (`espressif,esp32-flash-fatfs`) mounts a wear-levelled FAT partition of the internal flash. Its devicetree node sets `partition-label` (the partition in the partition table) and `mount-path`.

The internal partitions and SD cards use FAT. Files are accessed with the regular C and POSIX functions (`fopen()`, `stat()`, `opendir()`, etc.), through ESP-IDF's virtual filesystem.

## Partition layouts

A device names its partition layout with `hardware.partitionLayout` in `device.properties`: `app` (the default) has app partitions only, and `storage` adds an internal FAT `data` partition. The build creates an empty FAT image for every FAT partition of the table. Every FAT partition needs an `espressif,esp32-flash-fatfs` node in the devicetree, and the devicetree compiler fails when they don't match. `storage.path` doesn't influence the partition table. See [Partition table](../device-development/guide.md#partition-table).

## The data root

User data (settings, installed apps, app data) is stored on the device's root path: the mount path set by the device's `storage.path` property (e.g. `/sdcard` or `/data`), which is available as `CONFIG_TT_ROOT_PATH`. Use `<tactility/paths.h>` to find it instead of hardcoding a path:

- `paths_get_root_path()`: the root of the storage (e.g. `/sdcard`)
- `paths_is_root_mounted()`: whether the storage is currently mounted
- `paths_get_data_path()`: Tactility's folder on it (`<root>/tactility`), which survives OS updates
- `paths_get_temp_path()`: a folder for temporary files

The path functions don't check the storage: they return the path even when the SD card isn't inserted. Check `paths_is_root_mounted()` first when that matters. Boot shows a message when the storage isn't mounted.

Apps use `<app/paths.h>` instead, which gives each app its own folders (see [Storage and Settings](../app-development/storage.md)).

## Adding a filesystem

A driver that provides storage registers it with an API for mounting:

```c
static const struct FileSystemApi my_fs_api = {
    .mount = my_mount,
    .unmount = my_unmount,
    .is_mounted = my_is_mounted,
    .get_path = my_get_path,
    .get_usage = my_get_usage, // optional, may be NULL
};

struct FileSystem* fs = file_system_add("sdcard", &my_fs_api, my_data);
file_system_set_owner(fs, device);
```

- `file_system_set_owner()` links the filesystem to the device that provides it, so others can find the storage of a specific device.
- Mount and unmount with `file_system_mount()` and `file_system_unmount()`, not by calling your own functions. They emit `KERNEL_EVENT_FILE_SYSTEM_MOUNTED` and `KERNEL_EVENT_FILE_SYSTEM_UNMOUNTED`, which apps use to update what they show.
- Call `file_system_remove()` when the device stops, e.g. when an SD card is removed. Unmount it first.

## Finding filesystems

- `file_system_find_by_name("sdcard")` finds a filesystem by name.
- `file_system_for_each()` and `file_system_for_each_mounted()` visit all filesystems. Don't add or remove filesystems in the callback. Other tasks that do so wait until the visit ends, so keep it short.
- `file_system_get_path()` returns the mount path, and `file_system_is_mounted()` whether it's mounted.
- `file_system_get_name()` returns the name, and `file_system_get_owner()` the device that provides it.
- `file_system_get_usage()` returns the total and free bytes, when the filesystem supports it.
- `file_system_mount()` and `file_system_unmount()` mount and unmount it.

## File helpers

`<tactility/filesystem/fs.h>` has helpers for firmware code that works with absolute paths: `path_exists()`, `file_exists()`, `directory_exists()`, `file_read_binary()`, `directory_list()`, `directory_make()` (with parent folders), `file_copy()`, `file_move()`, `file_remove()`, `directory_remove()`, `directory_remove_tree()`, `file_touch()`, `path_tree_size()` and `path_normalize()`, which removes the `.` and `..` parts of a path.

`file_read_binary()` returns `ERROR_NOT_FOUND` only when the file doesn't exist. Any other error means that the file is there but can't be read. Don't create a new file then, as that destroys the existing one.

### Replacing files safely

`file_write_binary()` replaces the contents of a file, or creates it. The old contents stay in place until the new ones are written completely, so a full disk or a write error doesn't lose them. To write a large file in parts, write it under another name in the same directory and move it over the old one with `file_replace()`.

FAT can't replace a file in one step. After a reset at the wrong moment, the file is missing and its old contents have another name. These functions handle that:

- `file_replace_recover()` puts the old file back. Call it before you read a file that was written this way. It returns `ERROR_NOT_FOUND` when there is no file at all.
- `file_replace_recover_directory()` does the same for all files in a directory. Call it before you list them.
- `file_replace_remove()` deletes a file in such a way that it can't be restored.

Properties files and `Preferences` do all of this themselves.
