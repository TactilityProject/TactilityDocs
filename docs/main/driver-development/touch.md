# Touch

A touch driver connects a touch controller to Tactility. It reports the coordinates of the touched points, and the LVGL bridge in `lvgl-module` turns them into touch input for the UI.

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how [drivers](../kernel-concepts/driver.md), [devices](../kernel-concepts/device.md) and [modules](../kernel-concepts/module.md) work in general.

## The driver

A touch driver is a `Driver` with `device_type = &TOUCH_TYPE` and an `api` that points to a `TouchApi` (`tactility/drivers/touch.h`):

| Function | Purpose |
|---|---|
| `read_data(device, timeout)` | Reads the latest touch data from the controller into the driver's own state |
| `get_touched_points(device, x, y, strength, point_count, max_point_count)` | Returns the points that `read_data()` read: up to `max_point_count` coordinates, and `true` when anything is touched |
| `set_swap_xy()`, `set_mirror_x()`, `set_mirror_y()` and their getters | The orientation of the coordinates |
| `enter_sleep()`, `exit_sleep()` | Optional low-power mode. `NULL` when the controller has none |

Code outside the driver calls the matching `touch_*()` functions, such as `touch_read_data()` and `touch_get_touched_points()`.

```c
static const TouchApi gt911_touch_api = {
    .enter_sleep = gt911_enter_sleep,
    .exit_sleep = gt911_exit_sleep,
    .read_data = gt911_read_data,
    .get_touched_points = gt911_get_touched_points,
    .set_swap_xy = gt911_set_swap_xy,
    // ...
};

Driver gt911_driver = {
    .name = "gt911",
    .compatible = (const char*[]) { "goodix,gt911", nullptr },
    // ...
    .api = &gt911_touch_api,
    .device_type = &TOUCH_TYPE,
};
```

The LVGL bridge calls `read_data()` and then `get_touched_points()` on every input poll, on the LVGL task. Keep `read_data()` fast: a slow read makes the whole UI stutter. Multi-touch controllers can report several points: the strength array is optional and may be `NULL`. The LVGL bridge asks for up to 5 points and gives every finger its own LVGL input device, which makes gestures like pinch to zoom work (see [Input and Focus](../app-development/input.md#multi-touch)). The bridge follows each finger by its position, so the driver can report the points in any order.

## Coordinates and orientation

Report coordinates in the display's native orientation: `(0, 0)` is the display's top-left corner when it isn't rotated, and the maximum is the display's native resolution minus one.

Touch controllers often have a different orientation than the display they're mounted on. The devicetree describes how to correct that, with the usual properties of touch bindings:

```dts
touch0 {
    compatible = "goodix,gt911";
    reg = <0x5D>;
    x-max = <320>;
    y-max = <240>;
    swap-xy;
    mirror-y;
};
```

The driver applies `swap-xy`, `mirror-x` and `mirror-y` to the raw coordinates. Display rotation is handled by LVGL, so the driver doesn't need to know about it.

Some panels come with a GT911 that is configured with another resolution than the display, so touches are scaled wrongly. Set `scale-to-max` on the `goodix,gt911` node to scale the coordinates from the controller's resolution to `x-max` and `y-max`. The driver logs the controller's resolution when it starts.

## Calibration

Resistive touch screens (e.g. the XPT2046 on CYD boards) need a calibration: the raw values don't cover the full range, and differ per device. The LVGL bridge can apply a linear calibration per axis (`lvgl_pointer_set_calibration()`), which the Touch Calibration app measures and stores.

Enable it for a device with these [device properties](../device-development/device-properties.md):
- `touch.calibrationSupported=true` adds the Touch Calibration app.
- `touch.calibrationRequired=true` also runs it during the first setup.

## Slow displays

On displays with `DISPLAY_CAPABILITY_SLOW_REFRESH` (e.g. e-paper), the LVGL bridge sets a longer long-press time, so that taps aren't mistaken for long presses during slow display updates. It also turns off scroll momentum, because every step of it redraws the scrolled area. This applies to touch devices that start later as well.

## Checklist

- `device_type` is `&TOUCH_TYPE`, and the API's functions match the controller's capabilities (`NULL` for no sleep mode).
- `read_data()` is fast, and returns `ERROR_TIMEOUT` or another error when the controller doesn't respond.
- Coordinates are in the display's native orientation, after applying the devicetree's `swap-xy`/`mirror-*`.
- A controller on a shared SPI bus locks the bus (see [SPI Controller](spi-controller.md)).
