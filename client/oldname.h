// oldname.h: the names from before the project was VI-DINO (up to 0.3.7-beta.1 it was VI:MP; docs/RENAME.md), as the
// client in the game meets them: its folder on the player's PC, the convars of a server or a script of then, and its own older self
// beside it in mods. The launcher's side of this is cli/src/oldname.rs. No game here: oldname_test.cpp.
#pragma once

#include <windows.h>

#include <cstring>
#include <string>

namespace oldname {

inline bool isDir(const std::string& p) {
    const DWORD a = GetFileAttributesA(p.c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY) != 0;
}
inline bool isDir(const std::wstring& p) {
    const DWORD a = GetFileAttributesW(p.c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY) != 0;
}

// VI-DINO's folder in `base` (%LOCALAPPDATA%). The old one while it is the only one there: the key servers know the
// player by is in it, and the launcher gives it its new name when no game runs.
inline std::string folder(const std::string& base) {
    const std::string now = base + "\\VI-DINO", old = base + "\\ViMP";
    return !isDir(now) && isDir(old) ? old : now;
}
inline std::wstring folder(const std::wstring& base) {
    const std::wstring now = base + L"\\VI-DINO", old = base + L"\\ViMP";
    return !isDir(now) && isDir(old) ? old : now;
}

// A convar by the name it has now: `vimp_range`, said by a server or asked by a script, is `vidino_range`. Servers send
// ours by the old name, which every version of the client knows (proto/src/names.rs).
inline std::string convar(const std::string& name) {
    return _strnicmp(name.c_str(), "vimp_", 5) == 0 ? "vidino_" + name.substr(5) : name;
}

// The version in a server's /info.json: `"server":"VI-DINO 0.4.0"`, or `"server":"VI:MP 0.3.6"` from before. "" when it
// does not say one.
inline std::string serverVersion(const std::string& info) {
    for (const char* key : {"\"server\":\"VI-DINO ", "\"server\":\"VI:MP "}) {
        size_t at = info.find(key);
        if (at == std::string::npos) continue;
        std::string v;
        for (at += std::strlen(key); at < info.size() && info[at] != '"' && v.size() < 24; ++at)
            if (static_cast<unsigned char>(info[at]) >= 0x20) v += info[at];
        return v;
    }
    return std::string();
}

// The client under its old name, loaded in this game too: two of them would both move the player's character.
inline bool twin() { return GetModuleHandleW(L"vimp.asi") != nullptr; }

}  // namespace oldname
