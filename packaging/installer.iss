; VI-DINO's Windows installer (Inno Setup 6.3+ / 7). The release workflow builds it from the release folder:
;   iscc /DVersion=0.3.0 /DNumVersion=0.3.0.0 /DSrc=dist\VI-DINO-v0.3.0-windows-x64 /DOutDir=dist packaging\installer.iss
; -> dist\VI-DINO-Setup-v0.3.0-windows-x64.exe
;
; - One window with one button, Install: Setup asks nothing. It speaks the language of Windows, installs for this user
;   (no admin, %LOCALAPPDATA%\Programs\VI-DINO), puts the shortcuts and opens VI-DINO. Anything else goes on the command
;   line: /ALLUSERS (for everyone: admin, Program Files), /DIR="D:\VI-DINO", /LANG=en, /VERYSILENT.
; - vidino.exe updates itself in that folder (cli/src/update.rs), so for everyone the folder is made writable by the PC's
;   users ([Dirs]). Settings > Apps follows the version for a per-user install (link.rs).
; - Start menu and desktop shortcuts, an uninstaller, and vidino:// links (cli/src/link.rs; vidino.exe also
;   registers them on every start, so zip copies get them too).
; - A VI:MP on the same PC (docs/RENAME.md) is another program: its own AppId, folder, shortcuts and vimp:// links. This
;   installer touches none of them.
; - server\ (the example server) is only put in when missing and is kept on uninstall: it is the player's.
; - The AppId below must never change: Windows knows the installed copy by it (and so does link.rs).

#ifndef Version
  #error Pass /DVersion=X.Y.Z
#endif
#ifndef NumVersion
  #define NumVersion "0.0.0.0"
#endif
#ifndef Src
  #error Pass /DSrc=<the release folder, with vidino.exe>
#endif
#ifndef OutDir
  #define OutDir "."
#endif

[Setup]
AppId={{DB0A89F7-0424-441B-A60A-55B868730DF1}
AppName=VI-DINO
AppVersion={#Version}
AppVerName=VI-DINO {#Version}
AppPublisher=VI-DINO
AppPublisherURL=https://dinolauncher.lat/vi-dino/
AppSupportURL=https://discord.gg/KKd2qZfa9u
AppUpdatesURL=https://github.com/PyroxSolution/VI-DINO/releases
; Full version resource (Properties > Details), like the programs' (packaging/winres.rs): an installer with an
; empty company, copyright or product version is one more "unknown program" sign to antivirus heuristics.
VersionInfoVersion={#NumVersion}
VersionInfoTextVersion={#Version}
VersionInfoProductName=VI-DINO
VersionInfoProductVersion={#NumVersion}
VersionInfoProductTextVersion={#Version}
VersionInfoCompany=VI-DINO contributors
VersionInfoCopyright=Copyright (C) 2026 VI-DINO contributors, VI:MP contributors. License: GPL-3.0-or-later.
VersionInfoDescription=VI-DINO installer
AppCopyright=Copyright (C) 2026 VI-DINO contributors, VI:MP contributors
DefaultDirName={autopf}\VI-DINO
DefaultGroupName=VI-DINO
; The one window is the Ready page. Setup closes when it ends, and [Run] opens VI-DINO.
ShowLanguageDialog=no
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyMemo=yes
DisableFinishedPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutDir}
OutputBaseFilename=VI-DINO-Setup-v{#Version}-windows-x64
SetupIconFile=..\cli\vidino.ico
UninstallDisplayIcon={app}\vidino.exe
UninstallDisplayName=VI-DINO
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
; The window holds this mutex (cli/src/link.rs): Setup asks to close VI-DINO before it replaces files.
AppMutex=VI-DINO-window
CloseApplications=yes
RestartApplications=no
ChangesAssociations=yes
UsedUserAreasWarning=no

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Dirs]
; For everyone (Program Files): the updater, run by any user, must be able to replace vidino.exe and the rest.
Name: "{app}"; Permissions: users-modify; Check: IsAdminInstallMode

[Files]
Source: "{#Src}\*"; DestDir: "{app}"; Excludes: "\server\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#Src}\server\*"; DestDir: "{app}\server"; Flags: onlyifdoesntexist uninsneveruninstall recursesubdirs createallsubdirs

[Registry]
Root: HKA; Subkey: "Software\Classes\vidino"; ValueType: string; ValueName: ""; ValueData: "URL:VI-DINO"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\vidino"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\vidino\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"",0"
Root: HKA; Subkey: "Software\Classes\vidino\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"" ""%1"""

[Icons]
Name: "{autoprograms}\VI-DINO"; Filename: "{app}\vidino.exe"; Comment: "VI-DINO: GTA VI multiplayer"
Name: "{autodesktop}\VI-DINO"; Filename: "{app}\vidino.exe"; Comment: "VI-DINO: GTA VI multiplayer"

[Run]
Filename: "{app}\vidino.exe"; Flags: nowait runasoriginaluser skipifsilent

[UninstallDelete]
; What updates put in after this installer (newer files, the old ones they moved aside); never server\.
Type: files; Name: "{app}\*.exe"
Type: files; Name: "{app}\*.dll"
Type: files; Name: "{app}\*.asi"
Type: files; Name: "{app}\*.old*"
Type: files; Name: "{app}\client.sha256"
Type: filesandordirs; Name: "{app}\loader"
Type: filesandordirs; Name: "{app}\licenses"
Type: dirifempty; Name: "{app}"
