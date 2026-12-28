# UI Tests

The `automatron` command operates and checks the UI of a device or the simulator from scripts. It starts and stops apps, finds widgets by type, text and state, clicks, swipes and types with a virtual touchscreen and keyboard, and waits until the UI is ready. Scripts don't depend on screen coordinates, so a test works on displays of different sizes.

The command is part of the firmware since 0.11.0, except on devices with 4 MB of flash.

## Tests of an app

Keep the tests of an app in its `tests/` folder, as `.auto` files. They aren't part of the package. Install the app, then run its tests from your computer:

```sh
tt automatron                         # the tests of the app in the current folder
tt automatron Apps/Clock Apps/Snake   # the tests of these apps
tt automatron tests/vi.auto           # a file, or a pattern such as 'Apps/*/tests/*vi.auto'
tt automatron --list                  # show the selected tests
tt automatron --report report.txt     # also write the report to a file
```

A folder stands for the `.auto` files in its `tests/` and `tests/scripts/` folders. Every test is copied to `automatron-tests/` in the data folder of the device and run there. The tests run one at a time, and a report with the details of every failure follows. `--timeout` limits a test (120 seconds), `--verbose` prints the output of each test, and `--host` and `--port` select another device.

The exit code is 0 when every check passed (skipped tests don't count), 1 when a check failed, and 2 when a test stopped on an error.

Start a test with `require app <app id>` when it needs an app that not every device has, such as the mesh settings. The report then shows `SKIP` for the devices without it, instead of a failure.

Write tests that leave the settings and data of the device as they were, and expect the default settings of your app.

Apps with a UI are started and stopped with `start` and `stop`. Start apps without one from the Terminal by typing their command, and close them with keys too. The Terminal draws its text on a canvas, so its output can't be checked. End the command line with `&& exit` instead: the Terminal only closes when every command succeeded. `type ""` creates the virtual keyboard without pressing a key, so the Terminal finds it (it looks once a second) before the first key.

## Command

```sh
automatron run [--keep-apps] <file>...  # run script files
automatron -e "<script>"                # run the arguments as a script
automatron dump [selector]              # print the widget tree
automatron apps                         # print the ids of the built-in apps that the launcher shows
automatron close                        # close the apps with a window, except the launcher
```

`run` takes several files and patterns. `*` and `?` match in the file name (not in directories), the matches run in name order: `automatron run '/sdcard/tests/*.auto'`. The shell doesn't expand patterns, automatron does. Before each file, every running app with a window is closed except the oldest one (the launcher), so a test starts from the launcher, whatever an earlier test left open. `--keep-apps`, `-e` and `dump` leave the running apps alone. With more than one file, a `PASS`, `SKIP`, `FAIL` or `ERROR` line follows every file, and a summary of files and checks ends the run.

From a computer: `tt shell "automatron -e 'start tactility.clock; wait settle; dump'"` shows the widgets of an app, to find selectors.

Exit code: 0 when every check passed, 1 when a check failed, 2 when a script stopped on an error or a pattern matched no file. The last line of the output is `automatron result PASS`, `FAIL` or `ERROR`, as devices don't always pass on the exit code of an app.

## Scripts

One command per line, or several separated by `;`. `#` starts a comment.

- Arguments are separated by spaces. `"..."` is a text with `\"`, `\n` and `\uXXXX` escapes. `\uXXXX` also works in selectors, e.g. for symbol icons: `click button[text="\uE5D4"]`.
- A selector is one argument. Put it in single quotes when it contains spaces: `click 'list > "Wi-Fi"'`.
- Quoted parts inside a word stay in it: `click button[text="Save as"]`.

| Command | Description |
|---------|-------------|
| `timeout <ms>` | Default timeout of waits and actions (5000) |
| `require app <app id>` | End the script when the device doesn't have the app. It prints `SKIP file:line: ...` and the script doesn't fail. |
| `start <app id> [arguments]` | Start an app |
| `stop <app id>` | Stop the most recent instance of an app |
| `wait app <app id> [ms]` | Wait until the app is shown |
| `wait running <app id> [ms]` | Wait until the app runs, shown or not (headless apps) |
| `wait stopped <app id> [ms]` | Wait until the app no longer runs |
| `wait settle [quiet ms] [ms]` | Wait until the topmost app and the visible widgets didn't change for `quiet ms` (300) |
| `wait <selector> [ms]` | Wait until a widget matches |
| `wait gone <selector> [ms]` | Wait until no widget matches |
| `sleep <ms>` | Pause |
| `click <selector>` | Press and release the first match |
| `longpress <selector>` | Press the first match for a second |
| `tap <x> <y>` | Press and release a point |
| `swipe <x1> <y1> <x2> <y2> [ms]` | Drag from one point to another (300 ms) |
| `type "text"` | Type text on the virtual keyboard (`\n` is Enter) |
| `key <name>` | Press `enter`, `esc`, `tab`, `backspace`, `delete`, `up`, `down`, `left`, `right`, `home`, `end`, `next`, `previous`, `space` or a character |
| `settext <selector> "text"` | Set the text of a textarea directly |
| `dump [selector]` | Print the widget tree, or the trees of the matches |
| `print <text>` | Print a message |
| `try <command> ...` | Run a command and ignore its error, e.g. `try click button[text="OK"]` for a dialog that may not show |
| `check exists <selector>` | At least one widget matches |
| `check missing <selector>` | No widget matches |
| `check count <selector> <n>` | Exactly `n` widgets match |
| `check checked <selector>` | The first match is checked (also `unchecked`) |
| `check text <selector> "text"` | The first match has this text |
| `check app <app id>` | The app is shown |
| `check running <app id>` | The app runs |
| `check stopped <app id>` | The app doesn't run |

Actions (`click`, `longpress`, `settext`) wait until the selector matches. A failed action stops the script with `ERROR file:line: reason`. A failed check prints `FAIL file:line: ...` and the script continues. The command prints `N passed, M failed` at the end.

For example, a test of Clock:

```sh
start tactility.clock
wait app tactility.clock
wait settle

check exists label[text="Clock"]

stop tactility.clock
wait stopped tactility.clock
```

## Selectors

A selector finds widgets by type, text, state and hierarchy. Only visible widgets match, unless the step has `:any` or a `[visible]` filter.

```
button[text="Save"]                     button with the text "Save"
button[text="Save"][!disabled]          ... that is also enabled
"Wi-Fi"                                 widget whose own text is "Wi-Fi"
list > list_button:nth(2)               third matching item of each list
tabview button[text*="Disp"]            button containing "Disp", anywhere in a tabview
switch[checked], checkbox[checked]      checked switches and checkboxes
top button                              buttons on the top layer
```

- **Type**: the LVGL class name without `lv_`, e.g. `button`, `label`, `textarea`, `switch`, `checkbox`, `slider`, `dropdown`, `list_button`. A type also matches derived classes. `*` matches any type. `dump` shows the type of every widget.
- **Filters** in `[...]`, all must hold for the same widget (AND):
  - `[text="..."]` exact text, `[text*="..."]` contains. The text of a label, textarea, checkbox or dropdown is its own. A clickable widget without own text (a button) uses the text of its first child that has text.
  - `[checked]`, `[disabled]`, `[focused]`, `[clickable]`, `[visible]`.
  - `!` negates a filter: `[!checked]`, `[!text="OK"]`.
- **`"text"`** alone matches widgets whose own text is equal, e.g. the label inside a button. `click` presses the nearest clickable widget that contains it.
- **Hierarchy**: a space finds descendants, `>` finds direct children of the matches of the step before.
- **`:nth(n)`** keeps the n-th match (from 0) per parent context, after the filters. **`:index(n)`** matches the n-th child of its parent. **`:any`** includes hidden widgets.
- **`,`** separates alternatives (OR). The matches are merged in tree order.
- **Root**: `screen` (the active screen) or `top` (the top layer) at the start limits the search. Without it, both are searched.

Grammar:

```
selector   := path (',' path)*
path       := [root] step (combinator step)*
root       := 'screen' | 'top'
combinator := ' ' | '>'
step       := (type | '*' | quoted) filter* [':nth(' n ')'] [':index(' n ')'] [':any']
filter     := '[' ['!'] state ']' | '[' ['!'] 'text' ('=' | '*=') quoted ']'
```

Several matches: actions use the first in tree order.

## Notes

- Widgets have no names in the firmware, so they are found by type, text and position in the tree.
- `click` and `longpress` scroll the widget into view. Add `:any` for widgets that can be scrolled out of view, so the test works on small displays: `click button[text="OK"]:any`, or `click '"Delete":any'` for text alone.
- The virtual touchscreen and keyboard are created on the first action that needs them. The touchscreen is removed when the script ends. The keyboard stays until the device restarts, because some apps only look for keyboards when they start. While the touchscreen exists, apps behave as on a device with a touchscreen (for example, no initial keyboard focus). Pressing also counts as user activity for the screensaver.
- Actions and checks that need widgets wait until the UI runs, and fail with `the UI isn't running` after the timeout, e.g. while a fullscreen app uses the display. The `key` and `type` actions don't need the UI.
- `wait app` and `check app` use the topmost app. Headless apps (such as `automatron` itself) are never the topmost app. While a fullscreen app uses the display, the topmost app is the last app with a UI that started.
- `wait settle` times out on screens that keep changing what it compares: the topmost app, and the class, area, state, text and value (bar, slider, arc) of the visible widgets. Changes that are only drawn, such as a canvas or a widget with a custom draw callback, don't count, so it can return while those still change.
- A widget tree doesn't show the layout and colors. Use `tt screenshot` for these.
