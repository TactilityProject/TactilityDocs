# Shell and Terminal

Tactility has a command-line shell, like on a computer. The **Terminal** app shows it on the device's screen.

## Terminal

Open the Terminal app from the Launcher. You type commands, and the output appears on the screen.

- On devices with external RAM, the terminal runs in a regular window, with a toolbar that has the close button and the settings button.
- On devices without external RAM, the terminal takes over the whole screen, as the window needs too much memory. Without a keyboard attached, touch the screen to exit.
- Type `exit` to close the shell and the terminal.

### On-screen keyboard

In the window, the keyboard button in the system bars shows or hides an on-screen keyboard. It is shown when the Terminal starts on devices without a hardware keyboard. Above it, a row has the keys that some keyboards don't have: **Esc**, **Tab**, **Ctrl**, **Alt**, `|`, `~` and the arrow keys. **Ctrl** and **Alt** apply to the next key that you press.

### Keys

| Key | Sends |
|---|---|
| Arrow keys, **Home**, **End** | Their escape sequences. In application cursor key mode, `ESC O` instead of `ESC [` |
| **Delete** | `ESC [ 3 ~` |
| **Backspace** | `DEL` (0x7F) |
| **Enter** | Carriage return (`\r`) |
| **Ctrl** + letter | The control character, e.g. `Ctrl+C` is 0x03 |
| **Alt** + key | `ESC` followed by the key |
| **Ctrl+Up**, **Ctrl+Down** | Scroll through the lines that scrolled off the screen. Any other key returns to the bottom |

Page Up, Page Down, Insert and the function keys aren't supported. **Ctrl+,** opens the terminal settings.

### Scrolling

The lines that scrolled off the screen can be viewed again (in the window, not when the terminal takes over the whole screen):

- **Drag** the terminal up or down, with one finger or with two on touchscreens that support more than one finger.
- The **page buttons** of the system bars scroll a page at a time, also on devices without a touchscreen.
- **Ctrl+Up** and **Ctrl+Down** scroll a few lines.

Typing returns to the bottom.

### Settings

Open the settings with the settings button in the toolbar or with **Ctrl+,**:

- **Text:** the font size, on devices with enough memory to make fonts of other sizes.
- **Colours:** the text and background colours. Monochrome displays offer black and white.
- **Cursor:** a block, underline or bar, and whether it blinks.
- **History:** how many lines that scrolled off the screen are kept.

The font size and the history take effect when the Terminal starts again.

### Characters

The terminal decodes UTF-8 and draws these characters:

- ASCII and Latin-1 (e.g. `é`, `ü`, `°`)
- Box drawing (`─ │ ┌ ┼`) and block elements (`█ ▄ ░`)

Other characters show as an empty box. Emoji and other characters outside the Basic Multilingual Plane show as `�`. Wide characters (e.g. Chinese, Japanese and Korean) take one column instead of two, so they aren't aligned.

## Using the shell

The shell is a small POSIX-style shell, similar to `sh`:

- **Pipes and redirection:** `ls | wc`, `echo hello > note.txt`, `cat note.txt >> log.txt`
- **Variables:** `NAME=world`, `echo "Hello $NAME"`, `export`
- **Control flow:** `if`, `while`, `for`, `case`, functions, `&&` and `||`
- **Command substitution:** `today=$(date)`. The command runs in a subshell, so a `cd` or a variable that it changes doesn't affect the shell. The same goes for all commands of a pipe except the last one, so `echo hello | read x` sets `x`.
- **Wildcards:** `ls *.txt`
- **Line editing:** the arrow keys move through the line and the command history, and **Tab** completes commands and paths.

### Commands

The shell's own commands:

| Command | Purpose |
|---|---|
| `cd`, `pwd` | Change and show the current folder |
| `echo` | Print text |
| `test`, `[` | Compare values and check files |
| `read`, `set`, `export`, `unset`, `local`, `shift` | Variables and arguments |
| `exit`, `return`, `break`, `continue`, `true`, `false`, `:` | Control flow |

Standard tools:

| Command | Purpose |
|---|---|
| `ls`, `cat`, `head`, `tail`, `wc` | Show folders and files |
| `printf` | Print formatted text |
| `cp`, `mv`, `rm`, `mkdir`, `touch` | Manage files and folders |
| `df`, `du`, `free` | Storage and memory usage |
| `date` | Show the date and time |
| `clear` | Clear the screen |
| `log` | Show the system log live |
| `which` | Show where a command comes from |
| `help` | List the available commands |
| `automatron` | Operate and check the UI from scripts (see [UI Tests](../app-development/ui-tests.md)). Not on devices with 4 MB of flash |
| `screenshot [path]` | Save the screen as a PNG file at an absolute path, and print the path. Without a path, it's `screenshot.png` in the temp folder |
| `shutdown <standby\|suspend\|poweroff\|reboot\|menu>` | Power actions, or `menu` to show the power menu |

