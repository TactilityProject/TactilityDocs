# App Development - Input and Focus

Tactility devices have very different inputs: a touchscreen, a keyboard (with or without arrow keys), a trackball, an encoder wheel, or just a few buttons. Many have several. An app that only works with touch can't be used on half of the devices, so design for all of them.

## How input reaches your app

LVGL turns the input devices into two kinds of input:
- **Pointer:** touchscreens, and trackballs in pointer mode. They press whatever is under the finger or cursor.
- **Keys:** keyboards, encoders, buttons, and trackballs in the default mode. They act on the **focused** widget, and move the focus between widgets.

Interactive LVGL widgets (buttons, sliders, switches, text areas, etc.) join the default focus group when they're created. The keys move through them in the order they were created:
- **Up/down** (or an encoder's rotation): the previous/next widget.
- **Left/right:** changes the focused widget's value, e.g. a slider.
- **Enter** (or pressing the encoder or trackball): presses the focused widget.

So a UI made of standard widgets already works with keys. To make it work well:
- Create widgets in the order you want the focus to move through them.
- Don't rely on long presses or gestures as the only way to do something.
- Prefer widgets that can be operated with keys. For example, use a slider box (`lvgl_sliderbox_create()`) instead of a bare slider on devices without touch, as it has - and + buttons.

## Without a touchscreen

Check whether there's a pointer device:

```c
#include <lvgl/devices/indev.h>

if (!lvgl_indev_exists(LV_INDEV_TYPE_POINTER)) {
    // Focus the most useful widget, so the user doesn't have to step to it first
    lv_group_focus_obj(start_button);
}
```

The toolbar already focuses its close button on devices without touch. Whichever way the keys enter the toolbar (from below, from above or from the side), they land on the close button.

`lvgl_grid_navigation_focus_without_touch(container, child)` does the same for a widget of your own, and does nothing when there is a touchscreen. See [Custom headers](#custom-headers).

## Grids and rows

By default, up and down move to the previous and next widget, which is slow in a grid of items. Grid navigation lets the arrow keys move in two directions inside a container:

```c
#include <lvgl/grid_navigation.h>

lv_obj_t* grid = lv_obj_create(parent);
lv_obj_set_flex_flow(grid, LV_FLEX_FLOW_ROW_WRAP);
lvgl_grid_navigation_add(grid);
// Children created now or later are navigated with the arrow keys
```

- The container takes the place of its children in the focus group. The arrow keys move between the children by their position, and leave the container at its edges.
- Devices that can only step forward and backward (encoders, buttons) step through the children in order.
- `lvgl_grid_navigation_get_focused(grid)` returns the focused child.
- `lvgl_grid_navigation_remove(grid)` turns grid navigation off again: the children rejoin the focus group.
- `lvgl_grid_navigation_is_container(obj)` tells whether an object is a grid navigation container.
- `lvgl_focus_hide_key_selection(group)` hides the selection that keys made, e.g. when the touchscreen is used. The focus stays where it is, and the next key that moves the focus shows the selection again.
- `lvgl_grid_navigation_step(group, next)` moves the focus like an encoder does: entering a container forwards focuses its first child, and backwards its last child.

The app grid in the Launcher, the toolbar and the statusbar use it.

## Custom headers

An app that replaces the toolbar with its own header (a close button, tabs and actions in one row) must keep every part reachable with the arrow keys:

- A plain button ignores left and right. Put the close button in a container of its own and add grid navigation to it, like the tabs and the actions. Grid navigation can't be nested, so each part is a group of its own. Moving past the edge of a group moves the focus to the previous or next group.
- Select the close button when the app starts on a device without touch, as the toolbar does:

```c
lv_obj_t* close = lv_obj_create(header);
lv_obj_remove_style_all(close);
lv_obj_set_size(close, LV_SIZE_CONTENT, LV_SIZE_CONTENT);
lv_obj_set_flex_flow(close, LV_FLEX_FLOW_ROW);
lv_obj_t* close_button = lvgl_icon_button_create(close);
lvgl_grid_navigation_add(close);
lvgl_grid_navigation_focus_without_touch(close, close_button);
```

- Cards that only show information but don't fit on a small display need to be focusable, so the keys can scroll to them. Make them clickable and click-focusable, in a grid navigation container.
- With tabs, keep only the containers of the shown tab in the focus group, so hidden content can't take the focus. Remove the containers of hidden tabs from the group, e.g. with `lv_group_remove_obj()`.

## Text input

Text areas (`lv_textarea_create()`) automatically get the on-screen keyboard when the device has no hardware keyboard: it appears when the text area is focused. With a hardware keyboard, the user types directly into the focused text area.

## Reading keys directly

Most apps only need LVGL's events (`LV_EVENT_CLICKED`, `LV_EVENT_VALUE_CHANGED`, etc.). Apps that need raw key presses, like games, can handle `LV_EVENT_KEY` on a focused widget and read the key with `lv_event_get_key()`. Arrow keys arrive as `LV_KEY_UP`, `LV_KEY_DOWN`, `LV_KEY_LEFT` and `LV_KEY_RIGHT`, but up and down are only passed on as such inside a grid navigation container, in a text area, or while the group is in editing mode (`lv_group_set_editing(group, true)`). Elsewhere, they move the focus. In editing mode, the next and previous steps of an encoder also arrive as `LV_KEY_DOWN` and `LV_KEY_UP`, so a widget can let the user step through its own items.

## Multi-touch

Touchscreens that report several points give every finger its own LVGL input device (up to `LVGL_POINTER_MAX_SLOTS`, 5). Each finger presses, drags and clicks widgets like a single touch would, so ordinary widgets need nothing special.

Gestures that need all fingers at once, like pinch to zoom or a two-finger scroll, use `lvgl_pointer_get_touches()` from `<lvgl/devices/pointer.h>`. Call it in an event callback with the input device of the event:

```c
static void on_pressing(lv_event_t* event) {
    struct LvglPointerTouch touches[LVGL_POINTER_MAX_SLOTS];
    uint8_t count = lvgl_pointer_get_touches(lv_event_get_indev(event), touches, LVGL_POINTER_MAX_SLOTS);
    if (count >= 2) {
        // touches[i].point holds the display coordinates of each finger
    }
}

lv_obj_add_event_cb(obj, on_pressing, LV_EVENT_PRESSING, NULL);
```

- Every finger sends its own events. Work out the gesture from the points of all fingers, not from the event itself, or it's applied once per finger.
- `touches[i].slot` stays the same while a finger is down, so it identifies the finger.
- Use `lv_event_get_indev()`, not `lv_indev_active()`, to know which finger sent the event. `lvgl_pointer_get_slot_index()` returns its slot.
- `lvgl_pointer_get_touches()` returns 0 for a pointer that isn't a touchscreen, such as the simulator's mouse. Treat that as one finger at `lv_indev_get_point()`.
- Many touchscreens only report one finger. Keep a way to do the same with one finger or with keys (e.g. zoom buttons next to the pinch). To know whether there is multi-touch, look for an input device with `lvgl_pointer_get_slot_index(indev) >= 1`.

## Reading input devices directly

Full-screen apps like games can also read the touchscreen, keyboards and trackballs through their drivers, without LVGL. See [Input Devices](input-devices.md).

## Testing

The simulator has a mouse (as a touchscreen) and your computer's keyboard. To test without touch, navigate your app with only the arrow keys and Enter, and check that every action can be reached.
