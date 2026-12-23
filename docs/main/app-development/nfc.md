# App Development - NFC

Apps read and write NFC tags with an NFC reader, a device of type `NFC_TYPE` (`<tactility/drivers/nfc.h>`). The NFC module (`nfc-module`) reads and writes the content of the tags: NDEF messages with text, links and Wi-Fi networks, which phones understand too.

The NFC Tool app in [TactilityApps](https://github.com/TactilityProject/TactilityApps) uses everything on this page.

## Using the NFC module

The NFC module is part of the SDK, but apps don't use it by default. Add it to `main/CMakeLists.txt`:

```cmake
tactility_component_register(SRCS ${SOURCE_FILES} REQUIRES nfc-module)
```

## Reading a tag

Find the reader, turn its field on and look for a tag. Every call blocks, up to a few hundred milliseconds, so do it on your app's own task and not on the LVGL thread:

```c
#include <nfc/ndef.h>
#include <nfc/tag.h>
#include <tactility/device.h>

struct Device* reader = NULL;
if (device_get_first_active_by_type(&NFC_TYPE, &reader) != ERROR_NONE) {
    return; // This device has no NFC reader
}

nfc_set_field_enabled(reader, true);
struct NfcTag tag;
if (nfc_detect(reader, NFC_TECHNOLOGY_ISO14443A | NFC_TECHNOLOGY_ISO15693, &tag) == ERROR_NONE) {
    size_t length = 0;
    // message is a buffer of NFC_TAG_NDEF_MAX_LENGTH bytes
    if (nfc_tag_read_ndef(reader, &tag, message, NFC_TAG_NDEF_MAX_LENGTH, &length) == ERROR_NONE) {
        struct NdefRecord record;
        size_t offset = 0;
        while (ndef_read_record(message, length, &offset, &record) == ERROR_NONE) {
            char uri[256];
            if (record.kind == NDEF_RECORD_URI && ndef_get_uri(&record, uri, sizeof(uri)) == ERROR_NONE) {
                printf("%s\n", uri);
            }
        }
    }
}
nfc_set_field_enabled(reader, false);
device_put(reader);
```

- `nfc_detect()` looks for a tag once, and returns `ERROR_NOT_FOUND` when there is none. Call it again to keep looking, with a pause in between.
- Turn the field off when you don't look for a tag, as it uses a lot of power.
- `nfc_tag_get_info()` tells what kind of tag it is, whether it can be written and how much fits on it.
- Technologies that the reader doesn't support are skipped. `nfc_get_technologies()` tells which ones it supports.

## Writing a tag

Create a message, then write it to a tag that was detected. It replaces the message that is on the tag:

```c
size_t length = 0;
if (ndef_create_uri("https://tactilityproject.org", message, NFC_TAG_NDEF_MAX_LENGTH, &length) == ERROR_NONE) {
    error_t error = nfc_tag_write_ndef(reader, &tag, message, length);
}
```

- `ndef_create_text()`, `ndef_create_uri()` and `ndef_create_wifi()` create the content. `ndef_create_empty()` creates the message of an erased tag.
- `nfc_tag_write_ndef()` returns `ERROR_NOT_ALLOWED` for a read-only tag and `ERROR_BUFFER_OVERFLOW` when the message doesn't fit.
- When a write fails, for example because the tag was taken away, the tag has the old message, an empty one or the new one, but never a part of a message.
- Tags that reserve bytes in the middle of their data aren't supported: `nfc_tag_get_info()` reports `supports_ndef` as `false`, and reading or writing returns `ERROR_NOT_SUPPORTED`.

## Reading MIFARE Classic tags

MIFARE Classic tags protect each sector with two keys. `nfc_mifare_read_sector()` (`<nfc/mifare.h>`) reads a sector with the well-known keys, such as the factory setting:

```c
uint8_t count = nfc_mifare_get_sector_count(&tag); // 0 for other tags
for (uint8_t i = 0; i < count; i++) {
    struct NfcMifareSector sector;
    if (nfc_mifare_read_sector(reader, &tag, i, &sector) == ERROR_NONE) {
        // sector.data[n] is valid when bit n of sector.blocks_read is set
    }
}
```

- It returns `ERROR_NOT_ALLOWED` for a sector with other keys. Trying all keys takes up to a second.
- For a key of your own, use `nfc_mifare_authenticate()` and read the blocks with `nfc_transceive()`.

## Readers that can be connected

On boards that support it, a reader on a Grove port can appear and disappear while your app runs. When `device_is_ready(reader)` returns false, release the reader with `device_put()` and look for one again.

## Supported tags

| Tags                                          | Identify | Read and write messages |
|-----------------------------------------------|----------|-------------------------|
| NFC Forum Type 2 (NTAG21x, MIFARE Ultralight) | Yes      | Yes |
| NFC Forum Type 5 (ISO 15693)                  | Yes      | Yes, when the reader supports ISO 15693 |
| MIFARE Classic                                | Yes      | No, only the raw data of sectors |
| FeliCa, ISO 14443-4                           | Yes      | No  |

For other data on a tag, exchange frames with it by calling `nfc_transceive()`.