On devices with Wi-Fi, `wifi` controls the Wi-Fi connection:

| Command | Purpose |
|---|---|
| `wifi status` | Show the radio state, and the network, IP address and signal strength when connected |
| `wifi radio on`, `wifi radio off` | Turn the Wi-Fi radio on or off |
| `wifi scan` | List the nearby access points. Saved networks are marked with `*` |
| `wifi connect -s <ssid> [-p <password>] [-c <channel>] [--no-save]` | Connect to a network. Without `-p`, it uses the saved password, or connects to an open network. A new network is saved once connected, unless you add `--no-save` |
| `wifi disconnect` | Disconnect from the network |
| `wifi saved` | List the saved networks |
| `wifi forget -s <ssid>` | Remove a saved network |

On devices with Bluetooth, `bt` controls Bluetooth, like the **Bluetooth** settings app. Addresses are written as `aa:bb:cc:dd:ee:ff`:

| Command | Purpose |
|---|---|
| `bt status` | Show the radio state, the device name, and the connected devices |
| `bt radio on`, `bt radio off` | Turn the Bluetooth radio on or off |
| `bt scan` | List the nearby devices. Paired devices are marked with `*` |
| `bt paired` | List the paired devices |
| `bt connect <address>` | Connect to a device. A new device is paired when it connects |
| `bt disconnect <address>` | Disconnect from a device. It isn't connected automatically until you connect it again or turn the radio off and on |
| `bt forget <address>` | Unpair a device |

On devices with mesh networking support, `mesh` controls the mesh network, like the **Mesh Settings** app:

| Command | Purpose |
|---|---|
| `mesh status` | Show whether mesh is on, and its backend, preset and region |
| `mesh on`, `mesh off` | Turn mesh networking on or off |
| `mesh backend [<id>]` | List the backends (e.g. `meshcore`, `meshtastic`), or select one |
| `mesh region [<name>]` | List the radio regions (e.g. `EU_868`), or set yours |
| `mesh preset [<name>]` | List the radio presets of the backend, or select one. A preset that needs another region (e.g. `Netherlands` on a US radio) sets the region first |
| `mesh channels` | List the channels |
| `mesh join <#channel>` | Join a hashtag channel, e.g. `mesh join #test` |
| `mesh inspect [amount] [-f]` | Show the latest messages (20 by default, at most 200). With `-f` or `--follow` it keeps showing new messages and frames until you press Ctrl+C or `q` |

The lists mark the current choice with `*`. The radio stays off until you set a region.

