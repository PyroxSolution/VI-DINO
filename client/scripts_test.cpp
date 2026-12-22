// scripts_test: the client scripts (scripts.cpp) against a real vidino-server, with no game.
//
//   vidino-server --bind 127.0.0.1:7799 --cfg <server.cfg>
//   scripts_test [127.0.0.1:7799] [seconds 12]
//
// One client: joins, says HELLO_SCRIPTS, gets the resources and runs their client scripts here,
// with natives answered by stubs (zeros; PlayerPedId a ped, GetEntityCoords a fixed place).
// Prints what the scripts log. Exit code 0 when resources started and no script error happened.
// VIDINO_TEST_REMOTE=1: there is also another player, whose copy is made again after 4 s and who leaves after 8 s,
// and the blips the scripts add and remove on it are counted.
// VIDINO_CACHE_DIR=<folder>: the files are kept there, as in the game, and only the missing ones are asked for.
#include <filesystem>
#include <fstream>
#include <iterator>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#include <cstdio>
#include <cstring>
#include <map>

#include "main.h"
#include "native_prompts.h"
#include "blip_legend.h"
#include "blip_scale.h"
#include "scripts.h"
#include "scriptvehiclejobs.h"
#include "voice.h"
#include "wire.h"

#pragma comment(lib, "ws2_32.lib")

using namespace wire;

// ---- native stubs (what ViceHook.dll gives in the game) ----
namespace {
uint64_t g_nativeId = 0;
uint64_t g_cells[16];
int g_nativeCalls = 0;
uint64_t g_pushed[32];                // as many as ViceHook takes
int g_pushedN = 0;
int g_blipsAdded = 0, g_blipsRemoved = 0;
int g_failedRemoval = 0;
uint64_t g_lastRemoved = 0;
int g_tasks = 0, g_deletes = 0;       // TASK_HANDS_UP and DELETE_ENTITY calls
uint64_t g_taskPed[2] = {};           // whom the last TASK_HANDS_UP was for
float g_fuelLevel = 15.0f;
int g_fuelWrites = 0;
uint64_t g_goneEntity = 0;            // DOES_ENTITY_EXIST says no to this one (its first half)
std::vector<uint64_t> g_modelArgs;    // IS_MODEL_A_VEHICLE sees one hash cell per call

// The natives that write through pointers, while pointerTest runs: each writes where the game would.
bool g_pointerNatives = false;
int g_pointerFaults = 0;              // a pointer argument that names nothing: the game faults there
std::vector<uint64_t> g_afterPointers;  // the arguments that came after the pointers, of the last call

void gameWrites(int cell, const void* v, size_t n) {
    const uint64_t at = cell < g_pushedN ? g_pushed[cell] : 0;
    if (at < 0x10000) ++g_pointerFaults;
    else memcpy(reinterpret_cast<void*>(at), v, n);
}

bool pointerNative() {
    if (!g_pointerNatives) return false;
    int last = 0;  // the last pointer's cell (an entity and a vector take two)
    switch (g_nativeId) {
    case 0x465FE2ABC5781BB4ull: {  // GET_CURRENT_PED_WEAPON(ped, &weapon, int, BOOL)
        const uint32_t weapon = 0x83BF0278;  // joaat("WEAPON_CARBINERIFLE")
        gameWrites(last = 2, &weapon, sizeof weapon);
        break;
    }
    case 0x3374F13934AF2850ull: {  // GET_SCREEN_COORD_FROM_WORLD_COORD(coords, &x, &y)
        const float x = 0.25f, y = 0.75f;
        gameWrites(2, &x, sizeof x);
        gameWrites(last = 3, &y, sizeof y);
        break;
    }
    case 0x9CE61954D5D63565ull: {  // GET_GROUND_Z_AND_NORMAL_FOR_3D_COORD(coords, &z, &normal)
        const float z = 31.5f, normal[4] = {0, 0, 1, 0};
        gameWrites(2, &z, sizeof z);
        gameWrites(last = 3, normal, sizeof normal);
        break;
    }
    case 0x34DBCCABDC3002B3ull: {  // GET_CLOSEST_VEHICLE_NODE_WITH_HEADING(coords, &node, &heading, int, float, BOOL)
        const float node[4] = {4, 5, 6, 0}, heading = 1.5f;
        gameWrites(2, node, sizeof node);
        gameWrites(last = 3, &heading, sizeof heading);
        break;
    }
    case 0xAEF704E212175383ull: {  // GET_SHAPE_TEST_RESULT(handle, &hit, &end, &normal, &entity, BOOL)
        const uint32_t hit = 1;
        const float end[4] = {7, 8, 9, 0}, normal[4] = {0, 1, 0, 0};
        Entity e;
        e.a = 0x1111;  // PLAYER_PED_ID's
        e.b = 0x2222;
        gameWrites(1, &hit, sizeof hit);
        gameWrites(2, end, sizeof end);
        gameWrites(3, normal, sizeof normal);
        gameWrites(last = 4, &e, sizeof e);
        break;
    }
    case 0x2FAB58182347222Aull: {  // GET_MODEL_DIMENSIONS(model, &least, &greatest)
        const float least[4] = {-1, -2, -0.5f, 0}, greatest[4] = {1, 2, 1.5f, 0};
        gameWrites(1, least, sizeof least);
        gameWrites(last = 2, greatest, sizeof greatest);
        break;
    }
    case 0x9CD285459F2C40F9ull: {  // GET_VEHICLE_COLOURS(vehicle, &first, &second)
        const uint32_t first = 12, second = 34;
        gameWrites(2, &first, sizeof first);
        gameWrites(last = 3, &second, sizeof second);
        break;
    }
    default: return false;
    }
    g_afterPointers.assign(g_pushed + last + 1, g_pushed + std::max(g_pushedN, last + 1));
    g_cells[0] = 1;
    return true;
}

// The natives, and what the untyped arguments of the named ones are, as scripts.cpp has them.
struct NativeRow {
    const char* name;
    uint64_t id;
    char ret;
    const char* args;
};
const NativeRow kNatives[] = {
#include "natives_fivem.inc"
};
struct AnyRow {
    const char* name;
    uint64_t id;
    const char* kinds;
};
const AnyRow kAnyArgs[] = {
#include "natives_any.inc"
};

// While `on`, the game is one that looks at what each native of kAnyArgs is handed: every address has to be memory it
// may write, and it writes there. The k-th untyped argument gets 1000 + k (an int), k + 0.5 (a float), k, k + 1, k + 2
// (a vector) or the player's ped (an entity); a reference that a native clears is cleared.
struct Walk {
    bool on = false;
    bool whole = false;  // the script gave every argument its due (kWholeCalls): the other cells are looked at too
    std::map<uint64_t, int> calls;
    std::vector<std::string> wrong;
    int32_t lastNumber = 0;  // the last blip or sequence it read through an address
} g_walk;
uint64_t g_watchedNative = 0;           // the cells of the last call of this one are kept
std::vector<uint64_t> g_watched;

int cellsOf(const char* args) {
    int n = 0;
    for (; *args; ++args) n += *args == 'e' || *args == 'v' ? 2 : 1;
    return n;
}

bool writableAt(uint64_t at, size_t n) {
    MEMORY_BASIC_INFORMATION m{};
    if (at < 0x10000 || !VirtualQuery(reinterpret_cast<const void*>(at), &m, sizeof m)) return false;
    return m.State == MEM_COMMIT && (m.Protect & (PAGE_READWRITE | PAGE_WRITECOPY)) && !(m.Protect & PAGE_GUARD) &&
           at + n <= reinterpret_cast<uint64_t>(m.BaseAddress) + m.RegionSize;
}

bool walkNative() {
    if (g_watchedNative && g_nativeId == g_watchedNative) g_watched.assign(g_pushed, g_pushed + g_pushedN);
    if (!g_walk.on) return false;
    static const std::map<uint64_t, std::pair<const AnyRow*, const char*>> rows = [] {
        std::map<uint64_t, std::pair<const AnyRow*, const char*>> out;
        for (const AnyRow& a : kAnyArgs)
            for (const NativeRow& n : kNatives)
                if (n.id == a.id) out[a.id] = {&a, n.args};
        return out;
    }();
    const auto row = rows.find(g_nativeId);
    if (row == rows.end()) return false;
    const auto [any, args] = row->second;
    const auto wrong = [name = any->name](int k, const std::string& what) {
        g_walk.wrong.push_back(std::string(name) + (k ? ", untyped argument " + std::to_string(k) : "") + ": " + what);
    };
    ++g_walk.calls[g_nativeId];
    if (std::strchr("#?!", any->kinds[0])) {
        wrong(0, "the game was asked, and it is one that may not be");
        return true;
    }
    if (g_pushedN != cellsOf(args)) wrong(0, std::to_string(g_pushedN) + " cells, not " + std::to_string(cellsOf(args)));
    const Entity ped{0x1111, 0x2222};  // PLAYER_PED_ID's
    int cell = 0, k = 0;
    for (const char* a = args; *a; cell += *a == 'e' || *a == 'v' ? 2 : 1, ++a) {
        const uint64_t v = g_pushed[cell];
        if (*a != 'a') {
            const float given[4] = {1, 2, 3, 0};
            const float f = 1.5f;
            const bool same = *a == 'e' ? !memcmp(&g_pushed[cell], &ped, sizeof ped)
                            : *a == 'v' ? !memcmp(&g_pushed[cell], given, sizeof given)
                            : *a == 'f' ? !memcmp(&v, &f, sizeof f) && !(v >> 32)
                                        : v == (*a == 'b' ? 1u : 3u);
            if (g_walk.whole && !same) wrong(0, std::string("cell ") + std::to_string(cell) + " (" + *a + ") is not what the script gave");
            continue;
        }
        const char kind = any->kinds[k++];
        if (kind == '0') {
            if (v) wrong(k, "not 0");
            continue;
        }
        if (kind == 'a') {  // what the script gave: the text's copy, or a number
            if (g_walk.whole ? !writableAt(v, 1) || std::strcmp(reinterpret_cast<const char*>(v), "text")
                             : v > 0xFFFFFFFFull && !writableAt(v, 1)) wrong(k, "not what the script gave");
            continue;
        }
        if (!writableAt(v, kind == 's' ? 1 : 16)) {
            wrong(k, "the address names nothing");
            continue;
        }
        void* at = reinterpret_cast<void*>(v);
        switch (kind) {
        case 'I':
            memcpy(&g_walk.lastNumber, at, sizeof g_walk.lastNumber);
            if (g_walk.whole && g_walk.lastNumber != 55) wrong(k, "it holds " + std::to_string(g_walk.lastNumber) + ", not what the script gave");
            [[fallthrough]];
        case 'i': {
            const int32_t out = 1000 + k;
            memcpy(at, &out, sizeof out);
            break;
        }
        case 'f': {
            const float out = static_cast<float>(k) + 0.5f;
            memcpy(at, &out, sizeof out);
            break;
        }
        case 'v': {
            const float out[4] = {static_cast<float>(k), static_cast<float>(k + 1), static_cast<float>(k + 2), 0};
            memcpy(at, out, sizeof out);
            break;
        }
        case 'e': memcpy(at, &ped, sizeof ped); break;
        case 'E':
            if (memcmp(at, &ped, sizeof ped)) wrong(k, "it does not hold the entity's reference");
            memset(at, 0, sizeof ped);
            break;
        case 's':
            if (g_walk.whole && std::strcmp(static_cast<const char*>(at), "text")) wrong(k, "not the text the script gave");
            break;
        default: wrong(k, "natives_any.inc has a letter this test does not know");
        }
    }
    g_cells[0] = 1;
    return true;
}
}  // namespace

VH_API void nativeInit(uint64_t id) {
    g_nativeId = id;
    g_pushedN = 0;
    ++g_nativeCalls;
}
VH_API void nativePush64(uint64_t v) {
    if (g_pushedN < 32) g_pushed[g_pushedN++] = v;
}
VH_API uint64_t* nativeCall() {
    memset(g_cells, 0, sizeof g_cells);
    if (walkNative() || pointerNative()) return g_cells;
    if (g_nativeId == 0x6471F11FF69D8A77ull) {  // PLAYER_PED_ID
        g_cells[0] = 0x1111;
        g_cells[1] = 0x2222;
    } else if (g_nativeId == 0xA5AE6BE6FB06821Bull) {  // _UI_PROMPT_REGISTER_BEGIN: a prompt id
        g_cells[0] = 7;
    } else if (g_nativeId == 0x6C660BB25792A0F9ull) {  // GET_ENTITY_COORDS
        float v[4] = {-2349.1f, -5531.3f, 7.0f, 0};
        memcpy(g_cells, v, sizeof v);
    } else if (g_nativeId == 0xD1F0E9882BD42914ull) {  // DOES_ENTITY_EXIST
        g_cells[0] = !g_goneEntity || g_pushed[0] != g_goneEntity;
    } else if (g_nativeId == 0xD21824F5CAB09D98ull && g_pushedN == 1) {  // IS_MODEL_A_VEHICLE
        g_modelArgs.push_back(g_pushed[0]);
    } else if (g_nativeId == 0x6DEF2C9A2589560Cull && g_pushedN == 2) {  // GET_ENTITY_MODEL
        g_cells[0] = 0xFFFFFFFF12345678ull;
    } else if (g_nativeId == 0xA03313B33C26950Bull) {  // IS_ENTITY_A_VEHICLE
        g_cells[0] = g_pushedN == 2 && g_pushed[0] >= 0x30 && g_pushed[0] <= 0x70;
    } else if (g_nativeId == 0x9D3825FF88C2ACF0ull && g_pushedN == 4 && g_pushed[2] && g_pushed[3]) {
        if (g_pushed[0] != 0x70) {  // An unavailable tank leaves the caller's out parameters untouched.
            const float capacity = 60.0f;
            memcpy(reinterpret_cast<void*>(g_pushed[2]), &capacity, sizeof capacity);
            memcpy(reinterpret_cast<void*>(g_pushed[3]), &g_fuelLevel, sizeof g_fuelLevel);
        }
    } else if (g_nativeId == 0x27AF2B2CB362AC7Bull && g_pushedN == 3) {
        ++g_fuelWrites;
        float fraction;
        memcpy(&fraction, &g_pushed[2], sizeof fraction);
        g_fuelLevel = 60.0f * fraction;
    } else if (g_nativeId == 0x865806EF0D154CE6ull) {  // TASK_HANDS_UP
        ++g_tasks;
        memcpy(g_taskPed, g_pushed, sizeof g_taskPed);
    } else if (g_nativeId == 0x42E65B68B32C7387ull) {  // DELETE_ENTITY
        ++g_deletes;
    } else if (g_nativeId == 0xF47CF152597E83EEull && g_pushedN == 2 && g_pushed[1]) {  // GET_ENTITY_PLAYER_IS_FREE_AIMING_AT
        Entity aimed;
        aimed.a = 0x5001;  // the first ped of pedTest
        aimed.b = 7;
        memcpy(reinterpret_cast<void*>(g_pushed[1]), &aimed, sizeof aimed);
        g_cells[0] = 1;
    } else if (g_nativeId == 0x2591839EDC08B3D0ull || g_nativeId == 0x09692FFDAAB262ACull) {
        g_cells[0] = 100 + static_cast<uint64_t>(++g_blipsAdded);
    } else if ((g_nativeId == 0xB8555AB50D3C3625ull || g_nativeId == 0xC1E34A625065B4E0ull) && g_pushedN) {
        uint64_t* at = reinterpret_cast<uint64_t*>(g_pushed[0]);
        if (!at || *at == static_cast<uint64_t>(g_failedRemoval)) return g_cells;
        g_lastRemoved = *at;
        *at = 0;
        ++g_blipsRemoved;
    }
    return g_cells;
}
VH_API BOOL nativeExists(uint64_t) { return TRUE; }
// SetGameKeyboardBlocked asks ViceHook to block the game's keys each frame; nothing to block here.
VH_API void blockGameInput(uint32_t) {}

