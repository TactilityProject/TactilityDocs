# Image Viewer

The image viewer opens when you tap an image in [Files](files.md). It shows PNG, JPEG (`.jpg`, `.jpeg`) and SVG files.

## Viewing

The image fills the screen and is made smaller to fit. A small image isn't made larger.

- **The top bar** shows the file name, its place in the folder ("3 of 12") and buttons to close the viewer and to show the details.
- **The zoom bar** at the bottom has **-** and **+** buttons. The button between them shows the zoom level, or **Fit**. Press it to fit the image again.
- On a touchscreen, the bars hide after a few seconds. **Tap** the image to show or hide them.

## Zooming and moving

- **Pinch** with two fingers to zoom, on touchscreens that support more than one finger.
- **Double tap** to zoom in on that spot, and double tap again to fit the image.
- **Drag** to move around in a zoomed image. A small map in the corner shows which part you see.

You can zoom in up to 8 times the fitted size. Large JPEG images are first shown with fewer pixels, to save memory, and are loaded again in more detail when you zoom in.

## Other images in the folder

The viewer goes through the images of the folder, sorted by name.

- **Swipe left or right** while the image fits the screen.
- Use the **<** and **>** buttons on the sides.

## Details

The **i** button shows the name, folder, type, size in pixels and file size of the image. For a JPEG that is shown with fewer pixels, it also shows the scale at which it was loaded.

## Keyboard

| Key | Action |
|---|---|
| `+` or `=` | Zoom in |
| `-` | Zoom out |
| Space | Fit the image |
| Arrow keys | Move around in a zoomed image. Left and right go to the previous and next image when the image fits |
| `,` and `.` | Previous and next image |
| `i` | Show or hide the details |
| Enter | Show or hide the bars |
| Esc | Close the viewer |

## Images that can't be shown

- **Progressive JPEG** files aren't supported. Save the image as a baseline (standard) JPEG, for example by turning off "progressive" when you export it, and copy it again.
- An image that is too large for the memory of the device shows a message. A JPEG is then loaded with fewer pixels when possible. A PNG needs about 4 bytes per pixel and more while it loads, so large PNG files (e.g. 1920 × 1080) don't fit on devices with 8 MB of PSRAM. Use JPEG for photos.
- A damaged file, or a file that isn't an image, shows a message too.
