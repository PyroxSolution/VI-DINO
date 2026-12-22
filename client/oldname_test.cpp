// oldname_test: oldname.h (what still goes by the name from before VI-DINO), no game.
#include "oldname.h"

#include <cstdio>

static int g_failed = 0;
static void check(bool ok, const char* what) {
    if (!ok) std::printf("FAILED: %s\n", what), ++g_failed;
}

int main() {
    using namespace oldname;
    check(convar("vimp_pose_hz") == "vidino_pose_hz" && convar("VIMP_Range") == "vidino_Range", "an old convar is the one of today");
    check(convar("vidino_pose_hz") == "vidino_pose_hz" && convar("my_vimp_x") == "my_vimp_x" && convar("vimp") == "vimp" && convar("").empty(),
          "any other name stays");
    check(serverVersion("{\"resources\":[],\"server\":\"VI-DINO 0.4.0-beta.1\",\"vars\":{}}") == "0.4.0-beta.1", "a server of today");
    check(serverVersion("{\"server\":\"VI:MP 0.3.6\"}") == "0.3.6", "a server from before");
    check(serverVersion("{\"server\":\"FXServer-master\"}").empty() && serverVersion("").empty(), "another kind of server");

    char tmp[MAX_PATH] = {};
    GetTempPathA(sizeof tmp, tmp);
    const std::string base = std::string(tmp) + "vidino-oldname-" + std::to_string(GetCurrentProcessId());
    const std::wstring wbase(base.begin(), base.end());
    CreateDirectoryA(base.c_str(), nullptr);
    check(folder(base) == base + "\\VI-DINO" && !isDir(base + "\\VI-DINO"), "a new player: the new folder, not made by looking");
    CreateDirectoryA((base + "\\ViMP").c_str(), nullptr);
    check(folder(base) == base + "\\ViMP" && folder(wbase) == wbase + L"\\ViMP", "the old one while it is the only one");
    CreateDirectoryA((base + "\\VI-DINO").c_str(), nullptr);
    check(folder(base) == base + "\\VI-DINO" && folder(wbase) == wbase + L"\\VI-DINO", "ours once it is there");
    for (const char* d : {"\\VI-DINO", "\\ViMP", ""}) RemoveDirectoryA((base + d).c_str());

    check(!twin(), "no older client here");
    std::puts(g_failed ? "oldname_test: FAILED" : "oldname_test: ok");
    return g_failed ? 1 : 0;
}
