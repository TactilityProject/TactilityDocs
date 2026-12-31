# App Development - UI

Tactility uses [LVGL](https://lvgl.io/) (version 9) for its user interface. Apps create their UI in a window from the window manager (`lvgl-window-manager-module`). This page is about windows, threading, layout and the theme. See [UI Widgets](ui-widgets.md) for the widgets that you build the UI with.

## Windows

An app opens a window with `window_manager_open()`, and builds the widgets in its own `main()` loop (see [Writing an app with a window](fundamentals.md#writing-an-app-with-a-window) for a complete app). The window manager signals your event group when the window is shown or covered, starting with the first time that it's shown:

```c
WindowId window = 0;
// Without a window the app has no way to close, so it ends
bool should_close = window_manager_open(app_instance_id, &event_group, &window, NULL) != ERROR_NONE;

while (!should_close) {
    task_event_group_wait_any(&event_group, NULL, portMAX_DELAY);

    struct WindowContent content;
    if (window_manager_begin(window, &content)) {
        if (content.is_new) {
            create_widgets(content.root, ctx);
        }
        update_widgets(ctx);
        window_manager_end(window);
    }

    // Handle your other events
}

window_manager_close(window);
```

The window manager keeps a stack of windows, one per app instance. **Only the topmost window has widgets.** When another app opens on top of yours, your window's widgets are deleted. When that app closes, your window is empty and your app builds its widgets again.

- `window_manager_begin()` returns `false` while your window is covered or minimized. Then don't use your widgets and don't call `window_manager_end()`.
- `is_new` is `true` when the window is empty: the first time, and every time that it was covered or minimized. Build the UI from your app's current state, which you keep in your own context, not in the widgets.
- Between the two calls your widgets exist and the LVGL lock is held. Don't do file operations there.
- The widgets are built on your own task, so its stack must be large enough. Set `app.<index>.stack.depth` in the manifest if the default isn't.
- Don't call `window_manager_open()` or `window_manager_close()` with the LVGL lock held.
- Don't keep your `main()` task busy: the window stays empty until you build it. The display keeps its old contents for at most 200 ms.

### Minimizing windows

The user can minimize a window with its icon in the system bar. Your app doesn't have to handle that: it is the same as when the window is covered, but the window doesn't come back when the ones above it close.

`window_manager_minimize()` minimizes a window from code, and `window_manager_show()` puts a minimized or covered window on top. `window_manager_get_windows()` lists the windows of all apps. Don't call the first two with the LVGL lock held.

`window_manager_start_app()` opens an app like the launcher does: an app with `singleInstance=true` that is running gets its window on top, and any other app gets a new instance.

### Code outside of the loop that uses widgets

A timer, an event callback of a driver or another task must handle that the widgets can be deleted. The simplest way is to let it signal your event group, and to update the widgets in the loop.

Otherwise, stop the timer and clear the pointers when the widgets are deleted, with an `LV_EVENT_DELETE` callback on the root:

```c
static void on_widgets_deleted(lv_event_t* event) {
    struct Context* ctx = lv_event_get_user_data(event);
    lv_timer_delete(ctx->timer);
    ctx->timer = NULL;
    ctx->label = NULL;
}

static void create_widgets(lv_obj_t* parent, struct Context* ctx) {
    ctx->label = lv_label_create(parent);
    ctx->timer = lv_timer_create(on_tick, 100, ctx);
    lv_obj_add_event_cb(parent, on_widgets_deleted, LV_EVENT_DELETE, ctx);
}
```

The callback runs with the LVGL lock held. Don't call window manager functions there and don't take any other lock, as that can deadlock. Code that uses the pointers checks them with the LVGL lock held, and skips the update while they are `NULL`.

### Windows with a create_widgets callback

`window_manager_create()`, `window_manager_create_ext()` and `window_manager_remove()` are deprecated. Existing apps that use them keep working. With these functions, the window manager calls a `create_widgets(parent, user_data)` function to build the widgets, and optionally a `destroy_widgets(user_data)` function when they're deleted. These functions run on other tasks, such as that of the app whose window was removed: don't call window manager functions and don't take any lock in them.

To convert an app, open the window with `window_manager_open()`, call the `create_widgets` function yourself when `is_new` is set, add the `destroy_widgets` function as an `LV_EVENT_DELETE` callback on the root, and close the window with `window_manager_close()`.

## The LVGL lock

LVGL isn't thread-safe. LVGL event callbacks, and the code between `window_manager_begin()` and `window_manager_end()`, run with the LVGL lock already held. Other code that changes widgets must hold the lock:

```c
#include <lvgl/lvgl.h>

lvgl_lock();
lv_label_set_text(ctx->label, "Connected");
lvgl_unlock();
```

In C++, `tt::LvglLock` holds the lock until the end of its scope, also when the function returns early:

```cpp
#include <lvgl/LvglLock.hpp>

{
    tt::LvglLock lock;
    if (ctx->label != nullptr) {
        lv_label_set_text(ctx->label, "Connected");
    }
}
```

Use `lvgl_try_lock(timeout)`, with the timeout in ticks, when you'd rather skip an update than wait. It also returns `false` while LVGL isn't running, such as in standby. `lvgl_lock()` does lock then, but LVGL functions can't be called, so use `lvgl_try_lock()` in services and timers. Keep the lock short: the whole UI stops updating while you hold it.

Remember that the widgets might not exist at that moment (see [Windows](#windows)), so check your stored pointers inside the lock.

## No file operations on the LVGL thread

Code that runs on the LVGL thread must not do file operations: LVGL event callbacks, timers, and anything that runs while you hold the LVGL lock, such as the code between `window_manager_begin()` and `window_manager_end()`. That includes reading or writing settings, and calls that do it for you.

- A file read can block for a long time, especially on an SD card, and the whole UI freezes meanwhile.
- The stack of the LVGL thread can be in external RAM, which can't be used while flash is accessed.

Do the file work in your app's own task, keep the result in your context, and make the widgets only show what's there. In a callback, signal your task with an event group bit and let it do the work. The same goes for other calls that wait on a service.

## Layout and screen sizes

Tactility runs on displays from small ones (about 2", such as 170×320, and 384×168) to tablets (7" or larger, up to 1280×720), in portrait and landscape. Make your layout adapt to the screen instead of using fixed positions and sizes:
- Prefer a flat structure that positions widgets with `lv_obj_align_to()` over nested containers with flex or grid layouts (see below). Use percentages (`LV_PCT(100)`) for sizes.
- Use flex layouts for what they're good at: a collection of items of the same kind, such as a wrapping row of chips, or a list.
- Size things relative to the font size (e.g. `lvgl_get_text_font_height(FONT_SIZE_DEFAULT)`) instead of in pixels.
- Set margins and paddings in density-independent pixels with `LV_DPX()`, not in raw pixels.
- Use `lvgl_theme_get_spacing()` and `lvgl_theme_get_size()` (`<lvgl/theme.h>`) for custom paddings and sizes. They range from 0 (compact) to 100 (regular), and users set them in the Appearance app. The size can be up to 150, for controls that are larger than regular. `lvgl_theme_lerp(compact, regular, percent)` interpolates between the two values, and scales the regular value above 100.
- On round or rounded displays, use the [Insets](insets.md) API for content near the edges.

### Prefer `lv_obj_align_to()` over hierarchical layouts

Put the widgets of a screen directly in the window's parent, and position each one relative to the parent or to another widget with `lv_obj_align()` and `lv_obj_align_to()`, instead of wrapping groups of widgets in containers with a flex layout:

- **Easier to read:** the code says where each widget goes ("the label is below the icon"), and the screen has fewer widgets, because you don't need containers just to group and arrange things.
- **Faster to render:** a flatter tree means fewer objects for LVGL to lay out, style and draw, which matters on devices without much memory or processing power.
- **Easier to change for different screens:** moving a widget is a matter of changing one alignment. The same widgets can be arranged next to each other on a wide display and on top of each other on a narrow one, without rebuilding the tree.

```c
static void arrange_widgets(struct Context* ctx) {
    const int32_t gap = lvgl_theme_lerp(LV_DPX(4), LV_DPX(16), lvgl_theme_get_spacing());
    lv_obj_align(ctx->toolbar, LV_ALIGN_TOP_MID, 0, 0);
    lv_obj_align_to(ctx->icon, ctx->toolbar, LV_ALIGN_OUT_BOTTOM_LEFT, gap, gap);
    if (lv_obj_get_width(ctx->parent) > lv_obj_get_height(ctx->parent)) {
        // Wide display: the text is next to the icon
        lv_obj_align_to(ctx->text, ctx->icon, LV_ALIGN_OUT_RIGHT_MID, gap, 0);
    } else {
        // Narrow display: the text is below the icon
        lv_obj_align_to(ctx->text, ctx->icon, LV_ALIGN_OUT_BOTTOM_LEFT, 0, gap);
    }
}
```

Unlike a flex layout, an alignment is applied when you call it, and isn't updated when the widgets change. Call your arrange function again when something that it depends on changes, such as the size of the parent (`LV_EVENT_SIZE_CHANGED`, which also happens when the display rotates) or the text of a label that other widgets are aligned to. When widgets have `LV_SIZE_CONTENT` as a size, call `lv_obj_update_layout()` first, so the sizes that you align to are up to date.

Keep using a flex layout for a group of items that you add and remove, such as list items or chips. There, the layout does the work that you'd otherwise do yourself.

## System bars

The window manager shows the statusbar and a page bar around your window (`<lvgl_window_manager/system_bars.h>`). On wide displays the statusbar is a strip on the left and the page bar is at the bottom of that strip. Otherwise the statusbar is on top and the page bar is below your window. The user can align the system bars to the left (the default) or to the right in the Appearance settings. On the right, the strip is on the right and the page bar's buttons are mirrored. You don't have to handle any of this: the page bar follows the layout and the alignment by itself. `system_bars_get_layout()` and `system_bars_get_alignment()` tell you what is shown, e.g. to place a widget next to the strip. On displays with rounded corners the bars are made thicker, so that the app area stays clear of the corners (see [Insets](insets.md)).

The page bar can show two things for your app, and it only shows up while it has a button to show:

- **Page buttons:** a previous and a next button, for apps that have pages (a paged grid, for example). You show or hide both at once, and set what they do:

```c
static void on_previous(void* user_data) { /* go to the previous page */ }
static void on_next(void* user_data) { /* go to the next page */ }

static void create_widgets(lv_obj_t* parent, struct Context* ctx) {
    // ...
    system_bars_set_page_button_callbacks(on_previous, on_next, ctx);
    system_bars_set_page_buttons_visible(page_count > 1);
}
```

Call `system_bars_set_page_buttons_visible()` again when the number of pages changes.

A widget that sets the page buttons later, for example in an event callback, calls `system_bars_set_widget_page_buttons(widget, on_previous, on_next, visible)` instead. The callbacks get the widget as their argument. It changes the buttons of the window that the widget is in, also when another window has the focus.

- **Main action:** one icon button for the action that your app wants within reach, such as the launcher's button that switches between apps and settings. It's hidden until you set it. Call it again to change the icon, or pass `NULL` as the icon to hide it:

```c
system_bars_set_main_action(LVGL_ICON_SHARED_SETTINGS, on_main_action_pressed, ctx);
```

The page bar also has a **notifications button** that belongs to the system, not to your app. It stays across apps and windows. See [Notifications](notifications.md) to post notifications.

The callbacks run on the LVGL task, with the LVGL lock held. The window manager resets the page buttons and the main action when your window's widgets are deleted, so set them every time that you build the widgets. `system_bars_set_statusbar_visible()` hides the statusbar for a full screen app. Show it again when your widgets are destroyed.

## Several visible windows

The window manager can show several windows at once: in `WINDOW_MODE_STACKED`, all windows that aren't minimized have widgets, and the user moves, resizes and maximizes them. In `WINDOW_MODE_SINGLE` only the topmost window has widgets. Stacked is the default on most devices with a display of 4" or larger, where windows start maximized up to 5.5". The user can change both in **Settings → Appearance**. Make your app ready for it:

- Take sizes from the window (`content.root`), not from the display. The size of the window can change while it's shown.
- Create the toolbar with `window_manager_toolbar_create()`. It moves the window and has the button that maximizes it.
- The main action and the page buttons of the [system bars](#system-bars) are in the toolbar, before your own actions. They are set with the same functions. The button in the system bar opens the start menu instead.
- An app with a header of its own calls `window_manager_set_header(header, close_button)` after it created the header. It adds the same button after the close button and the page buttons at the end, and lets the header move the window.
- A window with neither gets a title bar with these buttons above `content.root`, and starts maximized. It suits games: the area has its final size before you build your widgets.
- When you compute a layout or allocate a buffer for the size of the window, do it again on `LV_EVENT_SIZE_CHANGED` of a widget that fills the window. Resizing sends it once, when the user lets go.
- Don't assume that your window is hidden because another app was opened.
- `window_manager_get_topmost_app()` returns the app that has the focus. Check it before you read keys from a keyboard device yourself.

## Dialogs

`<lvgl_window_manager/dialog.h>` shows a dialog over your own window, without starting another app. The dialog is a card on a dimmed backdrop. While it is shown it has its own focus group, so the keyboard and encoder can't reach your widgets, and a pointer can't reach them through the backdrop. Your window isn't buried, so your widgets and their pointers stay valid.

```c
static void on_result(int32_t button_index, void* user_data) {
    // Runs on the dialog's own task. WINDOW_DIALOG_DISMISSED when no button was pressed.
    struct Context* ctx = user_data;
    ctx->deleteConfirmed = button_index == 0;
    task_event_group_signal(ctx->event_group, ctx->dialog_bit);
}

const char* const buttons[] = { "Delete", "Cancel" };
window_manager_alert_dialog(app_instance_id, "Delete file", "This can't be undone.", buttons, 2, on_result, ctx);
```

- `window_manager_file_dialog()` picks files or folders, see [File dialog](#file-dialog).
- `window_manager_progress_dialog()` shows the progress of work that your app does, see [Progress dialog](#progress-dialog).
- `window_manager_emoji_dialog()` lets the user pick an emoji, e.g. for a chat message. The result function gets it as UTF-8, or `NULL` when the dialog was dismissed. The text font shows emoji through its emoji fallback font.
- `window_manager_alert_dialog()` shows a title, a message and buttons. `window_manager_input_dialog()` adds a text field and the buttons OK and Cancel. The result function gets `confirmed` and the text. Enter in the text field acts as OK. `window_manager_selection_dialog()` shows a list of items and gives the index of the selected one. With one item, nothing is shown and the result is that item. `window_manager_selection_dialog_with_icons()` also takes an icon per item (`LVGL_ICON_SHARED_*` from `<lvgl/icons/shared.h>`, or `NULL` for none).
- `window_manager_color_dialog()` lets the user pick a colour, see [Colour dialog](#colour-dialog).
- The calls don't block, so you can call them from any task and from LVGL callbacks. The texts are copied.
- Only one dialog is shown at a time, and your app needs a window that is topmost. Otherwise the call fails with `ERROR_RESOURCE_BUSY` or `ERROR_INVALID_STATE`.
- A dialog closes when a button is pressed, when the backdrop is clicked, when Escape is pressed, or when your window stops being topmost. The last three give `WINDOW_DIALOG_DISMISSED` (-1). `window_manager_dialog_dismiss()` closes it from code.
- Every dialog runs on a task of its own, and the result function runs on that task after the dialog is gone and the focus is back with your app. The LVGL lock isn't held, so the function can show another dialog or do slow work. It is usually simplest to store the result and signal your own event group, so your event loop continues.
- When your app closes its window while a dialog is shown, the dialog is closed. A result function that hasn't started isn't called anymore. One that is running makes `window_manager_close()` wait until it returns, so your state can be freed after `window_manager_close()`. Because of that, a result function must not call `window_manager_close()` for a window of its app, and your app must not hold a lock that the result function needs while it closes the window.

The built-in dialog apps ([System dialogs](fundamentals.md#system-dialogs)) are deprecated. They still work for apps that start them by id.

### Progress dialog

`window_manager_progress_dialog()` shows a title, a spinner, an optional progress bar and an optional cancel button below it, while your app does work such as a download:

```c
static void on_cancel(WindowProgressDialogId id, void* user_data) {
    // Runs on the dialog's own task, after the dialog is gone
    struct Context* ctx = user_data;
    if (id == ctx->progress_dialog) {
        task_event_group_signal(ctx->event_group, ctx->cancel_bit);
    }
}

WindowProgressDialogId id = 0;
window_manager_progress_dialog(app_instance_id, "Downloading...", "Cancel", on_cancel, ctx, &id);
window_manager_progress_dialog_set_progress(id, 40);      // percent, negative hides the bar
window_manager_progress_dialog_set_title(id, "Installing...");
window_manager_progress_dialog_close(id);                 // when the work is done
```

- Your app updates the dialog and closes it. Clicking the backdrop doesn't close it. Escape acts as the cancel button when there is one.
- The calls with the id do nothing once the dialog is gone, so a late update from a worker task is harmless.
- `on_cancel` gets the id of the dialog. A cancel can arrive after your app moved on to its next job: compare the id with the dialog of the current job, as above, so a late cancel doesn't stop the wrong job. Pass `NULL` as the label for a dialog without a cancel button.

### File dialog

`window_manager_file_dialog()` lets the user pick files or folders, or name a new file:

```c
static void on_file_picked(const char* const* paths, uint32_t path_count, void* user_data) {
    // Runs on the dialog's own task. path_count is 0 when the dialog was dismissed.
    // The paths are only valid during this call, so copy what you need.
    struct Context* ctx = user_data;
    snprintf(ctx->picked_path, sizeof(ctx->picked_path), "%s", path_count > 0 ? paths[0] : "");
    task_event_group_signal(ctx->event_group, ctx->file_bit);
}

static const char* const extensions[] = { "txt", "md" };
const struct WindowFileDialogOptions options = {
    .flags = WINDOW_FILE_DIALOG_NEW_FILE,
    .path = directory,
    .name = "notes.txt",
    .extensions = extensions,
    .extension_count = 2,
};
window_manager_file_dialog(app_instance_id, &options, on_file_picked, ctx);
```

Pass `NULL` as the options to pick one existing file, starting at the root of the data. The options and their strings are copied.

| Field | Meaning |
|---|---|
| `flags` | A combination of the flags below, or 0 to pick one existing file. |
| `path` | The folder that is shown first, or `NULL` for the root of the data. |
| `name` | The text that the name field starts with, or `NULL`. Only used with `WINDOW_FILE_DIALOG_NEW_FILE`. |
| `extensions`, `extension_count` | Only allow files with these extensions. The leading dot is optional and the match ignores case. 0 allows every file. Folders are always shown, so the user can navigate. A name that the user types needs one of the extensions too. |

| Flag | Effect |
|---|---|
| `WINDOW_FILE_DIALOG_NEW_FILE` | Adds a name field, to pick a path that doesn't exist yet (for "save as"). |
| `WINDOW_FILE_DIALOG_FOLDER` | Allows picking the folder that is shown. With a name field, leave it empty to pick the folder. |
| `WINDOW_FILE_DIALOG_NO_FILES` | Doesn't allow picking files. With `WINDOW_FILE_DIALOG_FOLDER` this makes a folder picker. |
| `WINDOW_FILE_DIALOG_MULTIPLE` | Allows picking more than one file. The selection is kept while navigating between folders. |

- The dialog doesn't ask before an existing file is picked with `WINDOW_FILE_DIALOG_NEW_FILE`. Ask the user yourself before you overwrite it.
- A selection that isn't allowed, e.g. a file that doesn't exist, is shown as an error in the dialog, which stays open.
- On small displays the dialog fills the area of your app. While it is shown, it uses the page buttons of the [system bars](#system-bars), and hides the main action. Yours are restored when it closes.
- Your result function runs after the dialog is gone, and another dialog can be shown before your task handled the result. When your app keeps state that belongs to a request, such as whether it is opening or saving, don't start another request until the result was used.

### Colour dialog

`window_manager_color_dialog()` lets the user pick a colour from a palette, with hue, saturation and brightness, or as RGB hex text:

```c
static void on_color_picked(WindowColorDialogResult result, uint32_t color, void* user_data) {
    // Runs on the dialog's own task, after the dialog is gone
    struct Context* ctx = user_data;
    if (result == WINDOW_COLOR_DIALOG_PICKED) {
        ctx->color = color; // 0xRRGGBB
        task_event_group_signal(ctx->event_group, ctx->color_bit);
    }
}

const struct WindowColorDialogOptions options = {
    .title = "Accent colour",
    .color = 0x2196F3,
    .show_default_button = false,
};
window_manager_color_dialog(app_instance_id, &options, on_color_picked, ctx);
```

- The result is `WINDOW_COLOR_DIALOG_PICKED` (OK), `WINDOW_COLOR_DIALOG_DISMISSED`, or `WINDOW_COLOR_DIALOG_DEFAULT`. The colour is only valid for `WINDOW_COLOR_DIALOG_PICKED`.
- `show_default_button` adds a Default button, e.g. to go back to the colour of the theme.

## Fonts and icons

Tactility has three text sizes and several icon fonts, all scaled from the device's default font size (`<lvgl/fonts.h>`):

```c
lv_obj_set_style_text_font(label, lvgl_get_text_font(FONT_SIZE_LARGE), LV_STATE_DEFAULT);
```

- Text: `FONT_SIZE_SMALL`, `FONT_SIZE_DEFAULT` and `FONT_SIZE_LARGE`.
- Icons: [Material Symbols](https://fonts.google.com/icons), with defines in `<lvgl/icons/shared.h>` (e.g. `LVGL_ICON_SHARED_SETTINGS`). Use them as label text with `lvgl_get_shared_icon_default_font()` or `lvgl_get_shared_icon_large_font()`.

Only the icons that Tactility uses are included. See [Icons and Fonts](../os-development/icons-and-fonts.md) for how to add one.

## Theme

The theme styles all widgets. Users can switch between light and dark mode and choose the colors in the Appearance settings, and monochrome displays use a monochrome theme.

To look right in all of them:
- Don't hardcode colors. Use the theme's styling, or take colors from the theme with `lv_theme_get_color_primary(obj)` and `lv_theme_get_color_secondary(obj)`. They give the tones for the current light or dark mode.
- Don't use the colors of `lvgl_theme_get_settings()` for text or icons. They are the seed colors that the user chose, and don't have enough contrast.
- Check `lvgl_theme_is_mono()` (`<lvgl/theme.h>`) before using colors that only make sense on a color display.
- The theme draws the selection outline of everything that can be selected, with one width: 2 dp, or 1 dp when the UI size is below 40. Let the theme do it, for example by using a card or an icon button for something that can be selected.

## Input

Not every device has a touchscreen: some have a keyboard, a trackball, an encoder wheel or a few buttons. See [Input and Focus](input.md) to make your app work with all of them.