`apphub` installs and updates apps from the [App Hub](software-updates.md#app-hub-repositories):

| Command | Purpose |
|---|---|
| `apphub list` | List the installed apps |
| `apphub search [query]` | List the apps of the catalog, or the ones that match the query |
| `apphub refresh` | Download the catalog again |
| `apphub info <id>` | Show the details of an app |
| `apphub install <id>`, `apphub install all` | Install or update an app, or all apps of the catalog |
| `apphub updates`, `apphub update` | List the apps that have an update, or update them |
| `apphub remove <id>` | Uninstall an app |
| `apphub repo [list]` | List the repositories |
| `apphub repo add <url> --yes`, `apphub repo remove <url>` | Add or remove a repository |
| `apphub repo enable <url>`, `apphub repo disable <url>` | Turn a repository on or off |

Installed apps that are command-line tools (headless apps) are also available as commands, by the name of their binary. Apps that are also hidden (`hidden=true` in their manifest) are not.

### Showing the log

`log` prints the system log as it happens, which helps when debugging Wi-Fi, Bluetooth or USB. Press any key to stop it.

- It only shows what is logged after you start it. Nothing is kept in memory for later.
- When the log is faster than the screen, lines are dropped, and it prints `[N log lines dropped]`.
- Only the default log level is shown (info, warnings and errors).
- Logs of the boot process, before the shell is available, are only on the serial monitor.

### Files and folders

The storage is mounted at `/sdcard` (SD card) and `/data` (internal storage). USB drives are mounted at `/usb0`, `/usb1` and so on. See [Storage and Settings](../app-development/storage.md).

### Scripts and programs

- Run a shell script with `sh script.sh [arguments]`. The script gets its arguments as `$1`, `$2`, etc.
- Run a command line with `sh -c "<command>"`, e.g. `sh -c "ls | wc"`.
- Run an app binary directly by its path, e.g. `/sdcard/tools/hello.elf`.
- Tap a `.sh` file in [Files](files.md) to run it in the Terminal.

### Boot scripts

Tactility runs shell scripts at boot. Put them in the `boot` folder of the user data folder: `/sdcard/tactility/boot/` or `/data/tactility/boot/` (see [Configuration](configuration.md)). Without that folder, nothing runs.

- Every file that ends in `.sh` runs, one after the other, in alphabetical order. Prefix the names with numbers to control the order, e.g. `10-wifi.sh` and `20-mesh.sh`.
- Each script runs with `sh`, like `sh script.sh`, so it can use the [shell commands](#commands) such as `wifi` and `mesh`.
- The scripts run once the apps are registered, before the Launcher shows. Booting continues when the last script has ended. A script that runs longer than 10 seconds is stopped.
- The scripts don't run in [safe mode](safe-mode.md), or when the device restarts after a crash.
- The output of a script (standard output and errors) isn't shown on the screen. It's written to the log, one line per output line, e.g. `[10-wifi.sh] connected`. The log is on the serial monitor.
- A script has no input, and its exit code is ignored. When a script fails, the next one still runs.

Example `/sdcard/tactility/boot/10-wifi.sh`:

```sh
wifi connect -s MyNetwork -p secret
```

## Remote shell

You can also use the shell from a computer on the same network, with the [tt tool](../app-development/tt.md):

- `./tt shell` opens an interactive shell.
- `./tt shell <command>` runs one command and returns its exit code, e.g. `./tt shell ls /sdcard`. Quote a command with pipes or `;`, e.g. `./tt shell 'ls | wc'`.

This needs the development server on the device, see [Remote Access](remote-access.md).

## Writing command-line apps

An app becomes a shell command when its manifest marks it as headless (`app.0.headless=true`), and not as hidden. It then runs without a window, with the terminal as its standard input and output:
- Read input with `getchar()`, `fgets()` or `read()`, and write output with `printf()`.
- Arguments arrive in `main(argc, argv)`, like in a regular C program.
- Return `0` from `main()` for success.

See [Fundamentals](../app-development/fundamentals.md) for the manifest, and the CoreUtils example in [TactilityApps](https://github.com/TactilityProject/TactilityApps).

### Terminal capabilities

The terminal is compatible with a subset of xterm, enough for most full screen programs. Output goes through the escape sequences below. Input is raw: every key arrives right away, without echo or line editing by the terminal.

- **Screen size:** `ioctl(STDOUT_FILENO, TIOCGWINSZ, &size)` reports the columns and rows. Asking for the cursor position after moving it to the bottom right (`ESC [ 999;999 H` then `ESC [ 6 n`) works too.
- **Colours:** the 16 standard colours (`30`-`37`, `40`-`47`, `90`-`97`, `100`-`107`), the 256 colour palette (`38;5;N`, `48;5;N`) and truecolor (`38;2;R;G;B`, also with colons). Truecolor is shown as the closest of the 256 colours.
- **Text attributes:** bold (`1`, which brightens colours 0-7), reverse video (`7`), and resetting them (`0`, `22`, `27`, `39`, `49`). Underline, italic, dim and blinking text aren't supported, and are ignored.

Control sequences (`ESC [` ... ):

| Sequence | Purpose |
|---|---|
| `A`, `B`, `C`, `D` | Move the cursor up, down, right or left |
| `H`, `f` | Move the cursor to a row and column |
| `G`, `` ` ``, `d` | Move the cursor to a column, or to a row |
| `J` (0, 1, 2), `K` (0, 1, 2) | Erase in the screen or the line |
| `X`, `@`, `P` | Erase, insert or delete characters |
| `L`, `M` | Insert or delete lines |
| `S`, `T` | Scroll up or down |
| `r` | Set the scroll region |
| `b` | Repeat the last character |
| `s`, `u` | Save and restore the cursor |
| `m` | Colours and text attributes |
| `6 n` | Report the cursor position |
| `c`, `> c` | Report the device attributes (a VT220) |
| `? 1 h/l` | Application cursor keys |
| `? 7 h/l` | Wrap at the end of the line |
| `? 25 h/l` | Show or hide the cursor |
| `? 47 h/l`, `? 1047 h/l`, `? 1049 h/l` | Alternate screen (`1049` also saves the cursor) |

Escape sequences (`ESC` ... ):

| Sequence | Purpose |
|---|---|
| `7`, `8` | Save and restore the cursor and colours |
| `D`, `M`, `E` | Line feed, reverse line feed, new line |
| `c` | Reset the terminal |
| `( 0`, `( B`, `) 0`, `) B` | Select the line drawing or ASCII character set for G0 or G1. `SO` and `SI` switch between them |

Other sequences, such as window titles (`ESC ]`), mouse reporting and bracketed paste, are ignored without being printed.
