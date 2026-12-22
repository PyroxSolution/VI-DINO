; VI-DINO's Windows installer (Inno Setup 6.3+ / 7). The release workflow builds it from the release folder:
;   iscc /DVersion=0.3.0 /DNumVersion=0.3.0.0 /DSrc=dist\VI-DINO-v0.3.0-windows-x64 /DOutDir=dist packaging\installer.iss
; -> dist\VI-DINO-Setup-v0.3.0-windows-x64.exe
;
; - Setup asks: only for me (no admin, %LOCALAPPDATA%\Programs\VI-DINO, the default) or for everyone (admin,
;   Program Files). vidino.exe updates itself in that folder (cli/src/update.rs), so for everyone the folder is
;   made writable by the PC's users ([Dirs]). Settings > Apps follows the version for a per-user install (link.rs).
; - Start menu and desktop shortcuts, an uninstaller, and vidino:// links (cli/src/link.rs; vidino.exe also
;   registers them on every start, so zip copies get them too), and vimp://, their name while the project was VI:MP.
; - Over a VI:MP (up to 0.3.7-beta.1; docs/RENAME.md) it installs in the same folder: its shortcuts and the files that
;   have another name now go ([InstallDelete]).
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
AppId={{0767E210-0E9A-4B74-94F6-4F7BA823E0AA}
AppName=VI-DINO
AppVersion={#Version}
AppVerName=VI-DINO {#Version}
AppPublisher=VI-DINO
AppPublisherURL=https://vimp.app
AppSupportURL=https://discord.gg/PAAVfqVw6M
AppUpdatesURL=https://vimp.app/download
; Full version resource (Properties > Details), like the programs' (packaging/winres.rs): an installer with an
; empty company, copyright or product version is one more "unknown program" sign to antivirus heuristics.
VersionInfoVersion={#NumVersion}
VersionInfoTextVersion={#Version}
VersionInfoProductName=VI-DINO
VersionInfoProductVersion={#NumVersion}
VersionInfoProductTextVersion={#Version}
VersionInfoCompany=VI-DINO contributors
VersionInfoCopyright=Copyright (C) 2026 VI-DINO contributors. License: GPL-3.0-or-later.
VersionInfoDescription=VI-DINO installer
AppCopyright=Copyright (C) 2026 VI-DINO contributors
DefaultDirName={autopf}\VI-DINO
DefaultGroupName=VI-DINO
DisableProgramGroupPage=yes
DisableDirPage=auto
DisableReadyPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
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
; The window holds this mutex (cli/src/link.rs): Setup asks to close VI-DINO before it replaces files. The second one is
; a VI:MP's.
AppMutex=VI-DINO-window,ViMP-window
CloseApplications=yes
RestartApplications=no
ChangesAssociations=yes
UsedUserAreasWarning=no

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Dirs]
; For everyone (Program Files): the updater, run by any user, must be able to replace vidino.exe and the rest.
Name: "{app}"; Permissions: users-modify; Check: IsAdminInstallMode

[InstallDelete]
; What a VI:MP put in under names that are not ours. vimp.exe and vimp-server.exe are: they start VI-DINO.
Type: files; Name: "{app}\vimp.asi"
Type: files; Name: "{app}\vimp_stream.dll"
Type: files; Name: "{app}\vimp-bot.exe"
Type: files; Name: "{app}\vimp.ini.example"
Type: files; Name: "{autoprograms}\VI-MP.lnk"
Type: files; Name: "{autodesktop}\VI-MP.lnk"

[Files]
Source: "{#Src}\*"; DestDir: "{app}"; Excludes: "\server\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#Src}\server\*"; DestDir: "{app}\server"; Flags: onlyifdoesntexist uninsneveruninstall recursesubdirs createallsubdirs

[Registry]
Root: HKA; Subkey: "Software\Classes\vidino"; ValueType: string; ValueName: ""; ValueData: "URL:VI-DINO"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\vidino"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\vidino\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"",0"
Root: HKA; Subkey: "Software\Classes\vidino\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"" ""%1"""
Root: HKA; Subkey: "Software\Classes\vimp"; ValueType: string; ValueName: ""; ValueData: "URL:VI-DINO"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\vimp"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\vimp\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"",0"
Root: HKA; Subkey: "Software\Classes\vimp\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\vidino.exe"" ""%1"""

[Icons]
Name: "{autoprograms}\VI-DINO"; Filename: "{app}\vidino.exe"; Comment: "VI-DINO: GTA VI multiplayer"
Name: "{autodesktop}\VI-DINO"; Filename: "{app}\vidino.exe"; Comment: "VI-DINO: GTA VI multiplayer"; Tasks: desktopicon

[Run]
Filename: "{app}\vidino.exe"; Description: "{cm:LaunchProgram,VI-DINO}"; Flags: nowait postinstall skipifsilent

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
