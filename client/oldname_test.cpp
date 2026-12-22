// oldname_test: oldname.h (what VI-DINO reads of VI:MP), no game.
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
    check(serverVersion("{\"server\":\"VI:MP 0.3.6\"}") == "0.3.6", "a server of VI:MP");
    check(serverVersion("{\"server\":\"FXServer-master\"}").empty() && serverVersion("").empty(), "another kind of server");

    check(folder(std::string("C:\\x")) == "C:\\x\\VI-DINO" && folder(std::wstring(L"C:\\x")) == L"C:\\x\\VI-DINO", "a folder of our own");
    check(!twin(), "no client of VI:MP here");
    // Any library will do: the game's loader puts vimp.asi in the process by that name.
    wchar_t dir[MAX_PATH] = {}, lib[MAX_PATH] = {};
    GetTempPathW(MAX_PATH, dir);
    GetSystemDirectoryW(lib, MAX_PATH);
    const std::wstring own = std::wstring(dir) + L"vidino-oldname-test-" + std::to_wstring(GetCurrentProcessId()), asi = own + L"\\vimp.asi";
    CreateDirectoryW(own.c_str(), nullptr);
    CopyFileW((std::wstring(lib) + L"\\version.dll").c_str(), asi.c_str(), FALSE);
    HMODULE theirs = LoadLibraryW(asi.c_str());
    check(theirs && twin(), "the client of VI:MP in this game");
    if (theirs) FreeLibrary(theirs);
    check(!twin(), "and gone");
    DeleteFileW(asi.c_str());
    RemoveDirectoryW(own.c_str());
    std::puts(g_failed ? "oldname_test: FAILED" : "oldname_test: ok");
    return g_failed ? 1 : 0;
}
