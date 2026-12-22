# Installer and vidino:// links

## The installer

Every release carries `VI-DINO-Setup-v<version>-windows-x64.exe` beside the zip. `.github/workflows/release.yml`
builds it with Inno Setup from the same folder as the zip (`packaging/installer.iss`), and
[VI-DINO's page](https://dinolauncher.lat/vi-dino/) hands it out.

- One window with one button, **Install**: it asks nothing else, puts VI-DINO in the Start menu and on the desktop, and
  opens it at the end. It speaks Spanish on a Windows in Spanish, and English on any other.
- Installs for the user who opens it: no admin rights, `%LOCALAPPDATA%\Programs\VI-DINO`. For another folder, or for
  everyone on the PC, start it from a terminal: `/DIR="D:\VI-DINO"`, or `/ALLUSERS` (admin, `Program Files\VI-DINO`; that
  folder is made writable for the PC's users so updates need no admin).
- Registers `vidino://` links (below).
- Settings > Apps > VI-DINO uninstalls it. `server\` (the example server, perhaps edited) is kept; config.ini
  lives in `%APPDATA%\VI-DINO` and is kept too.
- Updates keep coming from the updater (docs/UPDATES.md), into the same folder: the installer is only for the
  first time. Running a newer Setup over an install also works (it asks to close VI-DINO first). After an
  update, vidino.exe writes its version into the installer's entry in Settings > Apps (`cli/src/link.rs`).
- A VI:MP on the PC ([RENAME.md](RENAME.md#both-on-one-pc)) is another program for Windows, with another `AppId`: the installer
  does not touch it, and Settings > Apps shows both.
- Not signed yet: SmartScreen says "Windows protected your PC" (More info > Run anyway), as for the zip.
  Turning signing on (release.yml) must sign the Setup as well.

Built by hand: `tools\package-release.ps1 ...` as in docs/UPDATES.md, then
`iscc /DVersion=0.3.0 /DNumVersion=0.3.0.0 /DSrc=<dist\VI-DINO-v0.3.0-windows-x64, full path> /DOutDir=dist packaging\installer.iss`.

## vidino:// links

`vidino://connect/<host>:<port>` opens VI-DINO on that server (the port may be left out: 7788). It is what the
page of an invite opens (`https://dinolauncher.lat/unirse/#<host>:<port>`, the link that the launcher's invite button copies:
`JOIN_PAGE` in `cli/src/discord.rs`).

- Windows runs `vidino.exe "<link>"` (`HKCU\Software\Classes\vidino`). The installer registers it, and so does every
  start of the window (any copy, a zip folder too; the last one started gets the links). Dev builds do not.
  `vimp://` links are VI:MP's and stay with it: `vidino.exe` reads one it is given, and never registers them.
- A public server (on the masterlist) with no password, room and a version no newer than yours
  is joined at once, as its Connect button would. Any other server opens selected, with its Connect button: any
  web page can open a link, so only servers anyone could pick in the Public tab join by themselves. A server not
  in the lists lands in Direct connect after 10 s.
- When a window is already open, the new vidino.exe leaves the server in `%LOCALAPPDATA%\VI-DINO\link.txt` and quits;
  the open window takes it (it holds the mutex `VI-DINO-window`, which the installer also checks) and comes to
  the front.
- Only `host:port` with letters, digits, dots and dashes passes (`link::server`); anything else opens the
  window without a server.
