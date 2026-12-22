// oldname.h: VI:MP, the project VI-DINO is based on (docs/RENAME.md), as the client in the game meets it: the convars of
// its servers and scripts, the version its servers say, and its own client beside this one in mods. The launcher's side
// of this is cli/src/oldname.rs. No game here: oldname_test.cpp.
#pragma once

#include <windows.h>

#include <cstring>
#include <string>

namespace oldname {

// VI-DINO's folder in `base` (%LOCALAPPDATA%), never VI:MP's. The key servers know the player by is in it: the launcher
// copied it from there for who had one.
inline std::string folder(const std::string& base) { return base + "\\VI-DINO"; }
inline std::wstring folder(const std::wstring& base) { return base + L"\\VI-DINO"; }

// A convar by our name: `vimp_range`, said by a server or asked by a script, is `vidino_range`. Servers send ours by
// VI:MP's name, which every client knows (proto/src/names.rs).
inline std::string convar(const std::string& name) {
    return _strnicmp(name.c_str(), "vimp_", 5) == 0 ? "vidino_" + name.substr(5) : name;
}

// The version in a server's /info.json: `"server":"VI-DINO 0.4.0"`, or `"server":"VI:MP 0.3.6"` of a server of VI:MP. ""
// when it does not say one.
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

// VI:MP's client, loaded in this game too: two of them would both move the player's character.
inline bool twin() { return GetModuleHandleW(L"vimp.asi") != nullptr; }

}  // namespace oldname
