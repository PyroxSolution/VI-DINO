VI-DINO @VERSION@ - runtimes for JavaScript and C# resources
============================================================

You only need this if you turn on JavaScript or C# for resources. Lua needs none of it, and both are off
by default.

What is inside
--------------
- v8\       V8 13.0, for client JavaScript in the game (js=1 in vidino.ini).
- node\     Node.js, for server JavaScript (set vidino_js 1 in server.cfg).
- dotnet\   the .NET 10 runtime, for C# on the server (set vidino_csharp 1) and in the game (cs= in vidino.ini).
- licenses\ their licences.

How to install
--------------
Extract this zip into your VI-DINO folder, the one with vidino.exe and vidino-server.exe, so that v8, node and
dotnet sit beside them. Updates of VI-DINO leave these folders alone: you take this zip once, and again
only when a release's notes say the runtimes changed.

They come as their makers publish them; SHA256SUMS.txt on the release page lists every file. See
docs/JAVASCRIPT.md and docs/CSHARP.md in the source for what each one does, and docs/SECURITY.md for
what they may do on your PC.
