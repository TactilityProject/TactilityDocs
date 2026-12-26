# Hardware Considerations

## SOC

The supported targets are the ESP32, ESP32-S3, ESP32-S31 and ESP32-P4. The ESP32-S3 and ESP32-P4 are the most actively tested. The ESP32-S3 performs much better than the ESP32 and is the preferred target.
Other Espressif SOCs aren't supported: Tactility has no devicetree include for their MCU (see [Guide](guide.md#devicetree)).

## Memory

A device must have external memory (PSRAM/SPIRAM). Devices without it don't have enough memory for features such as Wi-Fi and the App Hub, so they are not accepted.

## Flash

A device with an SOC of the ESP32 family must have at least 8 MB of flash. New devices with less are not accepted, as they don't have enough room for the firmware to grow.

## Display

A display is optional.

The UI is made for displays from about 2" (170x320, or 384x168 on the shortest side) to tablets of 7" or larger (up to 1280x720), in portrait and landscape.

Larger resolutions need more time to render. On SPI panels, the time to send the pixels also grows with the resolution.

Avoid software manipulation of pixels, as it costs time for every redraw. For example, a panel that takes its 16-bit pixels in big endian order (`DISPLAY_COLOR_FORMAT_RGB565_SWAPPED`) makes the LVGL bridge swap the bytes of every flushed area in software.

Displays without their own frame memory (MIPI-DSI and parallel RGB panels) are refreshed from a frame buffer in PSRAM all the time. Writing to flash (installing an update, saving to NVS) turns the cache off for a moment, which makes such a display flicker. With enough PSRAM, run the firmware from PSRAM, so flash writes don't need to turn the cache off:

```properties
sdkconfig.CONFIG_SPIRAM_XIP_FROM_PSRAM=y
```

It uses PSRAM for the size of the firmware (about 5.5 MB).

## Input

There are various types of input devices: touchscreens, encoders and keyboards.

A device with a display should have a touchscreen or another reasonable way to navigate the UI, such as a keyboard, or an encoder with buttons.

Note that when an input driver is not well implemented, it might degrade performance as it
might stall the render thread.