namespace {

SOCKET g_s = INVALID_SOCKET;
sockaddr_in g_server{};
int g_id = -1;
RelSend g_tx;
RelRecv g_rx;
std::vector<uint8_t> g_blob;
uint8_t g_blobKind = 0;
int g_errors = 0;
int g_shotBusy = 0;
int g_shotAnswers = 0;  // TakeVidinoScreenshot answers seen by the drawing test
int g_blobs[32] = {};
int g_rels = 0;
int g_prompts = 0;  // prompts the scripts registered (native_prompts saw them)

void send(const Writer& w) {
    sendto(g_s, reinterpret_cast<const char*>(w.b.data()), static_cast<int>(w.b.size()), 0,
           reinterpret_cast<const sockaddr*>(&g_server), sizeof g_server);
}

void sendBlob(uint8_t kind, const std::vector<uint8_t>& body) {
    size_t off = 0;
    do {
        size_t n = std::min(kMaxData, body.size() - off);
        Item it;
        it.kind = ITEM_BLOB;
        it.blobKind = kind;
        it.more = off + n < body.size() ? 1 : 0;
        it.data.assign(body.begin() + off, body.begin() + off + n);
        g_tx.push(it);
        off += n;
    } while (off < body.size());
}

void receive() {
    uint8_t buf[1500];
    for (;;) {
        int n = recv(g_s, reinterpret_cast<char*>(buf), sizeof buf, 0);
        if (n < 3) break;
        Reader r{buf + 3, static_cast<size_t>(n - 3)};
        switch (buf[2]) {
        case WELCOME: {
            uint16_t got = r.get<uint16_t>();
            if (r.ok && g_id < 0) {
                g_id = got;
                printf("welcome, id %d\n", g_id);
                sendBlob(14, {});  // HELLO_LATENT
                if (scripts::caching()) {  // as vidino.asi: only the files that are not in VIDINO_CACHE_DIR come
                    const auto seal = scripts::sealHello();
                    if (!seal.empty()) sendBlob(61, seal);  // HELLO_SEAL
                    sendBlob(32, {});                       // HELLO_CACHE
                }
                if (scripts::javascript()) sendBlob(50, {});
                if (scripts::csharp()) sendBlob(51, {});
                sendBlob(1, {});   // HELLO_SCRIPTS
            }
            break;
        }
        case REFUSE:
            printf("refused: %s\n", r.str().c_str());
            exit(2);
        case REL: {
            uint32_t sq = r.get<uint32_t>();
            Item it = r.item();
            ++g_rels;
            if (!r.ok) { printf("bad REL item kind %u\n", it.kind); break; }
            for (const Item& got : g_rx.onRel(sq, std::move(it))) {
                if (got.kind != ITEM_BLOB) continue;
                if (g_blobKind != got.blobKind) {
                    g_blob.clear();
                    g_blobKind = got.blobKind;
                }
                g_blob.insert(g_blob.end(), got.data.begin(), got.data.end());
                if (!got.more) {
                    std::vector<uint8_t> body;
                    body.swap(g_blob);
                    g_blobKind = 0;
                    if (got.blobKind < 32) ++g_blobs[got.blobKind];
                    scripts::onBlob(got.blobKind, body);
                }
            }
            break;
        }
        case ACK: {
            uint32_t upto = r.get<uint32_t>(), mask = r.get<uint32_t>();
            if (r.ok) g_tx.onAck(upto, mask);
            break;
        }
        default: break;
        }
    }
}

void putTestString(std::vector<uint8_t>& out, const std::string& s) {
    out.push_back(static_cast<uint8_t>(s.size()));
    out.push_back(static_cast<uint8_t>(s.size() >> 8));
    out.insert(out.end(), s.begin(), s.end());
}

// What a server sends of a resource, piece by piece: a file, a file of which only the hash comes (the game asks for it
// and waits), START with its scripts, and STOP.
void sendTestFile(const std::string& name, const std::string& path, const std::string& content) {
    std::vector<uint8_t> file;
    putTestString(file, name);
    putTestString(file, path);
    file.insert(file.end(), content.begin(), content.end());
    scripts::onBlob(3, file);
}

void announceTestFile(const std::string& name, const std::string& path) {
    std::vector<uint8_t> ref;
    putTestString(ref, name);
    putTestString(ref, path);
    ref.insert(ref.end(), 36, 1);  // its hash and its size
    scripts::onBlob(33, ref);
}

void sendTestStart(const std::string& name, const std::vector<std::string>& list) {
    std::vector<uint8_t> start;
    putTestString(start, name);
    for (const auto& path : list) putTestString(start, path);
    scripts::onBlob(4, start);
}

void sendTestStop(const std::string& name) { scripts::onBlob(5, std::vector<uint8_t>(name.begin(), name.end())); }

// A resource of several files (path, content); the .lua ones under `resource/` are its client scripts, in that order.
void startTestFiles(const std::string& name, const std::vector<std::pair<std::string, std::string>>& files) {
    std::vector<std::string> list;
    for (const auto& [path, content] : files) {
        sendTestFile(name, path, content);
        if (path.rfind("resource/", 0) == 0) list.push_back(path);
    }
    sendTestStart(name, list);
}

void startTestResource(const std::string& name, const std::string& code) {
    sendTestFile(name, "client.lua", code);
    sendTestStart(name, {"client.lua"});
}

int npcOutfitTest() {
    scripts::Env env;
    static bool passed = false;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
        if (std::strstr(line, "outfit assertions passed")) passed = true;
    };
    using Rows = std::vector<std::array<uint32_t, 3>>;
    env.sharedNpcs = []() { return std::vector<scripts::Env::Npc>{{72, Entity{1, 2}}}; };
    env.npcOutfit = [](uint16_t net, uint32_t hash, uint32_t variant, uint32_t slot, Rows& rows) -> const char* {
        if (net != 72) return "not owner";
        if (!hash) rows = {{0xAAAAFFFF, 0xDEADBEEF, 0x1B3E549C}};
        else if (hash != 0xAAAAFFFF || variant != 0xDEADBEEF || slot != 0x1B3E549C) return "changed";
        return nullptr;
    };
    scripts::init(env, ".");
    startTestResource("wardrobe", R"lua(
        assert(GetSharedNpcs()[72] > 0)
        local item = GetSharedNpcOutfit(72)[1]
        assert(item.hash == 0xAAAAFFFF and item.variant == 0xDEADBEEF and item.category == 0x1B3E549C)
        local missing, why = GetSharedNpcOutfit(73)
        assert(missing == nil and why == 'not owner')
        local remove = RemoveSharedNpcOutfitPiece
        assert(not pcall(GetSharedNpcOutfit, 65536))
        assert(not pcall(remove, 0, 1, 0, 1))
        assert(not pcall(remove, 72, 0, 0, 1))
        assert(not pcall(remove, 72, 1, -1, 1))
        assert(not pcall(remove, 72, 1, 0, 0x100000000))
        assert(not pcall(remove, 72, 1, 0, 0))
        assert(not remove(73, item.hash, item.variant, item.category))
        assert(not remove(72, item.hash, 0, item.category))
        assert(remove(72, item.hash, item.variant, item.category))
        print('outfit assertions passed')
    )lua");
    scripts::reset();
    return passed && !g_errors ? 0 : 1;
}

int languageTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    scripts::init(env, ".");
    SetEnvironmentVariableA("VIDINO_LAUNCHER_LANGUAGE", nullptr);
    startTestResource("automatic", "assert(GetPlayerLanguage() == nil)");
    SetEnvironmentVariableA("VIDINO_LAUNCHER_LANGUAGE", "pt-BR");
    startTestResource("explicit", "assert(GetPlayerLanguage() == 'pt-BR')");
    SetEnvironmentVariableA("VIDINO_LAUNCHER_LANGUAGE", "invalid/value");
    startTestResource("invalid", "assert(GetPlayerLanguage() == nil)");
    return g_errors ? 1 : 0;
}

bool blipFilterTest() {
    using namespace blip_legend::detail;
    uint32_t values[4] = {0x50E51B78};
    Keys keys{4, 1, values};
    blip_legend::Membership m;
    if (filter(keys, true, m) || !m.tagged || filter(keys, true, m)
        || keys.count != 2 || values[1] != kPersonalKey) return false;
    values[keys.count++] = 123;
    if (filter(keys, false, m) || m.tagged || filter(keys, false, m)
        || keys.count != 2 || values[0] != 0x50E51B78 || values[1] != 123) return false;
    // A pre-existing key belongs to the game. Neither toggle can remove it.
    values[keys.count++] = kPersonalKey;
    if (filter(keys, true, m) || m.tagged || filter(keys, false, m) || keys.count != 3) return false;
    keys.count = keys.capacity + 1;
    return filter(keys, true, m) != nullptr;
}

int blipNameTest() {
    if (!blipFilterTest()) return 1;
    const float limits[4] = {64, 1, 128, 1};
    float icon[2] = {};
    for (float scale : {1.5f, 1.5f, 1.0f}) {
        if (!blip_scale::compute(96, 64, limits, scale, icon)
            || std::abs(icon[0] - scale * 2 / 3) > 0.00001f || icon[1] != scale) return 1;
    }
    if (blip_scale::compute(0, 0, limits, 1, icon) || blip_scale::valid(0) || blip_scale::valid(4.01f)) return 1;
    static bool completed = false;
    static bool recycled = false;
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
        if (std::strstr(line, "blip name checks passed")) completed = true;
        if (std::strstr(line, "blip ownership checks passed")) recycled = true;
    };
    scripts::init(env, ".");
    // No loaded game. Valid arguments reach the build guard, malformed ones never reach game code.
    g_failedRemoval = 103;
    startTestResource("blip_names", R"lua(
        local pin = BlipAddForCoords(123, 1, 2, 3)
        assert(pin == 101)
        local function mapError(expected, ok, reason)
            assert(ok == false and reason == expected, tostring(reason))
        end
        mapError("invalid_icon", CreateMapCategory("shops", "Shops", {}))
        mapError("invalid_icon", SetMapCategoryIcon("shops", nil))
        for _, key in ipairs({false, 0.5, "", "123", "0x", "0xZZ", "0xABCXYZ", "0x10000000000000000",
                               "bad\0name", "a/b", string.rep("a", 129)}) do
            mapError("invalid_icon", SetMapCategoryIcon("shops", key))
            mapError("invalid_icon", CreateMapCategory("shops", "Shops", key))
        end
        for _, key in ipairs({0, -1, 0x100000000, 0x9F9F2856EB95939E, "0xEF408E04", "0X9F9F2856EB95939E",
                               "app_icon_police_scanner"}) do
            mapError("map_unavailable", SetMapCategoryIcon("shops", key))
            mapError("map_unavailable", CreateMapCategory("shops", "Shops", key))
        end
        mapError("invalid_highlight", SetMapCategoryHighlighted("shops", 1))
        mapError("map_unavailable", SetMapCategoryHighlighted("shops", true))
        mapError("map_unavailable", SetMapCategoryIcon("shops", 0xEF408E04))
        assert(SetMapCategoryIconColor and SetMapCategoryHighlightColor)
        for _, setColor in ipairs({SetMapCategoryIconColor, SetMapCategoryHighlightColor}) do
            mapError("invalid_color", setColor("shops"))
            for _, value in ipairs({-1, 0x1000000, 0xFFFFFFFF, 0.5, "123", false}) do
                mapError("invalid_color", setColor("shops", value))
            end
            mapError("map_unavailable", setColor("shops", 0))
            mapError("map_unavailable", setColor("shops", 0xFFFFFF))
            mapError("map_unavailable", setColor("shops", nil))
        end
        mapError("invalid_visibility", SetMapCategoryVisible("story", 1))
        mapError("invalid_parent", SetBlipMapGroup(pin, false))
        mapError("not_owned", SetBlipMapGroup(102, "shops"))
        mapError("map_unavailable", CreateMapCategory("shops", "Shops"))
        mapError("map_unavailable", CreateMapGroup("shops", "food", "Food"))
        mapError("map_unavailable", AddMapHeading("shops", "Food"))
        mapError("map_unavailable", SetBlipMapGroup(pin, nil))
        mapError("map_unavailable", RemoveMapCategory("shops"))
        mapError("invalid_handle", SetBlipDescription(0, "Opening hours"))
        mapError("not_owned", SetBlipDescription(102, "Opening hours"))
        mapError("invalid_text", SetBlipDescription(pin, false))
        mapError("invalid_text", SetBlipDescription(pin, "~n~"))
        mapError("invalid_icon", SetBlipDescription(pin, "Open", "other"))
        mapError("unsupported", SetBlipDescription(pin, "Open", "cash"))
        mapError("unsupported", SetBlipDescription(pin, ""))
        local function fails(id, text, expected)
            local ok, why = SetBlipCustomName(id, text)
            assert(ok == false and why == expected, tostring(why))
        end
        for _,id in ipairs({0, -1, 1.5, 0x100000001, false, "42"}) do
            fails(id, "Bank", "invalid_handle")
        end
        for _,text in ipairs({false, 42, {}, "", "  ", "~red~", '"', "a\0b", "\n",
                              "\xC0\x80", "\xED\xA0\x80", "\u{2028}", "\u{2029}", string.rep("Ä", 33)}) do
            fails(pin, text, "invalid_text")
        end
        fails(pin, "Café", "unsupported")
        fails(pin, string.rep("Ä", 32), "unsupported")
        local function rejects(fn, id, value, reason)
            local ok, why = fn(id, value)
            assert(ok == false and why == reason, tostring(why))
        end
        for _,id in ipairs({0, -1, 1.5, 0x100000001, false, "42"}) do
            rejects(SetBlipIconScale, id, 1, "invalid_handle")
            rejects(SetBlipInLegend, id, true, "invalid_handle")
        end
        for _,scale in ipairs({false, 0/0, math.huge, -1, 0, 0.09, 4.1, "2"}) do
            rejects(SetBlipIconScale, pin, scale, "invalid_scale")
        end
        for _,value in ipairs({1, 0, "true", {}}) do
            rejects(SetBlipInLegend, pin, value, "invalid_visibility")
        end
        rejects(SetBlipInLegend, pin, nil, "invalid_visibility")
        rejects(SetBlipInLegend, pin, true, "unsupported")
        rejects(SetBlipInLegend, pin, false, "unsupported")
        rejects(SetBlipIconScale, pin, 0.1, "unsupported")
        rejects(SetBlipIconScale, pin, 4, "unsupported")
        RemoveBlip(Citizen.PointerValueIntInitialized(pin))
        fails(pin, "Bank", "not_owned")
        rejects(SetBlipInLegend, pin, true, "not_owned")
        rejects(SetBlipIconScale, pin, 1, "not_owned")
        local second = Citizen.InvokeNative(0x09692FFDAAB262AC, 123, 1, 2, 3)
        assert(second == 102)
        rejects(SetBlipInLegend, second, true, "unsupported")
        Citizen.InvokeNative(0xC1E34A625065B4E0, Citizen.PointerValueIntInitialized(second), nil)
        rejects(SetBlipInLegend, second, true, "not_owned")
        local retained = BlipAddForCoords(123, 1, 2, 3)
        RemoveBlip(Citizen.PointerValueIntInitialized(retained))
        rejects(SetBlipIconScale, retained, 1, "unsupported")
        AddEventHandler("test:recycled", function()
            rejects(SetBlipInLegend, retained, true, "not_owned")
            print("blip ownership checks passed")
        end)
        print("blip name checks passed")
    )lua");
    g_failedRemoval = 0;
    g_blipsAdded = 2;  // simulate reuse of the exact same handle
    startTestResource("other_resource", R"lua(
        local ok, why = SetBlipIconScale(103, 1)
        assert(not ok and why == "not_owned")
        ok, why = SetBlipCustomName(103, "Bank")
        assert(not ok and why == "not_owned")
        ok, why = SetBlipInLegend(103, true)
        assert(not ok and why == "not_owned")
        assert(BlipAddForCoords(123, 1, 2, 3) == 103)
        ok, why = SetBlipInLegend(103, true)
        assert(not ok and why == "unsupported")
        TriggerEvent("test:recycled")
    )lua");
    scripts::reset();
    return completed && recycled && !g_errors ? 0 : 1;
}

int sessionTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    scripts::init(env, ".");
    startTestResource("session_no_provider", R"lua(
        assert(GetCurrentServerEndpoint() == nil)
        assert(GetGameBuildNumber() == 0)
    )lua");
    scripts::reset();

    static std::string peer;
    env.serverEndpoint = []() { return peer; };
    env.gameBuild = []() -> uint32_t { return 1794606036u; };
    scripts::init(env, ".");
    startTestResource("session_test", R"lua(
        assert(GetCurrentServerEndpoint() == nil)
        assert(GetGameBuildNumber() == 1794606036)
        RegisterCommand('checkpeer', function(_, args)
            assert(GetCurrentServerEndpoint() == args[1])
            assert(GetGameBuildNumber() == 1794606036)
        end, false)
    )lua");
    peer = "127.0.0.1:7788";
    if (!scripts::command("checkpeer 127.0.0.1:7788")) ++g_errors;
    peer.clear();
    if (!scripts::command("checkpeer")) ++g_errors;
    peer = "[::1]:7790";
    if (!scripts::command("checkpeer [::1]:7790")) ++g_errors;
    scripts::reset();
    std::printf(g_errors ? "session API test failed: %d\n" : "session API test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int voiceApiTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.myServerId = []() { return 42; };
    scripts::init(env, ".");
    startTestResource("voice_api", R"lua(
        MumbleSetVoiceChannel(12)
        MumbleSetVoiceTarget(1)
        MumbleAddVoiceTargetPlayer(1, PlayerId())
        MumbleAddVoiceTargetPlayer(1, 1007)
        MumbleAddVoiceTargetPlayer(1, 1008)
        MumbleAddVoiceTargetChannel(1, 9)
        RegisterCommand('removevoice', function()
            MumbleClearVoiceChannel()
            MumbleRemoveVoiceTargetPlayer(1, 1007)
        end, false)
    )lua");
    scripts::tick();
    const auto& s = voice::scripted();
    auto has = [](const auto& values, int n) {
        for (auto v : values) if (v == n) return true;
        return false;
    };
    if (!s.active || s.channel != 12 || !s.hasTarget || !has(s.targetPlayers, 42) ||
        !has(s.targetPlayers, 7) || !has(s.targetPlayers, 8) || !has(s.targetChannels, 9)) ++g_errors;
    if (!scripts::command("removevoice")) ++g_errors;
    scripts::tick();
    if (s.channel != 0 || !s.hasTarget || !has(s.targetPlayers, 42) ||
        has(s.targetPlayers, 7) || !has(s.targetPlayers, 8) || !has(s.targetChannels, 9)) ++g_errors;
    scripts::reset();
    std::printf(g_errors ? "voice API test failed: %d\n" : "voice API test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int g_quits = 0;

int boneTest() {
    scripts::Env env;
    static int applied = 0, cleared = 0;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.scanBones = [](const std::string& name, bonepreview::Scan& scan) -> unsigned {
        if (name != "bones" || scan.tagCount != 1 || scan.tags[0] != 42) return 0;
        scan.indices[0] = 1;
        scan.count = 2;
        scan.bones[0].slot = -1;
        scan.bones[1] = {3, 0, {1, 2, 3}, {0, 0, 0, 1}};
        return 9;
    };
    env.previewBones = [](const std::string& name, unsigned token, const bonepreview::Batch& b, unsigned& passes) {
        if (name != "bones" || token != 9 || b.count != 1 || b.rows[0].bone != 1 ||
            b.rows[0].delta[1] != .05f || b.rows[0].scale[2] != 2 || b.rows[0].rotation[3] != 1) return false;
        ++applied;
        passes = 12;
        return true;
    };
    env.clearBones = [](const std::string& name) { if (name == "bones") ++cleared; };
    scripts::init(env, ".");
    startTestResource("bones", R"lua(
        local token, rig, ids = GetPlayerBoneRig({42})
        assert(token == 9 and ids[1] == 1 and not rig[0])
        assert(rig[1][2] == 3 and rig[1][5] == 3 and rig[1][9] == 1)
        assert(not PreviewPlayerBones(token, {{1, 2}}))
        assert(PreviewPlayerBones(token, {{1, 0,.05,0, 1,1,2, 0,0,0,1}}) == 12)
        ClearPlayerBonePreview()
    )lua");
    scripts::reset();
    std::printf("bone test: applied %d, cleared %d, errors %d\n", applied, cleared, g_errors);
    return g_errors || applied != 1 || cleared < 2 ? 1 : 0;
}

int quitTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.quit = []() { ++g_quits; };
    scripts::init(env, ".");
    startTestResource("quitter", "ExecuteCommand('quit')");
    if (g_quits != 1) ++g_errors;
    startTestResource("own_quit", R"lua(
        RegisterCommand('quit', function() print('own quit ran') end, false)
        ExecuteCommand('quit')
    )lua");
    if (g_quits != 1) ++g_errors;
    scripts::reset();
    std::printf(g_errors ? "quit test failed: %d (quit %d times)\n" : "quit test passed\n", g_errors, g_quits);
    return g_errors ? 1 : 0;
}

int outfitReadTest() {
    scripts::Env env;
    static bool passed = false;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
        if (std::strstr(line, "outfit assertions passed")) passed = true;
    };
    using Rows = std::vector<std::array<uint32_t, 3>>;
    env.myOutfit = []() -> Rows { return {{1, 2, 3}}; };
    env.readOutfit = [](bool components, Rows& rows) -> const char* {
        static int captures = 0;
        if (components) rows = {{0xFFFFFFFFu, 0, 9}, {5, 0, 9}};
        else if (++captures == 1) rows = {{4, 5, 6}};
        else if (captures == 2) return "busy";
        return nullptr;
    };
    scripts::init(env, ".");
    startTestResource("wardrobe", R"lua(
        local live = GetPlayerOutfitNow()
        assert(#live == 1 and live[1].hash == 4 and live[1].variant == 5 and live[1].category == 6)
        local parts = GetPlayerOutfitComponents()
        assert(#parts == 2 and parts[1].hash == 0xFFFFFFFF and parts[1].variant == nil)
        assert(parts[1].category == 9 and parts[2].category == 9)
        local missing, why = GetPlayerOutfitNow()
        assert(missing == nil and why == 'busy')
        assert(#GetPlayerOutfitNow() == 0)
        assert(GetPlayerOutfit()[1].hash == 1)
        print('outfit assertions passed')
    )lua");
    scripts::reset();
    return passed && !g_errors ? 0 : 1;
}

int outfitRefsTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    scripts::init(env, ".");
    startTestResource("outfit_refs_no_provider", R"lua(
        local value, err = GetPlayerOutfitRefs()
        assert(value == nil and err == "not available")
        local ok, why = SetPlayerOutfitRefs("v1:sample")
        assert(ok == false and why == "not available")
        assert(GetPlayerOutfitRefsState() == 0)
    )lua");
    scripts::reset();

    static int readings = 0;
    env.captureOutfitRefs = [](std::string& token) -> const char* {
        ++readings;
        if (readings == 1) { token = "v1:sample"; return nullptr; }
        if (readings == 2) return "busy";
        return nullptr;  // an invalid provider response is not a successful capture
    };
    static int state = 0;
    env.wearOutfitRefs = [](const std::string& token) -> const char* {
        if (token != "v1:sample") return "not a snapshot";
        state = 1;
        return nullptr;
    };
    env.outfitRefsState = [] { return state; };
    scripts::init(env, ".");
    startTestResource("outfit_refs", R"lua(
        local value, err = GetPlayerOutfitRefs()
        assert(value == "v1:sample" and err == nil)
        value, err = GetPlayerOutfitRefs()
        assert(value == nil and err == "busy")
        value, err = GetPlayerOutfitRefs()
        assert(value == nil and err == "capture failed")
        local ok, why = SetPlayerOutfitRefs(12)
        assert(ok == false and why == "not a snapshot")
        ok, why = SetPlayerOutfitRefs("other")
        assert(ok == false and why == "not a snapshot" and GetPlayerOutfitRefsState() == 0)
        ok, why = SetPlayerOutfitRefs("v1:sample")
        assert(ok == true and why == nil and GetPlayerOutfitRefsState() == 1)
        assert(#GetPlayerOutfit() == 0)
    )lua");
    scripts::reset();
    std::printf(g_errors ? "outfit refs API test failed: %d\n" : "outfit refs API test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int drawingTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
        // TakeVidinoScreenshot with no game frame drawn on: answered through its callback, with no picture.
        if (std::strstr(line, "shot busy")) ++g_shotBusy;
        if (std::strstr(line, "shot answer: nil not drawn")) ++g_shotAnswers;
    };
    env.measureResourceText = [](const std::string& text, float size) { return static_cast<float>(text.size()) * size; };
    env.enabled = false;
    scripts::init(env, ".");
    startTestResource("scripts_off", "DrawVidinoRect(0, 0, 1, 1, 0, 1)");
    if (scripts::running() != 0 || !scripts::drawCommands().empty()) ++g_errors;
    scripts::reset();

    env.enabled = true;
    scripts::init(env, ".");
    scripts::beginDrawFrame();
    startTestResource("first", R"lua(
        assert(MeasureVidinoText("abc", 10, "plain") == 30)
        assert(PressVidinoPhoneButton() == false)  -- no game: nothing to press
        -- The names from before VI-DINO (docs/RENAME.md), the game's own functions included.
        assert(IsVimp() and MeasureVimpText == MeasureVidinoText and DrawVimpRect == DrawVidinoRect and VimpBuildingDoor == VidinoBuildingDoor)
        assert(PressVimpPhoneButton == PressVidinoPhoneButton and TakeVimpScreenshot == TakeVidinoScreenshot and GetVimpServerTime)
        assert(not pcall(MeasureVidinoText, "x", 10, "plain\0bad"))
        assert(not pcall(MeasureVidinoText, string.rep("a", 257), 10, "plain"))
        assert(not pcall(DrawVidinoText, "a\0b", 0, 0, 10, "plain", 0, 1, 0))
        assert(not pcall(DrawVidinoRect, 0/0, 0, 1, 1, 0, 1))
        assert(not pcall(DrawVidinoRect, 0, 0, -1, 1, 0, 1))
        assert(not pcall(DrawVidinoRect, 0, 0, 1, 1, 0, 2))
        assert(not pcall(DrawVidinoText, "a", 0, 0, 10, "plain", 0, 1, 3))
        DrawVidinoRect(1, 2, 30, 40, 0xabcdef, 0.5)
        DrawVidinoText("hello", 3, 4, 12, "plain", 0xffffff, 1, 2)
        AddEventHandler("onResourceStop", function() DrawVidinoRect(0, 0, 1, 1, 0, 1) end)
    )lua");
    startTestResource("second", "DrawVidinoRect(5, 6, 7, 8, 0, 1)");
    const auto& cmds = scripts::drawCommands();
    if (cmds.size() != 3 || cmds[0].resource != "first" || cmds[0].kind != resource_draw::Command::Rect ||
        cmds[0].width != 30 || cmds[1].text != "hello" || cmds[1].align != 2 || cmds[2].resource != "second") ++g_errors;
    scripts::onBlob(5, std::vector<uint8_t>{'f','i','r','s','t'});
    if (cmds.size() != 1 || cmds[0].resource != "second") ++g_errors;
    scripts::beginDrawFrame();
    if (!cmds.empty()) ++g_errors;
    startTestResource("limit", R"lua(
        for i = 1, 256 do MeasureVidinoText("x", 10, "plain") end
        assert(not pcall(DrawVidinoRect, 0, 0, 1, 1, 0, 1))
    )lua");
    if (!cmds.empty()) ++g_errors;
    scripts::reset();
    startTestResource("reset_limit", "assert(not pcall(DrawVidinoRect, 0, 0, 1, 1, 0, 1))");
    scripts::beginDrawFrame();
    startTestResource("again", R"lua(
        for i = 1, 256 do DrawVidinoRect(0, 0, 1, 1, 0, 1) end
        assert(not pcall(MeasureVidinoText, "x", 10, "plain"))
    )lua");
    if (cmds.size() != 256) ++g_errors;
    scripts::reset();
    if (!cmds.empty()) ++g_errors;

    // Stopping a resource must release all slots immediately, even before a tick.
    startTestResource("camera", R"lua(
        for i = 1, 8 do
            assert(TakeVidinoScreenshot(function() error("stale capture") end) > 0)
        end
        assert(TakeVidinoScreenshot() == 0)
    )lua");
    scripts::onBlob(5, std::vector<uint8_t>{'c','a','m','e','r','a'});

    // Screenshots: no game here, so each one is answered with an error, once, to the resource that asked.
    startTestResource("camera", R"lua(
        local function answer(data, err)
            print("shot answer: " .. tostring(data) .. " " .. ((err or ""):find("not drawn") and "not drawn" or tostring(err)))
        end
        assert(TakeVidinoScreenshot({ width = 640, quality = 0.8 }, answer) > 0)
        assert(TakeVidinoScreenshot(answer) > 0)
        for i = 1, 6 do assert(TakeVidinoScreenshot({ width = 0/0 }) > 0) end
        local returned = false
        assert(TakeVidinoScreenshot(function(data, err)
            assert(returned and data == nil and err:find("too many"))
            print("shot busy")
        end) == 0)
        returned = true
    )lua");
    scripts::tick();
    scripts::tick();
    if (g_shotAnswers != 2 || g_shotBusy != 1) {
        std::printf("screenshots: %d answers, 2 expected\n", g_shotAnswers);
        ++g_errors;
    }
    // A server says its convars by the names they had before VI-DINO (proto/src/names.rs); a script reads them by either.
    scripts::onBlob(7, std::vector<uint8_t>{11, 0, 'v', 'i', 'm', 'p', '_', 't', 'e', 's', 't', '_', 'x', 3, 0, 'y', 'e', 's'});
    startTestResource("convars", "assert(GetConvar('vidino_test_x', '') == 'yes' and GetConvar('vimp_test_x', '') == 'yes')");
    if (scripts::serverConvar("vidino_test_x") != "yes") ++g_errors;
    scripts::reset();
    std::printf(g_errors ? "drawing test failed: %d\n" : "drawing test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int g_blocked = 0, g_settings = 0, g_pauses = 0;

int pauseTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.blockPause = []() { ++g_blocked; };
    env.openFrontend = [](bool settings) { ++(settings ? g_settings : g_pauses); };
    scripts::init(env, ".");
    startTestResource("pause", R"lua(
        DisableControlAction(0, 200, true)
        DisableControlAction(0, 199, true)
        DisableControlAction(0, 200, false)
        DisableControlAction(0, 21, true)
        ActivateFrontendMenu(GetHashKey('FE_MENU_VERSION_LANDING_KEYMAPPING_MENU'), false, -1)
        ActivateFrontendMenu(GetHashKey('FE_MENU_VERSION_LANDING_MENU'), false, -1)
        ActivateFrontendMenu(GetHashKey('FE_MENU_VERSION_MP_PAUSE'), false, -1)
    )lua");
    if (g_blocked != 2 || g_settings != 2 || g_pauses != 1) ++g_errors;
    scripts::reset();
    std::printf(g_errors ? "pause test failed: %d (blocked %d, settings %d, pause %d)\n" : "pause test passed\n", g_errors,
                g_blocked, g_settings, g_pauses);
    return g_errors ? 1 : 0;
}

// Exercise the actual Lua CreateVehicle bridge and stop notification without
// the game. The worker finishes one car before stop and another after it.
int vehicleJobsTest() {
    static scriptvehiclejobs::Registry<Entity> requests;
    static int ticket = 0, delivered = 0, plateAttempts = 0;
    static std::vector<std::pair<std::string, Entity>> abandoned;
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
        if (std::strstr(line, "viewer received")) ++delivered;
    };
    env.askVehicle = [](const std::string& res, uint64_t model, float x, float y, float z, float h) {
        if (model != 0x10B562DEC1E138AAull || x != 1 || y != 2 || z != 3 || h != 4) ++g_errors;
        return requests.ask(++ticket, res) ? ticket : 0;
    };
    env.vehicleResult = [](const std::string& res, int id, Entity* out, bool consume) {
        switch (requests.poll(id, res, *out, consume)) {
        case scriptvehiclejobs::Poll::Pending: return 0;
        case scriptvehiclejobs::Poll::Ready: return 1;
        default: return -1;
        }
    };
    env.vehicleJobsResourceStopped = [](const std::string& res) {
        for (const auto& ref : requests.stop(res)) abandoned.emplace_back(res, ref);
    };
    env.vehiclePlate = [](Entity, const std::string&, std::string&, bool& pending) {
        ++plateAttempts;
        pending = true;
        return false;
    };
    scripts::init(env, ".");
    startTestResource("invalid", R"lua(
        local function attempt()
            return CreateVehicle('0x10B562DEC1E138AA', 1, 2, 3, 4)
        end
        -- A resource's top-level chunk is managed and may yield; the intervening
        -- C callback here intentionally cannot.
        local ok, err = pcall(table.sort, {2, 1}, function() return attempt() end)
        assert(not ok and err:find('outside a thread'))
        CreateThread(function()
            -- A plain Lua coroutine is yieldable but is not owned by the VI-DINO scheduler.
            local nested, why = coroutine.resume(coroutine.create(attempt))
            assert(not nested and why:find('outside a thread'))
        end)
    )lua");
    scripts::tick();
    if (ticket != 0) ++g_errors;
    startTestResource("garage", R"lua(
        local function request()
            CreateVehicle('0x10B562DEC1E138AA', 1, 2, 3, 4)
            error('stopped garage continued')
        end
        CreateThread(request)
        CreateThread(request)
    )lua");
    scripts::tick();
    if (ticket != 2) ++g_errors;
    startTestResource("viewer", R"lua(
        -- The managed top-level resource itself remains allowed to wait.
        assert(CreateVehicle('0x10B562DEC1E138AA', 1, 2, 3, 4) > 0)
        print('viewer received')
    )lua");
    scripts::tick();
    if (ticket != 3) ++g_errors;
    Entity justReady{}, late{}, someoneElses{};
    justReady.a = 0x510; justReady.b = 3;
    late.a = 0x510; late.b = 4;
    someoneElses.a = 0x550; someoneElses.b = 1;
    if (!requests.complete(1, justReady, 1)) ++g_errors;
    scripts::onBlob(5, std::vector<uint8_t>{'g', 'a', 'r', 'a', 'g', 'e'});
    if (abandoned.size() != 1 || abandoned.front().first != "garage" || !(abandoned.front().second == justReady)) ++g_errors;
    if (requests.complete(2, late, 2) || !requests.complete(3, someoneElses, 2)) ++g_errors;
    for (int i = 0; i < 5; ++i) scripts::tick();
    startTestResource("dealer", R"lua(
        CreateVehicle('0x10B562DEC1E138AA', 1, 2, 3, 4, 'TEST')
        error('stopped dealer continued')
    )lua");
    scripts::tick();
    if (ticket != 4 || !requests.complete(4, late, 3)) ++g_errors;
    scripts::tick();
    if (plateAttempts != 1) ++g_errors;
    scripts::onBlob(5, std::vector<uint8_t>{'d', 'e', 'a', 'l', 'e', 'r'});
    if (abandoned.size() != 2 || abandoned.back().first != "dealer" || !(abandoned.back().second == late)) ++g_errors;
    scripts::reset();
    if (abandoned.size() != 2 || delivered != 1) ++g_errors;
    std::printf(g_errors ? "vehicle jobs test failed: %d\n" : "vehicle jobs test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int g_pedAsks = 0, g_pedAnims = 0, g_pedDeletes = 0, g_pedTicks = 0;
bool g_pedFar = false;
std::string g_pedStops;

// CreatePed and what a shop's clerk needs, the game answered by stubs: ticket n is made as ped 0x5000 + n on the third
// look, and ticket 3 is refused.
int pedTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.askPed = [](const std::string& res, uint64_t model, float x, float y, float z, float heading) {
        if (res != "shop" || x != 1.0f || y != 2.0f || z != 3.0f || heading != 1.5f) ++g_errors;
        // The story character's name and key are the same model (gear.h, kJason).
        if (model != 0xFBF1DAE41545B75Dull) ++g_errors;
        g_pedTicks = 0;
        return ++g_pedAsks;
    };
    env.vehicleResult = [](const std::string& res, int ticket, Entity* out, bool) {
        if (res != "shop") ++g_errors;
        if (++g_pedTicks < 3) return 0;
        if (ticket == 3) return -1;
        out->a = 0x5000 + static_cast<uint64_t>(ticket);
        out->b = 7;
        return 1;
    };
    env.pedsResourceStopped = [](const std::string& res) { g_pedStops += res + ";"; };
    env.deletePed = [](Entity e) {
        if (e.b != 7) return false;
        ++g_pedDeletes;
        g_goneEntity = e.a;
        return true;
    };
    env.pedTakesOrders = [](Entity e) { return e.b != 7 || !g_pedFar; };
    env.playPedAnim = [](Entity e, uint32_t dict, uint32_t clip, int ms) -> const char* {
        if (e.b != 7) return "not a ped CreatePed made";
        if (!dict || !clip || ms != (g_pedAnims ? 1500 : -1)) ++g_errors;
        ++g_pedAnims;
        return nullptr;
    };
    scripts::init(env, ".");
    startTestResource("no_thread", R"lua(
        local function isVehicle(key) return Citizen.InvokeNative(0xD21824F5CAB09D98, key) end
        local ped = PlayerPedId()
        local model = Citizen.InvokeNative(0x6DEF2C9A2589560C, ped)
        assert(math.type(model) == 'integer' and model == 0xffffffff12345678)
        assert(GetEntityModel(ped) == model)
        IsModelAVehicle(model)       -- return-to-argument round-trip, not just a literal
        isVehicle(0xffffffff7fffffff) -- just below signed int32
        isVehicle(-2147483648)       -- legacy signed JOAAT
        isVehicle(-1)                -- legacy signed JOAAT
        isVehicle(0xffffffff)        -- legacy unsigned JOAAT
        isVehicle(0x100000000)       -- just above unsigned int32
        isVehicle(0x8000000000000000)
        isVehicle('0xffffffff80000000') -- explicit 64-bit key in the ambiguous range
        isVehicle('0xffffffffffffffff') -- explicit 64-bit key, not signed JOAAT -1
        -- A coroutine of the script's own is no thread: an error, and no ped asked for that nobody would get.
        local ok, err = pcall(coroutine.wrap(function() CreatePed(4, 'player_story000_01', 1, 2, 3, 1.5) end))
        assert(not ok and err:find('outside a thread'))
    )lua");
    if (g_pedAsks) ++g_errors;
    if (g_modelArgs != std::vector<uint64_t>{0xFFFFFFFF12345678ull, 0xFFFFFFFF7FFFFFFFull, 0x80000000ull,
            0xFFFFFFFFull, 0xFFFFFFFFull, 0x100000000ull, 0x8000000000000000ull, 0xFFFFFFFF80000000ull,
            0xFFFFFFFFFFFFFFFFull}) {
        std::printf("FAIL: named or raw model native lost hash bits\n");
        ++g_errors;
    }
    startTestResource("shop", R"lua(
        CreateThread(function()
            clerk = CreatePed(4, 'player_story000_01', 1, 2, 3, 1.5, false, true)
            assert(clerk > 0 and DoesEntityExist(clerk))
            local other = CreatePed(4, '0xFBF1DAE41545B75D', vector3(1.0, 2.0, 3.0), 1.5)
            assert(other > 0 and other ~= clerk)
            assert(CreatePed(4, 0xFBF1DAE41545B75D, 1.0, 2.0, 3.0, 1.5) == 0)  -- the game refused it

            local aiming, at = GetEntityPlayerIsFreeAimingAt(PlayerId())
            assert(aiming == true and at == clerk)
            aiming, at = GetEntityPlayerIsFreeAimingAt(PlayerId(), Citizen.PointerValueEntity())
            assert(aiming == true and at == clerk)

            SetBlockingOfNonTemporaryEvents(clerk, true)
            TaskHandsUp(clerk, 5000, PlayerPedId(), -1, true)
            TaskCower(clerk, 5000)
            assert(TaskPlayAnim(clerk, 'dict', 'clip', 8.0, -8.0, -1, 1, 0, false, false, false) == true)
            assert(TaskPlayAnim(clerk, 'dict', 'clip', 8.0, -8.0, 1500.0, 1) == true)
            local ok, why = TaskPlayAnim(PlayerPedId(), 'dict', 'clip', 8.0, -8.0, -1, 1)
            assert(ok == false and why == 'not a ped CreatePed made')
            assert(TaskPlayAnim(clerk, nil, 'clip') == false)
            ClearPedTasks(clerk)
            DeletePed(other)
            DeletePed(other)  -- gone already: nothing
            assert(not DoesEntityExist(other))
            DeleteEntity(GetVehiclePedIsUsing(0))  -- no entity: nothing
            print('shop done')
        end)
        RegisterCommand('far', function() TaskHandsUp(clerk, 5000, 0, -1, false) end, false)
    )lua");
    for (int i = 0; i < 30; ++i) scripts::tick();
    auto expect = [](bool ok, const char* what) {
        if (ok) return;
        std::printf("FAIL: %s\n", what);
        ++g_errors;
    };
    expect(g_pedAsks == 3, "three peds asked for");
    expect(g_tasks == 1 && g_taskPed[0] == 0x5001 && g_taskPed[1] == 7, "hands up went to the clerk");
    expect(g_pedAnims == 2, "two animations played");
    expect(g_pedDeletes == 1 && g_deletes == 0, "a ped is deleted once, as a ped");
    g_pedFar = true;
    scripts::command("far");
    expect(g_tasks == 1, "no task for a ped that cannot take one");
    g_pedFar = false;
    scripts::command("far");
    expect(g_tasks == 2, "and again once it can");
    scripts::onBlob(5, std::vector<uint8_t>{'s', 'h', 'o', 'p'});
    expect(g_pedStops == "shop;", "its peds go when the resource stops");
    scripts::reset();
    expect(g_pedStops == "shop;no_thread;", "and when the player leaves");
    std::printf(g_errors ? "ped test failed: %d\n" : "ped test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

// natives_any.inc against the native table: every named native with an untyped argument has its row, and its row fits it.
void anyTableTest() {
    const auto wrong = [](const char* name, const char* what) {
        std::printf("FAIL: %s: %s\n", name, what);
        ++g_errors;
    };
    std::map<uint64_t, const AnyRow*> rows;
    for (const AnyRow& a : kAnyArgs)
        if (!rows.emplace(a.id, &a).second) wrong(a.name, "two rows in natives_any.inc");
    std::map<uint64_t, const NativeRow*> named;
    for (const NativeRow& n : kNatives)
        if (std::strncmp(n.name, "N_0x", 4)) named[n.id] = &n;
    size_t classified = 0, refused = 0;
    for (const NativeRow& n : kNatives) {
        if (!std::strncmp(n.name, "N_0x", 4)) {
            const auto same = named.find(n.id);  // what it was called before a contributor named it
            if (same != named.end() && std::strcmp(same->second->args, n.args)) wrong(n.name, "not the arguments it has under its name");
            continue;
        }
        const auto f = rows.find(n.id);
        const size_t untyped = static_cast<size_t>(std::count(n.args, n.args + std::strlen(n.args), 'a'));
        if (f == rows.end()) {
            // A new one: look its signature up and say what it is there, or refuse it with '?'. Do not guess.
            if (untyped) wrong(n.name, "an untyped argument (`a`) and no row in natives_any.inc");
            continue;
        }
        const AnyRow& a = *f->second;
        rows.erase(f);
        if (std::strcmp(a.name, n.name)) wrong(a.name, "natives_fivem.inc has another name for its id");
        const std::string kinds = a.kinds;
        if (kinds == "#" || kinds == "?" || kinds == "!") {
            ++refused;
            continue;
        }
        classified += untyped;
        if (kinds.size() != untyped) wrong(a.name, "not one letter for each untyped argument");
        if (kinds.empty() || kinds.find_first_not_of("ifveIEs0a") != std::string::npos) wrong(a.name, "a letter that means nothing");
        // callTyped looks at these before it builds the call, so they are the first argument.
        for (size_t k = 0; k < kinds.size(); ++k)
            if ((kinds[k] == 'E' || kinds[k] == 'I') && (k || n.args[0] != 'a')) wrong(a.name, "E and I are for a first argument");
    }
    for (const auto& [id, a] : rows) wrong(a->name, "its id is not in natives_fivem.inc");
    std::printf("untyped arguments of the named natives: %zu known, %zu natives refused\n", classified, refused);
}

// The rows of natives_any.inc for a script.
std::string anyRowsForLua() {
    std::string out = "local natives = {\n";
    for (const AnyRow& a : kAnyArgs)
        for (const NativeRow& n : kNatives)
            if (!std::strcmp(n.name, a.name)) {
                char row[256];
                std::snprintf(row, sizeof row, "{ name = '%s', id = 0x%016llX, ret = '%c', args = '%s', kinds = '%s' },\n", a.name,
                              static_cast<unsigned long long>(a.id), n.ret, n.args, a.kinds);
                out += row;
            }
    return out + "}\n";
}

// Calls a native of natives_any.inc and compares what comes back with what the game of the test (Walk) writes.
const char* const kCheckedCall = R"lua(
    local ped, failed = PlayerPedId(), {}
    local function fail(n, how, what) failed[#failed + 1] = ('%s, %s: %s'):format(n.name, how, what) end
    local function call(n, how, count, args)
        local got = table.pack(pcall(Citizen.InvokeNative, n.id, table.unpack(args, 1, count)))
        if n.kinds:find('^[#?!]') then
            if got[1] or not tostring(got[2]):find(n.name .. ' is not available: ', 1, true) then
                fail(n, how, 'no clear error, but ' .. tostring(got[2]))
            end
            return
        end
        if not got[1] then return fail(n, how, tostring(got[2])) end
        local want = {}
        for k = 1, #n.kinds do
            local kind = n.kinds:sub(k, k)
            if kind == 'i' or kind == 'I' then want[#want + 1] = 1000 + k
            elseif kind == 'f' then want[#want + 1] = k + 0.5
            elseif kind == 'v' then want[#want + 1] = vector3(k, k + 1, k + 2)
            elseif kind == 'e' then want[#want + 1] = ped
            elseif kind == 'E' then want[#want + 1] = 0 end
        end
        local before = n.ret == '-' and 1 or 2
        if got.n ~= before + #want then return fail(n, how, ('%d results, not %d'):format(got.n - 1, before - 1 + #want)) end
        for k, w in ipairs(want) do
            if got[before + k] ~= w then fail(n, how, ('result %d is %s, not %s'):format(before + k - 1, got[before + k], w)) end
        end
    end
    local function done(calls)
        assert(#failed == 0, ('%d wrong:\n%s'):format(#failed, table.concat(failed, '\n', 1, math.min(#failed, 12))))
        print(('%d natives, %d ways each'):format(#natives, calls))
    end
)lua";

// Whatever a script gives, no address handed to the game is one that names nothing.
const char* const kAnythingCalls = R"lua(
    local numbers = {}
    for i = 1, 24 do numbers[i] = i end
    local ways = { nothing = {}, numbers = numbers }
    for how, v in pairs { yes = true, no = false, zero = 0, minus = -1, ped = ped, text = 'text', float = 0.5, list = {},
                          big = 0x7FFFFFFF, whole = 0x7FF712345678, vector = vector3(1, 2, 3) } do
        ways[how] = {}
        for i = 1, 24 do ways[how][i] = v end
    end
    local count = 0
    for how, args in pairs(ways) do
        count = count + 1
        for _, n in ipairs(natives) do call(n, how, #args, args) end
    end
    done(count)
)lua";

// Every argument its due, in the ways a script can give them: the outputs left out, as FiveM's scripts do, with the
// place as a vector or as three numbers; or each with a Citizen.PointerValue* of its type, or of an int, which is what
// FiveM's scripts use for an entity.
const char* const kWholeCalls = R"lua(
    local plain = { i = 3, h = 3, f = 1.5, b = true, e = ped, v = vector3(1, 2, 3) }
    local markers = { i = Citizen.PointerValueInt, f = Citizen.PointerValueFloat, v = Citizen.PointerValueVector, e = Citizen.PointerValueEntity }
    local ways = { 'left out', 'left out, numbers', 'markers', 'int markers' }
    for _, how in ipairs(ways) do
        for _, n in ipairs(natives) do
            local args, k = {}, 0
            local function give(v) args[#args + 1] = v end
            for c in n.args:gmatch('.') do
                if c == 'v' and how == 'left out, numbers' then give(1.0) give(2.0) give(3)
                elseif c ~= 'a' then give(plain[c])
                else
                    k = k + 1
                    local kind = n.kinds:sub(k, k)
                    local marked = how == 'markers' or how == 'int markers'
                    if kind == 's' or kind == 'a' then give('text')
                    elseif kind == '0' then give(9)
                    elseif kind == 'I' then give(marked and Citizen.PointerValueIntInitialized(55) or 55)
                    elseif kind == 'E' then give(marked and Citizen.PointerValueIntInitialized(ped) or ped)
                    elseif marked and markers[kind] then
                        give((how == 'int markers' and kind == 'e' and Citizen.PointerValueInt or markers[kind])())
                    end
                end
            end
            call(n, how, #args, args)
        end
    end
    done(#ways)
)lua";

void everyAnyTest() {
    const std::string rows = anyRowsForLua();
    g_walk = {};
    g_walk.on = true;
    startTestResource("any_given_anything", rows + kCheckedCall + kAnythingCalls);
    g_walk.whole = true;
    startTestResource("any_given_its_due", rows + kCheckedCall + kWholeCalls);
    g_walk.on = g_walk.whole = false;
    for (const AnyRow& a : kAnyArgs)
        if (!std::strchr("#?!", a.kinds[0]) && !g_walk.calls[a.id]) g_walk.wrong.push_back(std::string(a.name) + ": the game was never asked");
    for (size_t i = 0; i < g_walk.wrong.size() && i < 12; ++i) std::printf("FAIL: %s\n", g_walk.wrong[i].c_str());
    if (!g_walk.wrong.empty()) std::printf("FAIL: %zu wrong arguments in all\n", g_walk.wrong.size());
    g_errors += static_cast<int>(g_walk.wrong.size());
}

// A native that a contributor named answers to the N_0x<hash> it had too: what natives_any.inc says is of both.
void bothNamesTest() {
    g_walk = {};
    g_walk.on = true;
    startTestResource("both_names", R"lua(
        for _, name in ipairs { 'GetShapeTestResultIncludingMaterial', 'N_0xcb8bc0376085add5' } do
            assert(select('#', _G[name](1)) == 6, name .. ' does not give what the game wrote')
        end
        for _, name in ipairs { 'ClonePed', 'N_0xf6bf758c39719d5a' } do
            local ok, err = pcall(_G[name], PlayerPedId())
            assert(not ok and tostring(err):find(' is not available: ', 1, true), name .. ' is not refused')
        end
    )lua");
    if (g_walk.calls[0xCB8BC0376085ADD5ull] != 2 || !g_walk.wrong.empty()) {
        std::printf("FAIL: a native with two names: %s\n", g_walk.wrong.empty() ? "not asked twice" : g_walk.wrong[0].c_str());
        ++g_errors;
    }
    g_walk = {};
}

// The natives that FiveM's scripts give a handle and the game a reference to clear, sequences, and the one whose cells
// are a structure (gostraight.h).
void handlesTest() {
    const auto expect = [](bool ok, const char* what) {
        if (ok) return;
        std::printf("FAIL: %s\n", what);
        ++g_errors;
    };
    constexpr uint64_t kEntity = 0xE9D4698BB68E2D07ull, kPed = 0xC9AB631CDA6A22BDull, kVehicle = 0xBE729DC69D64058Bull, kObject = 0xA45A5C19C51DD214ull;
    g_walk = {};
    g_walk.on = true;
    startTestResource("no_longer_needed", R"lua(
        local ped = PlayerPedId()
        for _, forget in ipairs { SetEntityAsNoLongerNeeded, SetPedAsNoLongerNeeded, SetVehicleAsNoLongerNeeded, SetObjectAsNoLongerNeeded } do
            assert(forget(ped) == 0)
            assert(forget(0) == 0 and forget() == 0 and forget(987654) == 0 and forget(-1) == 0 and forget(true) == 0 and forget('x') == 0)
        end
    )lua");
    for (uint64_t id : {kEntity, kPed, kVehicle, kObject}) expect(g_walk.calls[id] == 1, "the game is asked for an entity, and not for what is none");
    g_goneEntity = 0x1111;
    startTestResource("no_longer_there", "assert(SetEntityAsNoLongerNeeded(PlayerPedId()) == 0)");
    g_goneEntity = 0;
    expect(g_walk.calls[kEntity] == 1, "the game is not asked for an entity that is gone");
    // A scenario point has a reference as an entity has, and DOES_ENTITY_EXIST knows nothing of it.
    constexpr uint64_t kPointDelete = 0xB0A5FD7C7E6B7201ull, kPointCreate = 0xBE24A75E6B48BA31ull, kPointType = 0x5197855056DBAF4Aull, kPointFlag = 0xD047F9AF7A963C72ull;
    g_goneEntity = 0x1111;
    startTestResource("scenario_point", R"lua(
        assert(DeleteScenarioPoint(PlayerPedId()) == 0 and DeleteScenarioPoint(0) == 0 and DeleteScenarioPoint() == 0)
        assert(Citizen.InvokeNative(0xB0A5FD7C7E6B7201, PlayerPedId()) == 0)
    )lua");
    g_goneEntity = 0;
    expect(g_walk.calls[kPointDelete] == 2, "a scenario point is deleted by its name and by its hash, and one that is none is not");
    const auto cellsGiven = [](uint64_t native, const char* script) {
        g_watched.clear();
        g_watchedNative = native;
        startTestResource("scenario_cells", script);
        return g_watched;
    };
    const std::vector<uint64_t> point{0x1111, 0x2222};
    expect(cellsGiven(kPointType, "GetScenarioPointType(PlayerPedId())") == point, "both halves of the scenario point's reference");
    expect(cellsGiven(kPointFlag, "IsScenarioPointFlagSet(PlayerPedId(), 3)") == std::vector<uint64_t>{0x1111, 0x2222, 3}, "the reference, and the flag");
    const auto made = cellsGiven(kPointCreate, "CreateScenarioPointHash(PlayerPedId(), 7, 1.0, 2.0, 3.0, 90.0, 0, 0.0, true)");
    expect(made.size() == 9 && made[2] == 7 && !made[6] && made[8] == 1, "a scenario point is made with what the script gives");
    g_watchedNative = 0;
    g_watched.clear();
    startTestResource("sequences", R"lua(
        local sequence = OpenSequenceTask(0)
        assert(sequence == 1001)
        assert(ClearSequenceTask(sequence) == 1001)
    )lua");
    expect(g_walk.lastNumber == 1001, "the sequence to clear is the one the script gave");
    expect(g_walk.wrong.empty(), g_walk.wrong.empty() ? "" : g_walk.wrong[0].c_str());
    g_walk = {};

    // Refused although the table gives them no untyped argument: it hides an address behind another type.
    const int calls = g_nativeCalls;
    startTestResource("refused", R"lua(
        for name, why in pairs { SetAmmoInClip = 'it hangs or closes the game', StatIdSetBool = 'it takes the address of',
                                 GetPedWeaponGuidAtAttachPoint = 'it takes the address of', InventoryGetFullInventoryItemData = 'it takes the address of',
                                 GetNthClosestVehicleNodeFavourDirection = 'what its arguments are', TaskConfront = 'what its arguments are' } do
            local ok, err = pcall(_G[name], 1, 2, 3)
            assert(not ok and err:find(name .. ' is not available: ' .. why, 1, true), name .. ': ' .. tostring(err))
        end
    )lua");
    expect(g_nativeCalls == calls, "the game is not asked for a native that is refused");

    g_watchedNative = 0xB0E190742894A84Bull;  // TASK_GO_STRAIGHT_TO_COORD
    startTestResource("go_straight", R"lua(
        assert(select('#', TaskGoStraightToCoord(PlayerPedId(), 10.5, -20.25, 30.0, 2.0, 15000, 90.0, 0.5)) == 0)
    )lua");
    struct Go { float at[4]; float speed; int32_t timeout; uint32_t flag; float slide, heading; uint32_t rest[11]; } go{};
    static_assert(sizeof go == 80, "the structure is ten cells");
    expect(g_watched.size() == 12, "the ped, and ten cells");
    if (g_watched.size() == 12) {
        expect(g_watched[0] == 0x1111 && g_watched[1] == 0x2222, "it is the script's ped that goes");
        memcpy(&go, &g_watched[2], sizeof go);
        expect(go.at[0] == 10.5f && go.at[1] == -20.25f && go.at[2] == 30.0f && go.at[3] == 0, "where to");
        expect(go.speed == 2.0f && go.timeout == 15000 && go.slide == 0.5f && go.heading == 90.0f, "how fast, how long, and how it stops");
        expect(!go.flag && std::all_of(std::begin(go.rest), std::end(go.rest), [](uint32_t v) { return !v; }), "nobody to face");
    }
    g_watched.clear();
    startTestResource("go_straight_vector", "TaskGoStraightToCoord(PlayerPedId(), vector3(10.5, -20.25, 30.0), 2.0, 15000, 90.0, 0.5)");
    Go again{};
    if (g_watched.size() == 12) memcpy(&again, &g_watched[2], sizeof again);
    expect(!memcmp(&go, &again, sizeof go), "a vector3 is the same as three numbers");

    g_watchedNative = 0x4BFEB469A5C1A308ull;  // REMOVE_IPL: a 64-bit hash
    startTestResource("ipl", R"lua(
        RemoveIpl('some_ipl')
    )lua");
    expect(g_watched.size() == 1 && g_watched[0] == 0x4D2C3CACu, "a hash given as a text is its hash, not its address");
    startTestResource("ipl_whole", "RemoveIpl(0x0123456789ABCDEF)");
    expect(g_watched.size() == 1 && g_watched[0] == 0x0123456789ABCDEFull, "a 64-bit hash goes whole");

    // More pointers than any named native has. A native without a name gets what the script gives.
    g_watchedNative = 0x2B0F9CBA8D1367CDull;
    startTestResource("many", R"lua(
        local markers = {}
        for i = 1, 21 do markers[i] = i < 21 and Citizen.PointerValueInt() or Citizen.PointerValueVector() end
        markers[22] = 5
        local results = table.pack(Citizen.InvokeNative(0x2B0F9CBA8D1367CD, table.unpack(markers)))
        assert(results.n == 22 and type(results[22]) == 'vector3')
    )lua");
    expect(g_watched.size() == 22 && g_watched[21] == 5, "the native has its 22 cells");
    std::sort(g_watched.begin(), g_watched.end());
    for (size_t i = 1; i < g_watched.size(); ++i)
        expect(g_watched[i] >= 0x10000 && g_watched[i] != g_watched[i - 1], "each pointer has a place of its own");
    g_watchedNative = 0;
    g_watched.clear();
}

// Natives that write through a pointer, called as FiveM's scripts call them: the pointer left out, or a flag where it
// goes. That flag was the address: GetCurrentPedWeapon(ped, true) wrote at address 1 and the game froze (2026-12-21).
int pointerTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    scripts::init(env, ".");
    g_pointerNatives = true;
    auto expect = [](bool ok, const char* what) {
        if (ok) return;
        std::printf("FAIL: %s\n", what);
        ++g_errors;
    };
    startTestResource("weapon", R"lua(
        local ped, carbine = PlayerPedId(), GetHashKey('WEAPON_CARBINERIFLE')
        local function armed(yes, hash, ...) assert(yes == true and hash == carbine and select('#', ...) == 0) end
        armed(GetCurrentPedWeapon(ped, Citizen.PointerValueInt(), 0, true))
        armed(GetCurrentPedWeapon(ped, true))
        armed(GetCurrentPedWeapon(ped, 1))
        armed(GetCurrentPedWeapon(ped))
    )lua");
    expect(g_afterPointers == std::vector<uint64_t>{0, 1}, "FiveM's flag is not taken for one of the game's");
    startTestResource("weapon_by_id", R"lua(
        local ped, carbine = PlayerPedId(), GetHashKey('WEAPON_CARBINERIFLE')
        local function armed(yes, hash, ...) assert(yes == true and hash == carbine and select('#', ...) == 0) end
        armed(Citizen.InvokeNative(0x465FE2ABC5781BB4, ped, true))
        armed(Citizen.InvokeNative(0x465FE2ABC5781BB4, ped, 'WEAPON_CARBINERIFLE'))
        armed(Citizen.InvokeNative(0x465FE2ABC5781BB4, ped))
        armed(Citizen.InvokeNative(0x465FE2ABC5781BB4, ped, Citizen.PointerValueInt(), 3, true))
    )lua");
    expect(g_afterPointers == std::vector<uint64_t>{3, 1}, "a call with its own pointer keeps its arguments");
    startTestResource("places", R"lua(
        local function near(a, b) return math.abs(a - b) < 0.001 end
        local function at(v, x, y, z) return near(v.x, x) and near(v.y, y) and near(v.z, z) end
        local on, x, y = GetScreenCoordFromWorldCoord(1.0, 2.0, 3.0)
        assert(on == true and near(x, 0.25) and near(y, 0.75))
        on, x, y = GetScreenCoordFromWorldCoord(vector3(1.0, 2.0, 3.0), Citizen.PointerValueFloat(), Citizen.PointerValueFloat())
        assert(on == true and near(x, 0.25) and near(y, 0.75))
        local found, z, normal = GetGroundZAndNormalFor3dCoord(1.0, 2.0, 3.0)
        assert(found == true and near(z, 31.5) and at(normal, 0, 0, 1))
        found, z = GetGroundZFor_3dCoord(1.0, 2.0, 3.0)  -- the host's own call
        assert(found == true and near(z, 31.5))
        local status, hit, coords, surface, entity = GetShapeTestResult(12)
        assert(status == 1 and hit == 1 and at(coords, 7, 8, 9) and at(surface, 0, 1, 0) and entity == PlayerPedId())
        local ok, node, heading = GetClosestVehicleNodeWithHeading(1.0, 2.0, 3.0, 5, 3.0, true)
        assert(ok == true and at(node, 4, 5, 6) and near(heading, 1.5))
    )lua");
    const float radius = 3.0f;
    uint32_t bits;
    memcpy(&bits, &radius, sizeof bits);
    expect(g_afterPointers == std::vector<uint64_t>{5, bits, 1}, "what follows a pointer left out stays in its place");
    startTestResource("sizes", R"lua(
        local function at(v, x, y, z) return v.x == x and v.y == y and v.z == z end
        local function size(least, greatest, ...)
            assert(at(least, -1, -2, -0.5) and at(greatest, 1, 2, 1.5) and select('#', ...) == 0)
        end
        size(GetModelDimensions(GetHashKey('prop')))
        size(GetModelDimensions('prop', Citizen.PointerValueVector(), Citizen.PointerValueVector()))
        size(Citizen.InvokeNative(0x2FAB58182347222A, GetHashKey('prop')))
        local function colours(first, second, ...) assert(first == 12 and second == 34 and select('#', ...) == 0) end
        colours(GetVehicleColours(PlayerPedId()))
        colours(GetVehicleColours(PlayerPedId(), Citizen.PointerValueInt(), Citizen.PointerValueInt()))
        colours(Citizen.InvokeNative(0x9CD285459F2C40F9, PlayerPedId()))
    )lua");
    expect(g_pointerFaults == 0, "no native got an address that names nothing");
    g_blipsAdded = 0;
    startTestResource("blips", R"lua(
        local pin, other = BlipAddForCoords(123, 1, 2, 3), BlipAddForCoords(123, 1, 2, 3)
        assert(pin == 101 and other == 102)
        assert(select('#', RemoveBlip(pin)) == 0)  -- as FiveM's: nothing comes back
        local ok, why = SetBlipInLegend(pin, true)
        assert(ok == false and why == 'not_owned', why)
        assert(RemoveBlip(Citizen.PointerValueIntInitialized(other)) == 0)
        ok, why = SetBlipInLegend(other, true)
        assert(ok == false and why == 'not_owned', why)
    )lua");
    expect(g_blipsRemoved == 2 && g_lastRemoved == 102, "both blips were removed");
    expect(scripts::running() == 5, "the five resources ran");
    g_pointerNatives = false;
    anyTableTest();
    everyAnyTest();
    bothNamesTest();
    handlesTest();
    scripts::reset();
    std::printf(g_errors ? "pointer test failed: %d (%d faults)\n" : "pointer test passed\n", g_errors, g_pointerFaults);
    return g_errors ? 1 : 0;
}

// CreateWorldMarker / DeleteWorldMarker: the arguments are checked before the game is asked, a handle is only
// this resource's, and what a resource made is taken back when it stops.
std::vector<int> g_madeMarkers, g_removedMarkers;

int markerTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.createMarker = [](const scripts::Env::WorldMarkerSpec& m) -> int {
        if (m.type == 0x0BADBADu) return -1;  // the game refuses
        g_madeMarkers.push_back(100 + static_cast<int>(g_madeMarkers.size()));
        return g_madeMarkers.back();
    };
    env.removeMarker = [](int id) -> bool { g_removedMarkers.push_back(id); return true; };
    scripts::init(env, ".");
    startTestResource("markers", R"lua(
        local a = CreateWorldMarker(0x0C5B4035, 1.0, 2.0, 3.0, 0, 0, 90, 1, 1, 2, 'COLOR_RED', 200)
        local b = CreateWorldMarker('some_type', 1, 2, 3)
        assert(a == 1 and b == 2, 'handles ' .. tostring(a) .. ' ' .. tostring(b))
        local r, why = CreateWorldMarker(0x0C5B4035, 0/0, 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0x0C5B4035, 1e9, 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0x0C5B4035, 'x', 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0x0C5B4035, 0, 0, 0, 0, 0, 0, 0, 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0x0C5B4035, 0, 0, 0, 0, 0, 0, 1, 1, 1, 'COLOR_RED', 300); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0, 0, 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker({}, 0, 0, 0); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(nil); assert(r == false and why == 'bad argument')
        r, why = CreateWorldMarker(0x0BADBAD, 0, 0, 0); assert(r == false and why == 'refused')
        assert(DeleteWorldMarker(99) == false and DeleteWorldMarker('x') == false and DeleteWorldMarker(nil) == false)
        assert(DeleteWorldMarker(a) == true and DeleteWorldMarker(a) == false)
        for i = 1, 40 do CreateWorldMarker(0x0C5B4035, i, 0, 0) end
        r, why = CreateWorldMarker(0x0C5B4035, 0, 0, 0); assert(r == false and why == 'too many', tostring(why))
    )lua");
    // 1 + 1 made before the first delete; then 31 more fill the 32 of this resource: 33 made in all, 1 removed.
    if (g_madeMarkers.size() != 33 || g_removedMarkers.size() != 1) {
        std::printf("marker test: made %zu removed %zu\n", g_madeMarkers.size(), g_removedMarkers.size());
        ++g_errors;
    }
    scripts::reset();  // the resource stops: its 32 live markers go
    if (g_removedMarkers.size() != 33) {
        std::printf("marker test: after stop removed %zu\n", g_removedMarkers.size());
        ++g_errors;
    }
    std::printf(g_errors ? "marker test failed: %d\n" : "marker test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

std::vector<std::string> g_shownLines, g_fileLines;

int countLines(const std::vector<std::string>& lines, const char* text) {
    int n = 0;
    for (const auto& l : lines) n += l.find(text) != std::string::npos;
    return n;
}

void expectLines(const std::vector<std::string>& lines, const char* text, int n) {
    const int got = countLines(lines, text);
    if (got == n) return;
    std::printf("expected %d of \"%s\", got %d\n", n, text, got);
    ++g_errors;
}

std::vector<scripts::Env::Shared> g_around;

Entity fakeEntity(uint64_t n) {
    Entity e;
    e.a = n;
    e.b = 1;
    return e;
}

void nextColshapeCheck() {
    g_shownLines.clear();
    Sleep(70);
    scripts::tick();
}

int colshapeTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
    };
    env.shared = []() { return g_around; };
    env.modelNameHash = [](Entity e) { return e.a == 0x22 ? 0x7777u : 0x5555u; };
    scripts::init(env, ".");
    g_around = {{fakeEntity(0x11), 1, {1, 2, 3}}, {fakeEntity(0x22), 2, {100, 0, 0}}, {fakeEntity(0x33), 3, {1, 2, 4}}};
    startTestResource("zones", R"lua(
        shop = CreateColshapeSphere(vector3(1.0, 2.0, 3.0), 5.0)
        cars = CreateColshapeCircle(1.0, 2.0, 5.0, 'extra')
        for t = 1, 13 do SetColshapeEntityType(cars, t, false) end
        yard = CreateColshapePolygon(0.0, 10.0, { 0, 0, 10, 0, 10, 10 })
        assert(shop == 1 and cars == 2 and yard == 3)
        assert(IsColshapeSphere(shop) and not IsColshapeCircle(shop) and DoesColshapeExist(yard))
        local ok, x, y, z, r = GetColshapeSphereData(shop)
        assert(ok == true and x == 1.0 and y == 2.0 and z == 3.0 and r == 5.0)
        assert(GetColshapeSphereData(cars) == false and select('#', GetColshapePolygonData(yard)) == 3)
        assert(IsPointInsideColshape(yard, 8.0, 2.0, 5.0) and not IsPointInsideColshape(yard, vector3(2.0, 8.0, 5.0)))
        assert(not IsColshapeEntityTypeSet(cars, 11) and IsColshapeEntityTypeSet(cars, 0))
        for _, v in ipairs({ 70000, -1, 1.5, 1e300, -1 / 0, 0 / 0, 'abc', {}, math.mininteger, true }) do
            DeleteColshape(v)
            SetColshapeEntityType(v, v, v)
            assert(not DoesColshapeExist(v) and not IsColshapeCircle(v) and not GetColshapeCircleData(v))
            assert(not IsPointInsideColshape(v, 1.0, 2.0, 3.0) and not IsPointInsideColshape(yard, v, 9.0, 5.0) and not IsColshapeEntityTypeSet(v, v))
            assert(#GetEntitiesInRadius(v, v, v, v, v, v, v) == 0 and CreateColshapePolygon(v, v, v) == -1)
        end
        assert(CreateColshapeCuboid() == -1 and CreateColshapeSphere(1.0, 2.0, 3.0, 0.0 / 0.0) == -1 and CreateColshapeCircle(1.0, 2.0, -1.0) == -1)
        AddEventHandler('onColshapeEnter', function(entity, shape) print(('enter %d %d'):format(entity, shape)) end)
        AddEventHandler('onColshapeExit', function(entity, shape) print(('exit %d %d'):format(entity, shape)) end)
        RegisterCommand('near', function()
            local people, cars = GetEntitiesInRadius(1.0, 2.0, 3.0, 5.0, 1, true), GetEntitiesInRadius(1.0, 2.0, 3.0, 500.0, 2, true)
            print(('near %s | %s | %d %d'):format(table.concat(people, ','), table.concat(cars, ','),
                #GetEntitiesInRadius(1.0, 2.0, 3.0, 500.0, 2, true, { 0x7777 }), #GetEntitiesInRadius(1.0, 2.0, 3.0, 500.0, 2, true, { 0x1234 })))
        end, false)
        RegisterCommand('close', function() DeleteColshape(shop) end, false)
    )lua");
    startTestResource("other", "assert(CreateColshapeSphere(1.0, 2.0, 3.0, 2.0) == 4 and DoesColshapeExist(1))");
    nextColshapeCheck();
    expectLines(g_shownLines, "enter 1 1", 1);
    expectLines(g_shownLines, "enter 1 4", 1);
    expectLines(g_shownLines, "enter 3 1", 1);
    expectLines(g_shownLines, "enter", 4);
    nextColshapeCheck();
    expectLines(g_shownLines, "[zones]", 0);
    scripts::command("near");
    expectLines(g_shownLines, "near 1,3 | 2 | 1 0", 1);
    g_around[0].pos[0] = 50;
    g_around[1].pos[0] = 1;
    g_around.pop_back();
    nextColshapeCheck();
    expectLines(g_shownLines, "exit 1 1", 1);
    expectLines(g_shownLines, "exit 1 4", 1);
    expectLines(g_shownLines, "enter 2 1", 1);
    expectLines(g_shownLines, "enter 2 2", 1);
    expectLines(g_shownLines, "enter 2 3", 1);
    expectLines(g_shownLines, "exit 3 1", 1);
    scripts::onBlob(5, std::vector<uint8_t>{'o', 't', 'h', 'e', 'r'});
    scripts::command("close");
    g_around.clear();
    nextColshapeCheck();
    expectLines(g_shownLines, "exit 2 2", 1);
    expectLines(g_shownLines, "exit", 2);
    scripts::reset();
    g_shownLines.clear();
    startTestResource("again", "assert(not DoesColshapeExist(1) and not DoesColshapeExist(3))");
    expectLines(g_shownLines, "script error", 0);
    scripts::reset();
    std::printf(g_errors ? "colshape test failed: %d\n" : "colshape test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

int errorTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
    };
    env.logFile = [](const char* line) { g_fileLines.push_back(line); };
    scripts::init(env, ".");
    startTestResource("quiet", "error('before anyone listens')");
    expectLines(g_shownLines, "script error: [quiet] quiet/client.lua:1: before anyone listens", 1);
    startTestResource("listener", R"lua(
        AddEventHandler('onClientScriptError', function(e)
            print(('heard %s|%s|%s|%s|%s|%d|%s'):format(e.resource, e.runtime, e.message, e.file, e.line, e.count, GetInvokingResource()))
            assert(e.stack:find(e.message, 1, true))
            if e.message:find('hide') then CancelEvent() end
            if e.message:find('trap') then error('inside the handler') end
        end)
        AddEventHandler('plain', function() end)
        TriggerEvent('plain')
        assert(not WasEventCanceled())
        AddEventHandler('stopme', function() TriggerEvent('plain') CancelEvent() end)
        TriggerEvent('stopme')
        assert(WasEventCanceled())
    )lua");
    startTestResource("broken", R"lua(
        AddEventHandler('broken:show', function() error('show me') end)
        AddEventHandler('broken:hide', function() error('hide me') end)
        AddEventHandler('broken:trap', function() error('a trap') end)
        AddEventHandler('broken:table', function() local t = nil; print(t.x) end)
        AddEventHandler('broken:bare', function() error('no place', 0) end)
        CreateThread(function() while true do Wait(0) error('in a thread') end end)
    )lua");
    startTestResource("syntax", "local = 4");
    startTestResource("trigger", R"lua(
        for i = 1, 50 do TriggerEvent('broken:show') TriggerEvent('broken:hide') end
        TriggerEvent('broken:trap')
        TriggerEvent('broken:table')
        TriggerEvent('broken:bare')
    )lua");
    for (int i = 0; i < 5; ++i) scripts::tick();
    expectLines(g_shownLines, "heard broken|lua|show me|broken/client.lua|2|1|broken", 1);
    expectLines(g_shownLines, "script error: [broken] broken/client.lua:2: show me", 50);
    expectLines(g_shownLines, "heard broken|lua|hide me|broken/client.lua|3|1|broken", 1);
    expectLines(g_shownLines, "script error: [broken] broken/client.lua:3: hide me", 0);
    expectLines(g_fileLines, "script error: [broken] broken/client.lua:3: hide me", 50);
    expectLines(g_shownLines, "heard broken|lua|a trap|broken/client.lua|4|1|broken", 1);
    expectLines(g_shownLines, "inside the handler", 1);
    expectLines(g_shownLines, "heard listener", 0);
    expectLines(g_shownLines, "a nil value (local 't')|broken/client.lua|5|1|broken", 1);
    expectLines(g_shownLines, "heard broken|lua|no place|broken/client.lua|6|1|broken", 1);
    expectLines(g_shownLines, "heard broken|lua|in a thread|broken/client.lua|7|1|broken", 1);
    expectLines(g_shownLines, "heard syntax|lua|<name> expected near '='|syntax/client.lua|1|1|syntax", 1);
    scripts::reset();
    std::printf(g_errors ? "error test failed: %d\n" : "error test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

// A library that starts the way FiveM's do (ox_lib and the `require` resource): with debug.getinfo it finds out which
// file gives it a function, to export it, and which resource asks for a module; it reads its options from the manifest,
// which the client does not get; and it marks what is loading with msgpack.sentinel(). The code is ours, not theirs.
int libraryTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    scripts::init(env, ".");
    const std::string modules = R"lua(
        local me, loading, loaded = debug.getinfo(1, 'S').source, msgpack.sentinel(), {}
        local first = 2
        for level = 2, 32 do  -- the runtime's own calls are not anyone's: FiveM's are all under this name
            local at = debug.getinfo(level, 'S')?.short_src
            if not at or at == 'citizen:/scripting/lua/scheduler.lua' then break end
            first = level + 1
        end
        local function whose()
            local level = 2
            while true do
                local source = debug.getinfo(level, 'S')?.source
                if not source then return GetCurrentResourceName() end
                assert(not source:find('vidino'), source)
                local resource = source ~= me and source:match('^@@([^/]+)/.+')
                if resource then return resource end
                level += 1
            end
        end
        function need(name)
            local resource = whose()
            local id = resource .. '/' .. name
            assert(loaded[id] ~= loading, 'a circle')
            if loaded[id] == nil then
                loaded[id] = loading
                local file = name:gsub('%.', '/') .. '.lua'
                loaded[id] = assert(load(LoadResourceFile(resource, file), ('@@%s/%s'):format(resource, file)))()
            end
            return loaded[id]
        end)lua";
    startTestFiles("toolbox", {
        {"modules.lua", modules},
        {"settings.lua", "return { name = 'tools of ' .. GetCurrentResourceName(), up = debug.getinfo(1, 'S').source }"},
        {"locales/en.json", "{\"hello\": \"Hello\"}"},
        {"imports/count/client.lua", "local n = 0 return function() n += 1 return n end"},
        {"resource/init.lua", R"lua(
            local getinfo = debug.getinfo
            tools = setmetatable({}, {
                __newindex = function(self, key, fn)
                    rawset(self, key, fn)
                    if getinfo(2, 'S').short_src:find('@toolbox/resource') then exports(key, fn) end
                end,
                __index = function(self, key)
                    local chunk = LoadResourceFile('toolbox', ('imports/%s/client.lua'):format(key))
                    local fn = assert(load(chunk, ('@@toolbox/imports/%s/client.lua'):format(key)))()
                    rawset(self, key, fn)
                    return fn
                end,
            })
            load(LoadResourceFile('toolbox', 'modules.lua'), '@@toolbox/modules.lua')()
            function tools.ready() return true end)lua"},
        {"resource/client.lua", R"lua(
            local settings = need 'settings'
            assert(settings.name == 'tools of toolbox' and settings.up == '@@toolbox/settings.lua')
            assert(need 'settings' == settings)
            local path = GetResourceMetadata(GetCurrentResourceName(), 'locales_path', 0) or 'locales'
            assert(path == 'locales' and GetNumResourceMetadata('toolbox', 'tool') == 0)
            local words = json.decode(LoadResourceFile('toolbox', path .. '/en.json'))
            for _, same in ipairs({ '/locales/en.json', './locales/en.json', 'locales\\en.json', '\\locales\\en.json' }) do
                assert(LoadResourceFile('toolbox', same) == LoadResourceFile('toolbox', 'locales/en.json'), same)
            end
            assert(not LoadResourceFile('toolbox', '../toolbox/settings.lua') and not LoadResourceFile('toolbox', '/') and not LoadResourceFile('toolbox', ''))
            function tools.greet() return words.hello end
            function tools.asked()  -- inside an export: which levels are there, up to the last one?
                local names, level = {}, 1
                while true do
                    local at = debug.getinfo(level)
                    if not at then break end
                    names[#names + 1] = at.short_src
                    -- Its own function and, of those of the runtime and in C that called it, none.
                    assert(at.func == (level == 1 and tools.asked or nil), at.short_src)
                    level += 1
                end
                return table.concat(names, ' ')
            end
            -- A class whose private fields only its methods reach: they are looked for among those who are asking.
            local Clock, times = {}, setmetatable({}, { __mode = 'k' })
            Clock.__index = Clock
            local function private(self)
                local function method()
                    local level = 3
                    while true do
                        local at = debug.getinfo(level, 'f')
                        if not (at and at.func) then return false end
                        for _, fn in pairs(Clock) do if fn == at.func then return true end end
                        level += 1
                    end
                end
                return setmetatable({}, {
                    __index = function(_, key) return method() and times[self][key] or nil end,
                    __newindex = function(_, key, value) if not method() then error('private', 2) end times[self][key] = value end,
                })
            end
            function Clock.new() local self = setmetatable({}, Clock) times[self], self.private = {}, private(self) self:set(0) return self end
            function Clock:set(n) self.private.n = n end
            function Clock:get() return self.private.n end
            function Clock:run(n) for _ = 1, n do Wait(0) self:set(self:get() + 1) end print('library: the clock says ' .. self:get()) end
            local clock = Clock.new()
            assert(clock:get() == 0 and clock.private.n == nil and not pcall(function() clock.private.n = 5 end) and clock:get() == 0)
            CreateThread(function() clock:run(2) end)
            assert(tools.count() == 1 and tools.count() == 2)  -- a module, loaded when it was first asked for
            CreateThread(function() Wait(0) assert(need 'settings' == settings) print('library: a thread asked') end)
            AddEventHandler('toolbox:ask', function() assert(need 'settings' == settings) print('library: an event asked') end))lua"},
    });
    startTestResource("shop", R"lua(
        local tools = exports.toolbox
        assert(tools:ready() == true and tools:greet() == 'Hello')
        local levels = tools:asked()
        assert(levels:find('^@toolbox/resource/client.lua ') and levels:find('citizen:/scripting/lua/scheduler.lua', 1, true), levels)
        assert(not levels:find('vidino') and not levels:find('shop'), levels)
        assert(not pcall(function() return tools:count() end))  -- a module is no export
        TriggerEvent('toolbox:ask')
        -- What it would do in a resource of ours: its own file, run here.
        load(LoadResourceFile('toolbox', 'modules.lua'), '@@toolbox/modules.lua')()
        assert(debug.getinfo(1, 'S').source == '@@shop/client.lua')
        assert(not pcall(need, 'settings'))  -- shop has no such file, and it was asked of shop
        -- msgpack's null: itself when called, nil once packed.
        local null = msgpack.null
        assert(null == msgpack.sentinel and null() == null and null ~= nil)
        assert(msgpack.pack(null) == msgpack.pack(nil))
        local a = table.pack(msgpack.unpack_args(msgpack.pack_args(1, null, 3)))
        assert(a.n == 3 and a[1] == 1 and a[2] == nil and a[3] == 3)
        local t = msgpack.unpack(msgpack.pack({ x = null, f = function() end }))
        assert(t.x == nil and t.f ~= nil)
        print('library assertions passed')
    )lua");
    for (int i = 0; i < 4; ++i) {
        Sleep(2);
        scripts::tick();
    }
    expectLines(g_shownLines, "library assertions passed", 1);
    expectLines(g_shownLines, "library: a thread asked", 1);
    expectLines(g_shownLines, "library: an event asked", 1);
    expectLines(g_shownLines, "library: the clock says 2", 1);
    scripts::reset();
    std::printf(g_errors ? "library test failed: %d\n" : "library test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

// debug.getinfo's func in the whole environment (script_guard_test has it with the sandbox alone): everything that the
// environment offers a script is called with functions, and with tables whose metamethods are functions, that look at who
// is above them. Every function they are given there has to be one that the script made. `name`: the resource's.
bool funcTestAs(const std::string& name) {
    static std::vector<std::string> said;
    said.clear();
    scripts::Env env;
    env.log = [](const char* line) {
        const char* at = std::strstr(line, "func: ");
        if (!at) return;  // most of those calls make no sense, and end in an error of theirs
        std::printf("%s\n", line);
        said.push_back(at + std::strlen("func: "));
    };
    namespace fs = std::filesystem;
    const fs::path data = fs::temp_directory_path() / ("vidino-func-test-" + std::to_string(GetCurrentProcessId()));
    std::error_code ec;
    fs::create_directories(data, ec);
    scripts::init(env, data.string());
    startTestResource("neighbour", R"lua(
        exports('call', function(f, ...) local r = table.pack(f(...)) return table.unpack(r, 1, r.n) end)
        exports('later', function(f) Wait(1) f() return true end)
        exports('back', function(who) local r = exports[who]:look() return r end)
        AddEventHandler('look', function(f) f() end)
    )lua");
    startTestResource(name, R"lua(
        local getinfo, unpack, pcall, thread, wait, say = debug.getinfo, table.unpack, pcall, CreateThreadNow, Wait, print
        local me, mine, taken, place, looks, kept = GetCurrentResourceName(), { [getinfo(1, 'f').func] = true }, {}, '', 0, 0
        local function own(f) mine[f] = true return f end
        local look = own(function()
            looks += 1
            local level = 1
            while true do
                local i = getinfo(level, 'fS')
                if not i then return end
                if i.func == nil then kept += 1
                elseif not mine[i.func] then taken[place .. ' <- ' .. i.source] = true end
                level += 1
            end
        end)

        -- 1. The ways in which it calls a script's functions.
        local function way(name, f)
            place = name
            local before = looks
            f()
            wait(3)
            if looks == before then say('func: never called by ' .. name) end
        end
        mine[way] = true
        AddEventHandler('look', look)
        exports('look', look)
        exports('getinfo', getinfo)
        RegisterCommand('look', look, false)
        AddStateBagChangeHandler(nil, nil, look)
        thread(own(function()
            way('an event', own(function() TriggerEvent('look', look) end))
            way('its own export', own(function() exports[me]:look() end))
            way('a function given to another resource', own(function() exports.neighbour:call(look) end))
            way('one that is called later', own(function() exports.neighbour:later(look) end))
            way('there and back', own(function() exports.neighbour:back(me) end))
            way('a command', own(function() ExecuteCommand('look') end))
            way('a thread', own(function() CreateThread(look) end))
            way('a thread at once', own(function() CreateThreadNow(look) end))
            way('a timer', own(function() SetTimeout(0, look) end))
            way('a promise', own(function() local p = promise.new() p:next(look) p:resolve(1) end))
            way('a state bag', own(function() LocalPlayer.state:set('look', 1, false) end))
            way('a page', own(function() RegisterNUICallback('look', look) __vidino_nui_call('look', '', 1) end))
            way('a reader function', own(function() load(look) end))  -- under it, the original load: it takes binary chunks
            for level = 0, 9 do  -- getinfo itself, called by the runtime and by another resource
                place = 'getinfo as an export'
                for _, i in ipairs({ exports[me]:getinfo(level, 'fS'), exports.neighbour:call(getinfo, level, 'fS') }) do
                    if type(i.func) == 'function' and not mine[i.func] then taken[place .. ' <- ' .. i.source] = true end
                end
            end

            -- 2. All it offers, by whatever arguments.
            local offered, seen = {}, {}
            local function walk(v, name)
                if seen[v] or mine[v] then return end
                if type(v) == 'function' then
                    seen[v] = name
                    offered[#offered + 1] = v
                elseif type(v) == 'table' then
                    seen[v] = name
                    for k, x in next, v do walk(x, name .. '.' .. tostring(k)) end
                    walk(getmetatable(v), name .. ':')
                end
            end
            walk(_G, '_G')
            walk(getmetatable(''), "('')")
            table.sort(offered, function(a, b) return seen[a] < seen[b] end)
            local function thing(value)
                local meta = {}
                for name in ('newindex close gc unm bnot add sub mul div mod pow idiv band bor bxor shl shr concat eq lt le'):gmatch('%a+') do meta['__' .. name] = look end
                for name in ('index call len tostring pairs pack unpack'):gmatch('%a+') do meta['__' .. name] = own(function() look() return value end) end
                return setmetatable({}, meta)
            end
            local n, s, f = thing(1), thing('x'), thing(look)
            local ways = {
                { look, look, look, look }, { 'look', look, look, look }, { 1, look, look, look }, { look, 1, look, 'x' }, { 'x', 'x', look, look },
                { n, n, n, n, n, n }, { s, s, s, s }, { f, f, f, f }, { 1, n, n, n }, { 'x', s, s, s }, { look, f, n }, { { n, s, look }, { x = n, y = look }, look },
                { '1', 'f' }, { 1, 'f' }, { 2, 'f' }, { getinfo, 1, 'f' }, { getinfo, 2, 'f' }, { 'x', getinfo, 1, 'f' },
            }
            local called = 0
            local collect, next, sort, concat = collectgarbage, next, table.sort, table.concat
            for i, fn in ipairs(offered) do
                if fn ~= say and fn ~= collect then
                    for _, args in ipairs(ways) do
                        called += 1
                        thread(own(function()
                            place = seen[fn]
                            local r = table.pack(pcall(fn, unpack(args)))
                            for j = 2, r.n do  -- a table of getinfo's, given back
                                local got = type(r[j]) == 'table' and rawget(r[j], 'func')
                                if type(got) == 'function' and not mine[got] then taken['given back by ' .. place] = true end
                            end
                        end))
                    end
                end
                if i % 20 == 0 then wait(0) end
            end
            wait(20)
            collect()
            local list = {}
            for where in next, taken do list[#list + 1] = where end
            sort(list)
            for i = 1, #list do say('func: taken from ' .. list[i]) end
            if #offered < 400 or called < 7000 or looks < 500 or kept < 1000 then say(('func: too few: %d, %d, %d, %d'):format(#offered, called, looks, kept)) end
            say('func: done')
        end))
    )lua");
    for (int i = 0; i < 3000 && (said.empty() || said.back() != "done"); ++i) {
        Sleep(1);
        scripts::tick();
    }
    scripts::reset();
    fs::remove_all(data, ec);
    const bool ok = said.size() == 1 && said[0] == "done";
    if (!ok) std::printf("FAIL: func test of a resource called %s\n", name.c_str());
    return ok;
}

int funcTest() {
    const bool ok = funcTestAs("looker");
    // A server may call a resource this, and then the names of its files start as those of our own Lua do.
    const bool okByOurName = funcTestAs("vidino");
    std::printf(ok && okByOurName ? "func test passed\n" : "func test failed\n");
    return ok && okByOurName ? 0 : 1;
}

// Scripts of another resource (`client_script '@lib/init.lua'`): which ones a resource gets, by which name, and the order
// in which resources start when their files take their time.
int includeTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
    };
    scripts::init(env, ".");
    // The lines with `mark` said since the last time, in order.
    size_t from = 0;
    auto expectSaid = [&](const char* mark, const std::vector<std::string>& want) {
        std::vector<std::string> got;
        for (; from < g_shownLines.size(); ++from)
            if (const size_t at = g_shownLines[from].find(mark); at != std::string::npos) got.push_back(g_shownLines[from].substr(at + std::strlen(mark)));
        if (got == want) return;
        ++g_errors;
        std::printf("FAIL: expected");
        for (const auto& w : want) std::printf(" [%s]", w.c_str());
        std::printf(", got");
        for (const auto& g : got) std::printf(" [%s]", g.c_str());
        std::printf("\n");
    };
    const std::string init = R"lua(
        local at = debug.getinfo(1, 'S')
        assert(at.source == '@@lib/init.lua' and at.short_src == '@lib/init.lua', at.source)
        assert(select('#', ...) == 0 and GetResourceState('lib') == 'started' and exports.lib:ready())
        msgpack.setoption('ignore_invalid', true)
        local own = GetCurrentResourceName()
        lib = { of = own, parts = {}, words = GetResourceMetadata(own, 'locales_path', 0) }
        for i = 1, GetNumResourceMetadata(own, 'ox_lib') do lib.parts[i] = GetResourceMetadata(own, 'ox_lib', i - 1) end
        -- As ox_lib's: the thread's number is the interval's id.
        function every(ms, fn)
            local id
            CreateThreadNow(function(number) id = number while true do Wait(ms) fn() end end)
            return id
        end)lua";
    const std::string uses = "print('order: ' .. GetCurrentResourceName() .. ' has ' .. type(lib) .. ' of ' .. tostring(lib and lib.of))";
    sendTestFile("lib", "__vidino_manifest", R"({"version":["1.2.3"]})");
    startTestFiles("lib", {{"init.lua", init}, {"resource/main.lua", "exports('ready', function() return true end)"}});

    // 1. Files that lib sent, under their own name; its own by its whole name; the options of its manifest and lib's version.
    sendTestFile("shop", "client.lua", R"lua(
        assert(lib.of == 'shop' and #lib.parts == 2 and lib.parts[1] == 'locale' and lib.parts[2] == 'math' and lib.words == 'words')
        assert(GetResourceMetadata('shop', 'ox_lib', 2) == nil and GetResourceMetadata('shop', 'author', 0) == nil)
        assert(GetNumResourceMetadata('lib', 'ox_lib') == 0 and GetNumResourceMetadata('nobody', 'ox_lib') == 0)
        assert(GetResourceMetadata('lib', 'version', 0) == '1.2.3' and GetResourceMetadata('shop', 'version', 0) == nil)
        assert(math.type(every(0, function() end)) == 'integer' and every(0, function() end) ~= every(0, function() end))
        assert(own == '@@shop/extra.lua' and debug.getinfo(1, 'S').source == '@@shop/client.lua')
        assert(not pcall(msgpack.setoption, 'no_such', true) and not pcall(msgpack.setoption, 'unsigned', 1))
        assert(msgpack.getoption('ignore_invalid') == true and not pcall(msgpack.getoption, 'no_such'))
        print('said: shop'))lua");
    sendTestFile("shop", "extra.lua", "own = debug.getinfo(1, 'S').source");
    sendTestFile("shop", "__vidino_manifest", R"({"ox_lib":["locale","math"],"locales_path":["words"]})");
    sendTestStart("shop", {"@lib/init.lua", "@shop/extra.lua", "client.lua"});
    expectSaid("said: ", {"shop"});
    expectLines(g_shownLines, "script error", 0);

    // 2. What it does not get, not even when it has a file of that name: only that script is missing.
    sendTestFile("bad", "client.lua", "print('said: bad')");
    sendTestFile("bad", "secret.lua", "print('said: its own')");
    sendTestStart("bad", {"@lib/secret.lua", "@none/x.lua", "@lib/../x.lua", "@lib", "@/x.lua", "@li b/init.lua", "@lib/C:/x.lua", "@bad/x.lua", "client.lua"});
    expectSaid("[bad] ", {
        "@lib/secret.lua: not received: lib does not send that file to the game (its client scripts and `files` are sent)",
        "@none/x.lua: not received: none has not started",
        "@lib/../x.lua: not a file of another resource (@resource/file.lua)",
        "@lib: not a file of another resource (@resource/file.lua)",
        "@/x.lua: not a file of another resource (@resource/file.lua)",
        "@li b/init.lua: not a file of another resource (@resource/file.lua)",
        "@lib/C:/x.lua: not a file of another resource (@resource/file.lua)",
        "@bad/x.lua: not received: bad does not send that file to the game (its client scripts and `files` are sent)",
        "said: bad",
    });
    for (const char* name : {"bad", "shop", "lib"}) sendTestStop(name);

    // 3. lib's files are still on their way: whoever comes after it waits, and they start in the server's order.
    auto send = [&](const std::string& name, const std::vector<std::string>& list) {
        sendTestFile(name, "client.lua", uses);
        sendTestStart(name, list);
    };
    for (const char* path : {"init.lua", "main.lua"}) announceTestFile("lib", path);
    sendTestStart("lib", {"main.lua"});
    send("c", {"client.lua"});
    send("b", {"@lib/init.lua", "client.lua"});
    send("a", {"client.lua"});
    sendTestFile("lib", "init.lua", init);
    expectSaid("scripts: starting ", {});
    sendTestFile("lib", "main.lua", "exports('ready', function() return true end) print('order: lib')");
    expectSaid("order: ", {"lib", "c has nil of nil", "b has table of b", "a has nil of nil"});

    // 4. A library that the server starts last: its files come first, and are waited for.
    announceTestFile("zones", "box.lua");
    announceTestFile("zones", "client.lua");
    send("jobs", {"@zones/box.lua", "client.lua"});
    send("tail", {"client.lua"});
    sendTestFile("zones", "box.lua", "lib = { of = debug.getinfo(1, 'S').short_src }");
    expectSaid("order: ", {});
    sendTestFile("zones", "client.lua", uses);
    expectSaid("order: ", {"jobs has table of @zones/box.lua", "tail has nil of nil"});
    sendTestStart("zones", {"client.lua"});
    expectSaid("order: ", {"zones has nil of nil"});

    // 5. One that stops before its files came: the others go on without it.
    announceTestFile("gone", "init.lua");
    sendTestStart("gone", {"init.lua"});
    send("late", {"@gone/init.lua", "client.lua"});
    expectSaid("order: ", {});
    sendTestStop("gone");
    expectSaid("[late] ", {"@gone/init.lua: not received: gone has not started", "order: late has nil of nil"});

    // 6. Restarted: the files of the new version, and none of the old one.
    sendTestStop("jobs");
    sendTestStop("zones");
    send("jobs", {"@zones/box.lua", "client.lua"});
    expectSaid("[jobs] ", {"@zones/box.lua: not received: zones has not started", "order: jobs has nil of nil"});
    scripts::reset();
    std::printf(g_errors ? "include test failed: %d\n" : "include test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

// The F8 console's `profiler` on real resources: what it records, and the file it saves (in a folder of the test's).
int profilerTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
    };
    scripts::init(env, ".");
    const auto dir = std::filesystem::temp_directory_path() / ("vidino-prof-" + std::to_string(GetCurrentProcessId()));
    SetEnvironmentVariableW(L"LOCALAPPDATA", dir.c_str());
    auto say = [](std::vector<std::string> words) {
        for (const auto& l : scripts::profiler(words)) {
            std::printf("%s\n", l.c_str());
            g_shownLines.push_back(l);
        }
    };
    say({"profiler", "record", "5"});
    expectLines(g_shownLines, "no resources running", 1);
    startTestResource("bank", "exports('pay', function(n)\n return n + 1 end)");
    say({"profiler", "save", "early"});
    expectLines(g_shownLines, "nothing recorded yet", 1);
    say({"profiler", "record", "3"});
    say({"profiler", "record", "3"});
    expectLines(g_shownLines, "A recording is already taking place", 1);
    scripts::tick();
    startTestResource("shop", R"lua(CreateThread(function()
            while true do ProfilerEnterScope('stock') Wait(0) ProfilerExitScope() end
        end)
        AddEventHandler('buy', function()
            ProfilerEnterScope('price') exports.bank:pay(1) ProfilerExitScope()
            print('recording: ' .. tostring(ProfilerIsRecording()))
        end)
        SetTimeout(0, function() TriggerEvent('buy') end)
    )lua");
    say({"profiler", "save", "half"});
    expectLines(g_shownLines, "it is still recording", 1);
    for (int i = 0; i < 4; ++i) {
        scripts::tick();
        Sleep(2);
    }
    expectLines(g_shownLines, "recording: true", 1);
    for (const auto& l : scripts::profilerSaid()) g_shownLines.push_back(l);
    expectLines(g_shownLines, "Stopped the recording after 3 frames", 1);
    say({"profiler", "status"});
    expectLines(g_shownLines, "Recording: No", 1);
    say({"profiler", "save", "shop"});
    expectLines(g_shownLines, "Saved: ", 1);
    std::ifstream f(dir / "VI-DINO" / "profiles" / "shop.json", std::ios::binary);
    const std::string j((std::istreambuf_iterator<char>(f)), {});
    f.close();
    for (const char* name : {"load [client.lua] (shop)", "tick (shop)", "tick (bank)", "shop/client.lua:1", "stock", "shop/client.lua:8",
                             "event [buy] (shop)", "shop/client.lua:4", "price", "export [pay] from shop (bank)", "bank/client.lua:1", "frame 3"})
        if (j.find(std::string("{\"name\":\"") + name + "\"") == std::string::npos) {
            std::printf("FAIL: no %s in the recording\n", name);
            ++g_errors;
        }
    if (j.find("vidino/") != std::string::npos) std::printf("FAIL: our own wrappers are named\n"), ++g_errors;
    if (g_errors) std::printf("%s\n", j.c_str());
    scripts::reset();
    std::filesystem::remove_all(dir);
    std::printf(g_errors ? "profiler test failed: %d\n" : "profiler test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

std::vector<scripts::Env::Networked> g_net;
std::vector<Entity> g_pools[5];
std::vector<int> g_asked;
int g_netReads = 0, g_poolReads = 0;

int plateTest() {
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    static int spawns = 0, changes = 0;
    static std::string have;
    env.askVehicle = [](const std::string&, uint64_t, float, float, float, float) { return ++spawns; };
    env.vehicleResult = [](const std::string&, int ticket, Entity* out, bool) { out->a = ticket; out->b = 1; return 1; };
    env.vehiclePlate = [](Entity v, const std::string& text, std::string& actual, bool& pending) {
        if (!v.valid()) return false;
        if (!text.empty()) {
            if (++changes == 1) { pending = true; return false; }
            have = text;
        }
        actual = have;
        return true;
    };
    static std::string sign;
    env.vehicleSign = [](Entity v, const std::string& text, std::string& actual) {
        if (!v.valid()) return false;
        if (!text.empty()) sign = text;
        actual = sign;
        return !sign.empty();
    };
    scripts::init(env, ".");
    startTestResource("plates", R"lua(
        CreateThread(function()
            assert(GetVehicleNumberPlateText(0) == nil and not SetVehicleNumberPlateText(0, 'BAD'))
            local car = CreateVehicle(1, 0, 0, 0, 0, 'sn2026')
            assert(car ~= 0 and GetVehicleNumberPlateText(car) == 'SN2026')
            assert(SetVehicleNumberPlateText(car, 'ab  1234') and GetVehicleNumberPlateText(car) == 'AB  1234')
            for _, bad in ipairs({'', ' ', ' A', 'A ', '012345678', 'SN-1', 'A' .. string.char(0) .. 'B', 123, {}}) do
                assert(not SetVehicleNumberPlateText(car, bad))
                assert(CreateVehicle(1, 0, 0, 0, 0, bad) == 0)
            end
            assert(GetVehicleNumberPlateText(car) == 'AB  1234')
            assert(GetVehicleSignText(car) == nil and not SetVehicleSignText(0, '041'))
            for _, bad in ipairs({'', {}, true}) do assert(SetVehicleSignText(car, bad) == false) end
            assert(SetVehicleSignText(car, '041') == true and GetVehicleSignText(car) == '041')
            assert(SetVehicleSignText(car, 7) == true and GetVehicleSignText(car) == '7')
            local second = CreateVehicle(1, vector3(0, 1, 2), 90, 'test')
            assert(second ~= 0 and GetVehicleNumberPlateText(second) == 'TEST')
            assert(CreateVehicle(1, 1, 2, 3, 0, true, true) ~= 0 and CreateVehicle(1, 1, 2, 3) ~= 0)
            print('plates ok')
        end)
    )lua");
    for (int i = 0; i < 10; ++i) { scripts::tick(); Sleep(10); }
    expectLines(g_shownLines, "plates ok", 1);
    if (spawns != 4 || changes != 4) ++g_errors;
    scripts::reset();
    return g_errors ? 1 : 0;
}

int networkTest() {
    const auto thing = [](uint64_t n) {
        Entity e;
        e.a = n;
        e.b = 1;
        return e;
    };
    scripts::Env env;
    env.log = [](const char* line) {
        std::printf("%s\n", line);
        g_shownLines.push_back(line);
        if (std::strstr(line, "script error")) ++g_errors;
    };
    env.myServerId = []() { return 5; };
    env.myName = []() { return std::string("me"); };
    env.remotes = []() { return std::vector<scripts::Env::Remote>{{9, "Other", Entity{}}}; };
    env.networked = []() { ++g_netReads; return g_net; };
    env.pool = [](int type) { ++g_poolReads; return g_pools[type]; };
    env.askControl = [](int net) { g_asked.push_back(net); };
    scripts::init(env, ".");
    // The third reference gets local handle 3, which is the network ID of a different vehicle.
    g_net = {{thing(0x10), 5, 5, false}, {thing(0x20), 9, 9, false}, {thing(0x30), 300, 5, true}, {thing(0x40), 301, 9, true},
             {thing(0x50), 302, 0, true}, {thing(0x70), 303, 77, true}, {thing(0x80), 3, 9, true}};
    g_pools[2] = {thing(0x30), thing(0x40), thing(0x50), thing(0x60)};
    g_pools[3] = {thing(0x10), thing(0x20)};
    startTestResource("net", R"lua(
        local missing = GetPlayerFromServerId(777)
        assert(missing == -1 and not NetworkIsPlayerActive(missing) and not NetworkIsPlayerConnected(missing))
        assert(NetworkIsPlayerActive(PlayerId()) and NetworkIsPlayerConnected(GetPlayerFromServerId(9)))
        assert(not NetworkIsPlayerActive(1005) and not NetworkIsPlayerActive(0.5) and not NetworkIsPlayerActive(nil))
        assert(GetPlayerServerId(-1) == 5) -- legacy self alias on getters is unchanged
        local mine, theirs, kept = NetToVeh(300), NetworkGetEntityFromNetworkId(301), NetworkGetEntityFromNetworkId('302')
        local cars = GetGamePool('CVehicle')
        local alone = cars[4]
        local other = NetToVeh(3)
        assert(mine == 3 and other ~= mine)
        assert(GetEntityFromStateBagName('entity:3') == 3) -- legacy parser is still a network ID
        assert(GetEntityHandleFromStateBagName('entity:3') == other)
        assert(GetEntityHandleFromStateBagName('entity:300') == mine)
        Entity(3).state:set('location', 'other', false)
        Entity(300).state:set('location', 'mine', false)
        assert(Entity(mine).state.location == 'other') -- documented network-ID semantics
        assert(GetEntityStateBagNameFromHandle(mine) == 'entity:300')
        assert(GetStateBagValue(GetEntityStateBagNameFromHandle(mine), 'location') == 'mine')
        assert(GetEntityStateBagNameFromHandle(other) == 'entity:3')
        assert(GetEntityStateBagNameFromHandle(alone) == nil)
        assert(GetEntityStateBagNameFromHandle(tostring(mine)) == nil)
        for _, bad in ipairs({false, {}, 3, '', 'global', 'player:3', 'entity:03', 'entity:0', 'entity:3.0',
            'entity:+3', 'entity:3\n', 'entity:3\0', 'entity:65539', 'entity:65535', 'entity:9999999999999999999'}) do
            assert(GetEntityHandleFromStateBagName(bad) == 0)
        end
        assert(GetEntityHandleFromStateBagName(nil) == 0)
        CreateThread(function()
            while NetworkDoesNetworkIdExist(3) do Wait(0) end
            assert(GetEntityFromStateBagName('entity:3') == 3)
            assert(GetEntityHandleFromStateBagName('entity:3') == 0)
            assert(GetEntityStateBagNameFromHandle(other) == nil)
            assert(GetEntityStateBagNameFromHandle(mine) == 'entity:300')
            print('bag stream-out')
            repeat Wait(0) until NetworkDoesNetworkIdExist(3)
            local replacement = GetEntityHandleFromStateBagName('entity:3')
            assert(replacement ~= 0 and replacement ~= mine and replacement ~= other)
            assert(GetEntityStateBagNameFromHandle(other) == nil)
            assert(GetEntityStateBagNameFromHandle(replacement) == 'entity:3')
            assert(GetEntityStateBagNameFromHandle(mine) == 'entity:300')
            print('bag ID reused')
        end)
        local fuel = GetVehicleFuelState(mine)
        assert(fuel.capacity == 60 and fuel.level == 15 and fuel.fraction == 0.25)
        assert(GetVehicleFuelState(NetToPed(5)) == nil and GetVehicleFuelLevel(NetToVeh(303)) == nil)
        assert(SetVehicleFuelLevel(mine, 0) and GetVehicleFuelLevel(mine) == 0)
        assert(SetVehicleFuelFraction(alone, 1) and GetVehicleFuelLevel(alone) == 60)
        assert(not SetVehicleFuelLevel(theirs, 10) and not SetVehicleFuelLevel(kept, 10))
        assert(not SetVehicleFuelFraction(mine, 0 / 0) and not SetVehicleFuelLevel(mine, -1))
        assert(not SetVehicleFuelFraction(mine, 1.1) and not SetVehicleFuelLevel(mine, 61))
        print('ids', VehToNet(mine), NetworkGetNetworkIdFromEntity(theirs), PedToNet(NetToPed(5)), PedToNet(NetToPed(9)), VehToNet(alone))
        print('exist', NetworkDoesNetworkIdExist(300), NetworkDoesEntityExistWithNetworkId(400), NetworkGetEntityIsNetworked(kept),
            NetworkGetEntityIsNetworked(alone))
        print('owners', GetPlayerServerId(NetworkGetEntityOwner(mine)), GetPlayerServerId(NetworkGetEntityOwner(theirs)), NetworkGetEntityOwner(kept),
            GetPlayerServerId(NetworkGetEntityOwner(alone)), NetworkGetEntityOwner(0), GetPlayerServerId(NetworkGetEntityOwner(NetToVeh(303))))
        print('control', NetworkHasControlOfEntity(mine), NetworkHasControlOfEntity(theirs), NetworkHasControlOfEntity(kept),
            NetworkHasControlOfEntity(alone), NetworkHasControlOfNetworkId(300), NetworkHasControlOfNetworkId(301), NetworkHasControlOfNetworkId(400))
        print('request', NetworkRequestControlOfEntity(mine), NetworkRequestControlOfEntity(theirs), NetworkRequestControlOfNetworkId(302),
            NetworkRequestControlOfEntity(alone), NetworkRequestControlOfNetworkId(400))
        print('pools', #cars, #GetGamePool('CPed'), #GetGamePool('CObject'), #GetGamePool('CPickup'), #GetGamePool('nothing'), #GetGamePool())
        for _, bad in ipairs({ 0, -1, 1.5, 70000, 2 ^ 40, 0 / 0, 'x', {}, false }) do
            assert(NetworkGetEntityFromNetworkId(bad) == 0 and NetworkGetNetworkIdFromEntity(bad) == 0)
            assert(not NetworkDoesNetworkIdExist(bad) and not FindNextPed(bad))
            EndFindPed(bad)
        end
        assert(NetworkGetEntityFromNetworkId() == 0 and VehToNet() == 0 and not NetworkHasControlOfEntity())
        local seen = {}
        local find, car = FindFirstVehicle()
        repeat
            seen[#seen + 1] = car == cars[#seen + 1]
            local more
            more, car = FindNextVehicle(find)
        until not more
        EndFindVehicle(find)
        print('find', table.concat({ tostring(seen[1]), tostring(seen[4]), #seen }, ' '), FindNextVehicle(find))
        local none, object = FindFirstObject()
        print('empty', object, FindNextObject(none))
        for i = 1, 40 do FindFirstPed() end
        print('old find', (FindNextObject(none)))
        CreateThread(function()
            while true do
                Wait(0)
                if NetworkHasControlOfEntity(theirs) and #GetGamePool('CVehicle') == 1 then return print('handed over', VehToNet(theirs)) end
            end
        end)
    )lua");
    expectLines(g_shownLines, "ids 300 301 5 9 0", 1);
    expectLines(g_shownLines, "exist true false true false", 1);
    expectLines(g_shownLines, "owners 5 9 -1 5 -1 77", 1);
    expectLines(g_shownLines, "control true false false true true false false", 1);
    expectLines(g_shownLines, "request true false false true false", 1);
    expectLines(g_shownLines, "pools 4 2 0 0 0 0", 1);
    expectLines(g_shownLines, "find true true 4 false 0", 1);
    expectLines(g_shownLines, "empty 0 false 0", 1);
    expectLines(g_shownLines, "old find false", 1);
    if (g_fuelWrites != 2) std::printf("expected 2 fuel writes, got %d\n", g_fuelWrites), ++g_errors;
    if (g_asked != std::vector<int>{301, 302} || g_netReads != 1 || g_poolReads != 3) {
        std::printf("asked %zu, read the ids %d times and the pools %d times\n", g_asked.size(), g_netReads, g_poolReads);
        ++g_errors;
    }
    scripts::tick();
    expectLines(g_shownLines, "handed over", 0);
    g_net[3].owner = 5;
    g_net.pop_back();
    g_pools[2].resize(1);
    Sleep(2);
    scripts::tick();
    expectLines(g_shownLines, "handed over 301", 1);
    expectLines(g_shownLines, "bag stream-out", 1);
    g_net.push_back({thing(0x90), 3, 9, true});
    Sleep(2);
    scripts::tick();
    expectLines(g_shownLines, "bag ID reused", 1);
    scripts::reset();
    std::printf(g_errors ? "network test failed: %d\n" : "network test passed\n", g_errors);
    return g_errors ? 1 : 0;
}

}  // namespace

int main(int argc, char** argv) {
    if (argc > 1 && std::strcmp(argv[1], "--bone-test") == 0) return boneTest();
    setvbuf(stdout, nullptr, _IONBF, 0);
    if (argc > 1 && std::strcmp(argv[1], "--npc-outfit-test") == 0) return npcOutfitTest();
    if (argc > 1 && std::strcmp(argv[1], "--session-test") == 0) return sessionTest();
    if (argc > 1 && std::strcmp(argv[1], "--blip-name-test") == 0) return blipNameTest();
    if (argc > 1 && std::strcmp(argv[1], "--voice-api-test") == 0) return voiceApiTest();
    if (argc > 1 && std::strcmp(argv[1], "--profiler-test") == 0) return profilerTest();
    if (argc > 1 && std::strcmp(argv[1], "--language-test") == 0) return languageTest();
    if (argc > 1 && std::strcmp(argv[1], "--quit-test") == 0) return quitTest();
    if (argc > 1 && std::strcmp(argv[1], "--network-test") == 0) return networkTest();
    if (argc > 1 && std::strcmp(argv[1], "--draw-test") == 0) return drawingTest();
    if (argc > 1 && std::strcmp(argv[1], "--outfit-refs-test") == 0) return outfitRefsTest();
    if (argc > 1 && std::strcmp(argv[1], "--colshape-test") == 0) return colshapeTest();
    if (argc > 1 && std::strcmp(argv[1], "--pause-test") == 0) return pauseTest();
    if (argc > 1 && std::strcmp(argv[1], "--outfit-test") == 0) return outfitReadTest();
    if (argc > 1 && std::strcmp(argv[1], "--error-test") == 0) return errorTest();
    if (argc > 1 && std::strcmp(argv[1], "--library-test") == 0) return libraryTest();
    if (argc > 1 && std::strcmp(argv[1], "--func-test") == 0) return funcTest();
    if (argc > 1 && std::strcmp(argv[1], "--include-test") == 0) return includeTest();
    if (argc > 1 && std::strcmp(argv[1], "--marker-test") == 0) return markerTest();
    if (argc > 1 && std::strcmp(argv[1], "--plate-test") == 0) return plateTest();
    if (argc > 1 && std::strcmp(argv[1], "--ped-test") == 0) return pedTest();
    if (argc > 1 && std::strcmp(argv[1], "--pointer-test") == 0) return pointerTest();
    if (argc > 1 && std::strcmp(argv[1], "--vehicle-jobs-test") == 0) return vehicleJobsTest();
    std::string addr = argc > 1 ? argv[1] : "127.0.0.1:7799";
    int seconds = argc > 2 ? atoi(argv[2]) : 12;
    WSADATA wsa;
    WSAStartup(MAKEWORD(2, 2), &wsa);
    g_s = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    u_long nb = 1;
    ioctlsocket(g_s, FIONBIO, &nb);
    g_server.sin_family = AF_INET;
    size_t colon = addr.find(':');
    g_server.sin_port = htons(static_cast<u_short>(atoi(addr.c_str() + colon + 1)));
    inet_pton(AF_INET, addr.substr(0, colon).c_str(), &g_server.sin_addr);

    scripts::Env env;
    static int asked = 0;
    env.sendBlob = [](uint8_t kind, const std::vector<uint8_t>& body) {
        if (kind == 34) ++asked;  // FILE_WANT
        sendBlob(kind, body);
    };
    env.pending = []() { return g_tx.pending.size(); };
    env.log = [](const char* line) {
        printf("%s\n", line);
        if (strstr(line, "script error")) ++g_errors;
    };
    // No game here: native_prompts stays off, but with debug it says which prompts the scripts registered.
    native_prompts::init(0, 0, [](const char* line) {
        printf("%s\n", line);
        if (strstr(line, " registered by ")) ++g_prompts;
    }, true);
    env.myServerId = []() { return g_id; };
    env.myName = []() { return std::string("scripts_test"); };
    static bool fakeRemote = getenv("VIDINO_TEST_REMOTE") != nullptr;
    static uint64_t began = GetTickCount64();
    env.remotes = []() {
        std::vector<scripts::Env::Remote> out;
        uint64_t t = GetTickCount64() - began;
        if (fakeRemote && g_id >= 0 && t < 8000) {
            Entity ped;
            ped.a = t < 4000 ? 0x3333u : 0x4444u;  // the copy is made again: another ped
            ped.b = 1;
            out.push_back({g_id + 1, "Other", ped});
        }
        return out;
    };
    static Entity ownPed;
    ownPed.a = 0x1111;
    ownPed.b = 0x2222;
    env.networked = []() {
        std::vector<scripts::Env::Networked> out;
        if (g_id >= 0) out.push_back({ownPed, g_id, g_id, false});
        return out;
    };
    env.pool = [](int type) { return type == 3 ? std::vector<Entity>{ownPed} : std::vector<Entity>{}; };
    char tmp[MAX_PATH];
    GetTempPathA(MAX_PATH, tmp);
    if (getenv("VIDINO_TEST_JS")) {
        char exe[MAX_PATH];
        GetModuleFileNameA(nullptr, exe, MAX_PATH);
        std::string dir = exe;
        env.js = true;
        env.jsDir = dir.substr(0, dir.find_last_of("\\/") + 1) + "v8\\";
    }
    if (getenv("VIDINO_TEST_CS")) {
        char exe[MAX_PATH];
        GetModuleFileNameA(nullptr, exe, MAX_PATH);
        std::string dir = exe;
        env.cs = true;
        // VIDINO_TEST_CS_DENY: the test server is not one C# may run for (cs= names another): its .net.dll files
        // must be left out, as a server that sends C# to a game whose player did not name it.
        env.csAllowed = getenv("VIDINO_TEST_CS_DENY") ? +[]() { return false; } : +[]() { return true; };
        env.csDir = dir.substr(0, dir.find_last_of("\\/") + 1) + "cs\\";
        if (const char* root = getenv("VIDINO_TEST_DOTNET")) {
            // hostfxr is loaded by full path: a relative one (third_party\dotnet, as CSHARP.md says) is made whole here.
            char full[MAX_PATH];
            const DWORD got = GetFullPathNameA(root, MAX_PATH, full, nullptr);
            env.dotnetDir = got > 0 && got < MAX_PATH ? full : root;
        }
    }
    if (const char* host = getenv("VIDINO_TEST_NUI")) env.nuiHost = host;
    env.serverAddress = addr;
    scripts::init(env, tmp);

    uint64_t start = GetTickCount64(), lastHello = 0, lastPing = 0;
    while (GetTickCount64() - start < static_cast<uint64_t>(seconds) * 1000) {
        uint64_t now = GetTickCount64();
        receive();
        if (g_id < 0 && now - lastHello >= 300) {
            Writer w(HELLO);
            w.put<uint16_t>(kVersion);
            w.str("scripts_test");
            // As vidino.asi sends it: an empty install key, an empty password, a session number, then our version.
            // A server with vidino_min_client_version (its own version by default) turns a HELLO without one away.
            w.put<uint8_t>(0);
            w.put<uint8_t>(0);
            w.put<uint64_t>(1);
            const char* ver = VIDINO_VERSION_STR;
            w.put<uint8_t>(static_cast<uint8_t>(std::strlen(ver)));
            for (const char* p = ver; *p; ++p) w.put<uint8_t>(static_cast<uint8_t>(*p));
            send(w);
            lastHello = now;
        }
        if (now - lastPing >= 1000) {
            Writer w(PING);
            w.put<uint64_t>(now);
            send(w);
            lastPing = now;
        }
        scripts::tick();
        if (g_id >= 0) g_tx.due(now, 32, [](const Writer& w) { send(w); });
        if (g_rx.ackDue) {
            send(g_rx.ack());
            g_rx.ackDue = false;
        }
        static uint64_t lastStat = 0;
        if (now - lastStat >= 1000) {
            lastStat = now;
            printf("t=%llus rel=%d blobs: event %d file %d start %d state %d convar %d latent %d\n", (unsigned long long)((now - start) / 1000),
                   g_rels, g_blobs[2], g_blobs[3], g_blobs[4], g_blobs[6], g_blobs[7], g_blobs[15]);
        }
        Sleep(16);
    }
    {
        const voice::Scripted& v = voice::scripted();
        printf("voice from scripts: %s, channel %d, %zu listened, target %s (%zu channels, %zu players), heard at %.1f m\n",
               v.active ? "set" : "not set", v.channel, v.listens.size(), v.hasTarget ? "set" : "none",
               v.targetChannels.size(), v.targetPlayers.size(), v.proximity);
    }
    send(Writer(BYE));
    printf("resources running: %zu, natives called: %d, script errors: %d, prompts registered: %d\n", scripts::running(), g_nativeCalls,
           g_errors, g_prompts);
    if (scripts::caching()) printf("files not in the cache: %d\n", asked);
    if (fakeRemote)
        printf("blips: %d added, %d removed, last removed %llu\n", g_blipsAdded, g_blipsRemoved, (unsigned long long)g_lastRemoved);
    return scripts::running() > 0 && g_errors == 0 ? 0 : 1;
}
