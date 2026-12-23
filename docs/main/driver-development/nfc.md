# NFC

An NFC driver controls a reader chip for contactless tags, such as an NXP PN532 or an STMicroelectronics ST25R3916. Consumers like the NFC module use the same API for every reader: they turn the RF field on, detect a tag, and exchange frames with it.

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how [drivers](../kernel-concepts/driver.md), [devices](../kernel-concepts/device.md) and [modules](../kernel-concepts/module.md) work in general.

Existing drivers to use as a reference:
- `Drivers/pn532-module`: PN532 on I2C (ISO 14443A, FeliCa)
- `Drivers/st25r3916-module`: ST25R3916 on SPI and I2C (ISO 14443A, FeliCa, ISO 15693)

## The driver

An NFC driver is a `Driver` with `device_type = &NFC_TYPE` and an `api` that points to an `NfcApi` (`tactility/drivers/nfc.h`):

| Function | Purpose |
|---|---|
| `get_technologies(device, technologies)` | The technologies that the hardware supports, as a combination of `NfcTechnology` values |
| `set_field_enabled(device, enabled)` | Turn the RF field on or off. Save as much power as possible while it's off |
| `detect(device, technologies, tag)` | Look for a tag and select it |
| `transceive(device, tx_data, tx_length, rx_data, rx_capacity, rx_length, timeout_ms)` | Send a frame to the selected tag and receive its response |
| `type2_write_page(device, page, data)` | Write a page of an NFC Forum Type 2 tag |
| `mifare_authenticate(device, block, key_type, key)` | Optional: unlock a sector of a MIFARE Classic tag |

Leave `mifare_authenticate` `NULL` when neither the hardware nor the driver can encrypt frames for MIFARE Classic tags. `nfc_mifare_authenticate()` then returns `ERROR_NOT_SUPPORTED`.

## Detecting tags

- Return `ERROR_INVALID_STATE` while the field is off, and `ERROR_NOT_FOUND` when no tag answers.
- When the field can't be turned on again, treat it as off, so that `set_field_enabled()` turns it on. When turning it off fails, return the error and try again on the next call.
- A tag that was selected or halted before must be found again. Turn the field off for a few milliseconds before looking for tags, and wait until the tags are ready after it is on again: 5 ms for ISO 14443A and 20 ms for FeliCa.
- Complete the anticollision and selection, so `tag->uid` holds the full UID without cascade tags, in the order in which it is printed. For ISO 15693, that is the reverse of the order in which it is sent.
- Don't activate ISO 14443-4 (RATS). Tags stay at the ISO 14443-3 level.

## Exchanging frames

The driver adds the checksum to requests, and checks and removes the one of responses. The rest of the frame is up to the consumer: a FeliCa frame starts with its length, and an ISO 15693 frame starts with its flags.

Writes to Type 2 tags have a function of their own, because these tags confirm a write with 4 bits instead of a frame.

After `mifare_authenticate()` succeeded, `transceive()` encrypts the frames until the next `detect()`. Another sector can be authenticated without a `detect()` in between.

## Readers that can be connected

The M5Stack Unit NFC is an ST25R3916 for Grove ports. No board includes its driver by default. A board can support it with `Drivers/st25r3916-module` in its `module.yaml`, without a devicetree node: the module adds a device to every Grove port in I2C mode. It starts when the reader is connected and stops when it's disconnected.

## Threading

The calls block, and tasks can call them at the same time. Guard the chip with a mutex, and don't hold a bus lock while you wait for a tag.

## Checklist

- `device_type` is `&NFC_TYPE`.
- The field is off after the device starts, and when it stops.
- `detect()` finds a tag again that stays at the reader.
- `transceive()` returns `ERROR_BUFFER_OVERFLOW` when the response doesn't fit, `ERROR_TIMEOUT` when the tag doesn't answer and `ERROR_IO` when the response is damaged.
