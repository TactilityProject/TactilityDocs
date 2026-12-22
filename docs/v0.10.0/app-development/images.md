# App Development - Images

Apps can decode JPEG, PNG and SVG images. Decode them in the app's own task, not on the LVGL thread: decoding reads files and can take a while (see [UI](ui.md)).

## JPEG

The JPEG module (`<jpeg/jpeg.h>`) decodes baseline JPEG images. Progressive images are not supported: their decoding returns `ERROR_NOT_SUPPORTED`.

On chips with a hardware JPEG decoder (ESP32-P4), the full image decode uses it. Other chips use [TJpgDec](https://elm-chan.org/fsw/tjpgd/), a small software decoder that also runs in the simulator.

The JPEG module is part of the SDK, but apps don't use it by default. Add it to `main/CMakeLists.txt`:

```cmake
tactility_component_register(SRCS ${SOURCE_FILES} REQUIRES jpeg-module)
```

### Reading the size

`jpeg_get_file_info()` reads the headers only, so it's quick. Use it to pick a scale before decoding, and to tell progressive images apart:

```c
#include <jpeg/jpeg.h>

struct JpegInfo info;
if (jpeg_get_file_info("/sdcard/photo.jpg", &info) == ERROR_NONE) {
    printf("%d x %d, %s\n", info.width, info.height, info.progressive ? "progressive" : "baseline");
}
```

`jpeg_get_info()` does the same for an image in memory.

### Decoding a whole image

`jpeg_decode_file()` and `jpeg_decode()` decode the image into a `PixelBuffer` (`<graphics/pixel_buffer.h>`). The buffer prefers PSRAM. Release it with `pixel_buffer_free()`.

```c
struct JpegDecodeConfig config = {
    .format = DISPLAY_COLOR_FORMAT_RGB565,
    .scale = JPEG_SCALE_1_2,
};
struct PixelBuffer* pixels = NULL;
error_t error = jpeg_decode_file("/sdcard/photo.jpg", &config, &pixels);
if (error == ERROR_NONE) {
    int width = pixel_buffer_get_width(pixels);
    int height = pixel_buffer_get_height(pixels);
    // ...
    pixel_buffer_free(pixels);
}
```

- **format:** any `DisplayColorFormat` except `DISPLAY_COLOR_FORMAT_MONOCHROME`, e.g. RGB565 for the display, RGB888 or GRAYSCALE8.
- **scale:** `JPEG_SCALE_1_1`, `1_2`, `1_4` or `1_8`. The scaling happens while decoding, so a smaller scale needs less memory and less time. The size is rounded down: a 37 × 23 image at 1/2 is 18 × 11. Use it to decode a large photo at about the size of the display. A 1920 × 1080 image at 1/4 is 480 × 270, which takes 259 kB as RGB565 instead of 4 MB.
- **Stride:** rows can be longer than the width, so use `pixel_buffer_get_stride_bytes()` or `pixel_buffer_get_row()` to find a row.

The file variant streams the file through the software decoder, so the file itself isn't loaded into memory. The hardware decoder needs the whole file and decodes only at 1:1. At other scales, the software decoder is used.

### Decoding in blocks

`jpeg_decode_file_blocks()` and `jpeg_decode_blocks()` decode the image in blocks of at most 16 × 16 pixels, from left to right and top to bottom, using a few kB of memory. Use them to draw an image that doesn't fit in memory, or to process it without keeping it.

```c
static bool on_block(const struct JpegBlock* block, void* context) {
    // block->pixels has block->width x block->height pixels at (block->x, block->y),
    // with block->stride_bytes per row. It is only valid during this call.
    return true; // false stops decoding
}

jpeg_decode_file_blocks("/sdcard/photo.jpg", &config, on_block, NULL);
```

When the callback returns `false`, decoding stops and the function returns `ERROR_INVALID_STATE`. Block decoding always uses the software decoder.

### Errors

| Error | Meaning |
|---|---|
| `ERROR_NOT_FOUND` | The file can't be opened |
| `ERROR_NOT_SUPPORTED` | A progressive (or other non-baseline) image, or an unsupported format |
| `ERROR_INVALID_ARGUMENT` | The data isn't a valid JPEG image, or the scaled size is 0 |
| `ERROR_OUT_OF_MEMORY` | The output buffer couldn't be allocated. Try a smaller scale |
| `ERROR_INVALID_STATE` | The block callback stopped decoding |

### Showing it with LVGL

Wrap the decoded RGB565 pixels in an LVGL draw buffer, without copying them, and show it with an image widget. Do the decoding in the app's task, then set the image with the LVGL lock held:

```c
lv_draw_buf_t draw_buf;
uint32_t stride = pixel_buffer_get_stride_bytes(pixels);
uint32_t height = pixel_buffer_get_height(pixels);
lv_draw_buf_init(&draw_buf, pixel_buffer_get_width(pixels), height, LV_COLOR_FORMAT_RGB565,
                 stride, pixel_buffer_get_data(pixels), stride * height);

lvgl_lock();
lv_image_set_src(image, &draw_buf);
lvgl_unlock();
```

`draw_buf` and the pixels must stay valid while the widget shows them. Before you free them, set another source (or `NULL`) on the widget and call `lv_image_cache_drop(&draw_buf)` with the LVGL lock held.

LVGL can also open JPEG files itself (`lv_image_set_src(image, "A:/sdcard/photo.jpg")`), like PNG files. That reads and decodes the file on the LVGL thread, which blocks the UI, so only use it for small images.

## PNG

The lodepng module (`<lodepng/lodepng.h>`, `REQUIRES lodepng-module`) decodes PNG images. `lodepng_decode32_file()` gives RGBA pixels. LVGL's `LV_COLOR_FORMAT_ARGB8888` stores them as B, G, R, A in memory, so swap the red and blue bytes before you wrap them in a draw buffer. Free the pixels with `lodepng_free()`.

A PNG is always decoded at full size, and needs more memory while it loads than the result takes. Large images (e.g. 1920 × 1080) don't fit on devices with 8 MB of PSRAM. Use JPEG for photos.

## SVG

`lvgl-module` rasterizes SVG images (`<lvgl/svg.h>`, `REQUIRES lvgl-module`) into ARGB8888 draw buffers. Free them with `lv_draw_buf_destroy()`. The functions that take a path read a file, so don't call them on the LVGL thread.

- `lvgl_svg_rasterize_file_fit()` keeps the aspect ratio of the document and makes the image as large as fits in the given size. It returns an `error_t` (`ERROR_OUT_OF_MEMORY` when the image doesn't fit in memory, so you can try a smaller size) and fills a `LvglSvgFitResult` with the buffer, the size of the document and the scale.
- `lvgl_svg_rasterize_file()` and `lvgl_svg_rasterize_data()` make a square image, with the document centred in it. They are made for icons.
- `lvgl_svg_rasterize_variants()` and `lvgl_svg_rasterize_file_variants()` rasterize the colour or the mono variant of an icon, and use the other one when the preferred one can't be parsed. `out_is_mono` tells whether the mono variant was used, so you can tint it with the theme colour.
- `lvgl_svg_rasterize_rgba()` returns plain RGBA pixels (free them with `free()`) and doesn't use LVGL. A callback picks the size of the image from the size of the document.
- `lvgl_svg_round_corners()` rounds the corners of a draw buffer, and `lvgl_svg_desaturate()` turns it into shades of grey.

The renderer supports the basics: paths, shapes, solid colours and gradients. Text is not rendered. See [Icons](icons.md#svg-format).
