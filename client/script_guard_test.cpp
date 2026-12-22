// script_guard_test: the checks on what the server sends for client scripts (script_guard.h) and the
// Lua libraries client scripts get (script_sandbox.cpp). No game, no server.
//
//   script_guard_test        exit code 0 when every check passes
#include <windows.h>

#include <cstdio>
#include <filesystem>
#include <string>

#include "script_guard.h"
#include "script_sandbox.h"

extern "C" {
#include "lauxlib.h"
#include "lua.h"
#include "lualib.h"
}

namespace {

int g_failed = 0;

void check(bool ok, const char* what) {
    if (!ok) {
        ++g_failed;
        printf("FAIL %s\n", what);
    }
}

void names() {
    using script_guard::validResourceName;
    for (const char* ok : {"hello", "native-prompt", "pma-test", "vidino_trainer", "A1", "x"}) check(validResourceName(ok), ok);
    const std::string bad[] = {"",
                               "..",
                               "..\\..\\x",
                               "../x",
                               "a/b",
                               "a\\b",
                               "a.b",
                               "c:x",
                               "a:stream",
                               std::string("a\0b", 3),
                               "a b",
                               "CON",
                               "nul",
                               "com1",
                               "LPT9",
                               std::string(65, 'a'),
                               "\xC3\xA9"};
    for (const auto& b : bad) check(!validResourceName(b), ("name refused: " + b).c_str());
    check(validResourceName(std::string(64, 'a')), "64 characters");
}

void files() {
    using script_guard::validResourceFile;
    for (const char* ok : {"client.lua", "html/index.html", "html/js/app.js", "a b/c d.png", "__vimp_ui_page", "x.min.js"})
        check(validResourceFile(ok), ok);
    const std::string bad[] = {"",
                               "/abs.lua",
                               "../x.lua",
                               "a/../../x",
                               "a/./b",
                               "a//b",
                               "a\\b.lua",
                               "..\\x",
                               "C:/x.lua",
                               "c:x",
                               "file.lua:stream",
                               std::string("a.lua\0.txt", 10),
                               "nul",
                               "html/con.html",
                               "html/aux",
                               "dir./x",
                               "x ",
                               "a?b",
                               "a|b",
                               std::string(261, 'a')};
    for (const auto& b : bad) check(!validResourceFile(b), ("file refused: " + b).c_str());
    using script_guard::normalizedPath;
    check(normalizedPath("html\\index.html") == "html/index.html", "page: backslashes");
    check(normalizedPath("./html/index.html") == "html/index.html", "page: ./");
    check(normalizedPath("/html/index.html") == "html/index.html", "page: /");
    check(!validResourceFile(normalizedPath("../index.html")), "page: .. refused");
    check(!validResourceFile(normalizedPath("https://example.com/")), "page: URL refused");
}

void containment() {
    namespace fs = std::filesystem;
    fs::path base = fs::temp_directory_path() / ("vidino-guard-test-" + std::to_string(GetCurrentProcessId()));
    std::error_code ec;
    fs::create_directories(base / "sub", ec);
    using script_guard::pathInside;
    check(pathInside(base, base / "vimp-kvp-hello.txt"), "inside: a file");
    check(pathInside(base, base / "sub" / "x.txt"), "inside: a folder down");
    check(pathInside(base, base / "missing" / "x.txt"), "inside: a folder that does not exist");
    check(!pathInside(base, base / "vimp-kvp-..\\..\\..\\x.txt"), "outside: .. through a name");
    check(!pathInside(base, base / ".." / "x.txt"), "outside: ..");
    check(!pathInside(base, base / "sub" / ".." / ".." / "x.txt"), "outside: .. twice");
    check(!pathInside(base, base), "the folder itself");
    check(!pathInside(base, base.root_path() / "Windows" / "x.txt"), "outside: another absolute path");
    check(!pathInside(base, fs::path(base.string() + "-other") / "x.txt"), "outside: a sibling with the same start");
    fs::remove_all(base, ec);
}

void gate() {
    using script_guard::acceptBlob;
    for (int i : {2, 3, 4, 5, 6, 7, 33, 35, 61, 62, 63}) {
        uint8_t k = static_cast<uint8_t>(i);
        check(acceptBlob(k, true), "scripts on: script blob taken");
        check(!acceptBlob(k, false), "scripts off: script blob ignored");
    }
    for (int i : {0, 1, 8, 9, 10, 11, 32, 34, 60, 64, 255}) {
        uint8_t k = static_cast<uint8_t>(i);
        check(!acceptBlob(k, true), "not a script blob");
        check(!acceptBlob(k, false), "not a script blob (off)");
    }
}

void imports() {
    using script_guard::importedFile;
    std::string res, file;
    check(importedFile("@ox_lib/init.lua", res, file) && res == "ox_lib" && file == "init.lua", "import: resource and file");
    check(importedFile("@qb-core/shared/locale.lua", res, file) && res == "qb-core" && file == "shared/locale.lua", "import: a file in a folder");
    for (const char* bad : {"", "@", "init.lua", "ox_lib/init.lua", "@ox_lib", "@ox_lib/", "@/init.lua", "@@ox_lib/init.lua", "@../init.lua", "@ox lib/init.lua",
                            "@ox_lib/../init.lua", "@ox_lib//init.lua", "@ox_lib/C:/init.lua", "@ox_lib/a\\b.lua", " @ox_lib/init.lua"}) {
        res = file = "as it was";
        check(!importedFile(bad, res, file) && res == "as it was" && file == res, (std::string("import refused: ") + bad).c_str());
    }
    check(!importedFile(std::string_view("@ox_lib/a\0.lua", 14), res, file), "import: a zero byte");
}

void budget() {
    using namespace script_guard;
    FileBudget b;
    check(b.fits(4u << 20, 0, true, 0, true, 0), "budget: a first file");
    b.kept(4u << 20, 0);
    check(b.bytes == (4u << 20), "budget: counted");
    check(b.fits(1, 4u << 20, false, 1, false, 1), "budget: a file replaced by a smaller one");
    b.kept(1, 4u << 20);
    check(b.bytes == 1, "budget: the old size is given back");
    b.bytes = kMaxFilesBytes - 10;
    check(b.fits(10, 0, true, 5, false, 3), "budget: up to the limit");
    check(!b.fits(11, 0, true, 5, false, 3), "budget: past the limit refused");
    check(b.fits(11, 1, false, 5, false, 3), "budget: past the limit, but replacing");
    check(!b.fits(static_cast<size_t>(-1), 0, true, 5, false, 3), "budget: no overflow");
    b.bytes = 0;
    check(!b.fits(1, 0, true, kMaxResourceFiles, false, 1), "budget: too many files in a resource");
    check(b.fits(1, 0, false, kMaxResourceFiles, false, 1), "budget: replacing one of them");
    check(!b.fits(1, 0, true, 0, true, kMaxResources), "budget: too many resources");
    check(b.fits(1, 0, true, 0, false, kMaxResources), "budget: a file of a resource we have");
    b.bytes = 5;
    b.dropped(9);
    check(b.bytes == 0, "budget: never below zero");
}

void untyped() {
    using namespace script_guard;
    auto all = [](uint32_t) { return true; };
    auto none = [](uint32_t) { return false; };
    check(!numberNamesMemory(0, all) && !numberNamesMemory(1, all) && !numberNamesMemory(0xFFFF, all), "number: the first 64 KB is never memory");
    check(numberNamesMemory(0x10000, all) && numberNamesMemory(0x3F800000, all) && numberNamesMemory(0xFFFFFFFFu, all),
          "number: memory there, refused");
    check(!numberNamesMemory(0x10000, none) && !numberNamesMemory(0x7FFE0000, none), "number: no memory there, a value");
    // A real address of this process, cut to 32 bits, when it is below 4 GB.
    auto committed = [](uint32_t v) {
        MEMORY_BASIC_INFORMATION mbi{};
        return VirtualQuery(reinterpret_cast<void*>(static_cast<uintptr_t>(v)), &mbi, sizeof mbi) && mbi.State == MEM_COMMIT;
    };
    void* low = VirtualAlloc(reinterpret_cast<void*>(0x20000000), 0x1000, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    if (low) {
        check(numberNamesMemory(0x20000000u, committed) && numberNamesMemory(0x20000FFFu, committed), "number: our own page below 4 GB");
        VirtualFree(low, 0, MEM_RELEASE);
        check(!numberNamesMemory(0x20000000u, committed), "number: the page freed, a value again");
    }

    check(arenaPlace(0, 1u << 20, 10) == 0, "arena: the first string");
    check(arenaPlace(11, 1u << 20, 10) == 16, "arena: 16 bytes apart");
    check(arenaPlace(0, kStringSlack + 10, 10) == 0, "arena: fits exactly with its slack");
    check(arenaPlace(0, kStringSlack + 9, 10) == static_cast<size_t>(-1), "arena: no room for the slack");
    check(arenaPlace(1u << 20, 1u << 20, 0) == static_cast<size_t>(-1), "arena: full");
    check(arenaPlace(0, 8u << 20, kMaxNativeString + 1) == static_cast<size_t>(-1), "arena: a string too long");
    check(arenaPlace(static_cast<size_t>(-8), 1u << 20, 1) == static_cast<size_t>(-1), "arena: no overflow");
}

// VI-DINO's own Lua, as the preludes are: what a script can call, and behind it a function it must never have. No tail
// calls, so each stays on the stack while it runs the script's function.
constexpr const char* kOurs = R"lua(
    local function hidden(f, ...) local r = table.pack(f(...)) return table.unpack(r, 1, r.n) end
    function Run(f, ...) local r = table.pack(hidden(f, ...)) return table.unpack(r, 1, r.n) end
    function Thread(f, ...) return coroutine.wrap(function(...) local r = table.pack(hidden(f, ...)) return table.unpack(r, 1, r.n) end)(...) end
    function Index(t, k) local v = t[k] return v end)lua";

// Runs `code` in the sandboxed state of `resource`, as the file `chunk` ("@shop/client.lua": how scripts.cpp names a
// resource's files), with the file's own function as its argument; true when it returns true.
bool lua(const std::string& code, const std::string& chunk = "@shop/client.lua", const char* resource = "shop") {
    lua_State* L = luaL_newstate();
    script_sandbox::open(L, resource);
    if (script_sandbox::loadOurs(L, kOurs, "@vidino/prelude.lua") != LUA_OK || lua_pcall(L, 0, 0, 0) != LUA_OK) check(false, lua_tostring(L, -1));
    bool ok = false;
    if (luaL_loadbuffer(L, code.data(), code.size(), chunk.c_str()) == LUA_OK && (lua_pushvalue(L, -1), lua_pcall(L, 1, 1, 0)) == LUA_OK) ok = lua_toboolean(L, -1) != 0;
    else printf("  lua: %s\n", lua_tostring(L, -1));
    lua_close(L);
    return ok;
}

void sandbox() {
    check(lua("return io == nil"), "no io");
    check(lua("return package == nil and require == nil"), "no package, no require");
    check(lua("return loadfile == nil and dofile == nil and loadstring == nil"), "no loadfile, dofile, loadstring");
    check(lua("return ffi == nil"), "no ffi");
    check(lua("return type(debug) == 'table' and type(debug.traceback) == 'function' and type(debug.getinfo) == 'function'"),
          "debug.traceback stays, with a getinfo");
    check(lua("local n = 0 for k in pairs(debug) do n = n + 1 end return n == 2"), "debug has those two only");
    check(lua("return debug.getlocal == nil and debug.setlocal == nil and debug.getupvalue == nil and debug.setupvalue == nil "
              "and debug.upvalueid == nil and debug.upvaluejoin == nil and debug.getregistry == nil and debug.getmetatable == nil "
              "and debug.setmetatable == nil and debug.getuservalue == nil and debug.setuservalue == nil and debug.sethook == nil "
              "and debug.gethook == nil and debug.debug == nil and getmetatable(debug) == nil"),
          "no other debug functions");
    check(lua("return os.execute == nil and os.getenv == nil and os.remove == nil and os.rename == nil and os.exit == nil "
              "and os.tmpname == nil and os.setlocale == nil"),
          "os without the process and file parts");
    check(lua("return type(os.time()) == 'number' and type(os.clock()) == 'number' and type(os.date('%Y')) == 'string' "
              "and os.difftime(2, 1) == 1"),
          "os clock functions stay");
    check(lua("return string.dump == nil and ('').dump == nil"), "no string.dump");
    check(lua("local f, e = load('\\27Lua\\84\\0') return f == nil and type(e) == 'string'"), "bytecode refused by load");
    check(lua("local f = load('\\27Lua', 'x', 'b') return f == nil"), "mode b asked for: still refused");
    check(lua("local f = load('return 1 + 1') return f and f() == 2"), "text chunks load");
    check(lua("local env = {x = 5} local f = load('return x', 'c', 't', env) return f() == 5"), "load with an env");
    check(lua("local f, e = pcall(error, 'x') return debug.traceback('m'):find('m') ~= nil"), "traceback works");
    check(lua("local L = package and package.loaded return L == nil"), "no package.loaded");
}

// The text `code` returns, run as the file `chunk` of a resource; with no resource, in a state with Lua's own debug.
std::string said(const char* code, const std::string& chunk, const char* resource) {
    lua_State* L = luaL_newstate();
    if (resource) script_sandbox::open(L, resource);
    else luaL_requiref(L, LUA_DBLIBNAME, luaopen_debug, 1);
    lua_settop(L, 0);
    std::string text = "?";
    if (luaL_loadbuffer(L, code, std::string(code).size(), chunk.c_str()) == LUA_OK) lua_pcall(L, 0, 1, 0);
    if (const char* s = lua_tostring(L, -1)) text = s;
    lua_close(L);
    return text;
}

// debug.getinfo: where the code at a stack level is, with FiveM's names for the files. Its func: getinfoFunc.
void getinfo() {
    check(lua("local i = debug.getinfo(1, 'Sl')\n"
              "return i.source == '@@shop/client.lua' and i.short_src == '@shop/client.lua' and i.currentline == 1 and i.namewhat == nil"),
          "getinfo: a file of the resource by FiveM's name");
    check(lua("local i = debug.getinfo(1) return i.source and i.short_src and i.currentline and i.namewhat and i.func and true"), "getinfo: all five unasked");
    check(lua("return select(2, pcall(error, 'x')) == 'x' and select(2, pcall(function() error('x') end)) == 'shop/client.lua:1: x' "
              "and debug.traceback():find('\\tshop/client.lua:1:', 1, true) ~= nil"),
          "getinfo: errors and tracebacks keep our names");
    // What ox_lib asks while it loads. Its resource/init.lua: which file set this field (level 2 of a __newindex)?
    check(lua(R"lua(
        local ours = {}
        local lib = setmetatable({}, { __newindex = function(t, k, v)
            rawset(t, k, v)
            if debug.getinfo(2, 'S').short_src:find('@shop/client') then ours[k] = true end
        end })
        function lib.notify() end
        load('local lib = ... function lib.other() end', '@@elsewhere/x.lua')(lib)
        return ours.notify and lib.other and not ours.other)lua"),
          "getinfo: which file set a field");
    // Its require: the first file above that is another's than its own, or nil at the end of the stack.
    const char* asks = R"lua(
        local who = load([[
            local level = 1
            while true do
                local i = debug.getinfo(level, 'S')
                if not i then return 'nobody' end
                local resource = i.source:match('^@@([^/]+)/')
                if resource and resource ~= 'lib' then return resource end
                level = level + 1
            end]], '@@lib/imports/require/shared.lua')
        local function ask() local found = who() return found end
        local _, through = pcall(ask)
        return ask() .. ' ' .. through .. ' ' .. coroutine.wrap(who)())lua";
    check(said(asks, "@shop/client.lua", "shop") == "shop shop nobody", "getinfo: who asked for a module");
    // Its class, up to 3.33 and in the community's version: was the caller called as a method?
    check(lua(R"lua(
        local private = setmetatable({}, { __index = function() return debug.getinfo(2, 'n').namewhat end })
        local shop = {}
        function shop:read() local v = private.x return v end
        local function read() local v = private.x return v end
        return shop:read() == 'method' and read() == 'local')lua"),
          "getinfo: how a function was called");

    // Names that are not the resource's files stay as Lua gives them: a script picks its own for what it loads.
    const char* source = "return debug.getinfo(1, 'S').source";
    const char* shortSrc = "return debug.getinfo(1, 'S').short_src";
    for (const char* chunk : {"@@lib/imports/x.lua", "@other/x.lua", "@shopping/x.lua", "@shop-2/x.lua", "@shop", "@x.lua", "=x", "return 1", "=[C]"}) {
        check(said(source, chunk, "shop") == chunk, (std::string("getinfo: source stays: ") + chunk).c_str());
        check(said(shortSrc, chunk, "shop") == said(shortSrc, chunk, nullptr), (std::string("getinfo: short_src stays: ") + chunk).c_str());
    }
    // Our own Lua goes by the name FiveM's has, which its libraries look for (ox_lib's `require` compares it whole).
    for (const char* chunk : {"@vidino/prelude.lua", "@vidino/prelude_compat.lua", "@vidino/prelude_runtimes.lua"})
        for (const char* resource : {"shop", "vidino"}) {
            check(said(source, chunk, resource) == "@citizen:/scripting/lua/scheduler.lua", "getinfo: our own Lua, source");
            check(said(shortSrc, chunk, resource) == "citizen:/scripting/lua/scheduler.lua", "getinfo: our own Lua, short_src");
        }
    check(said(source, "@vidino/client.lua", "vidino") == "@@vidino/client.lua", "getinfo: a resource called vidino");
    // A long name is cut as Lua cuts FiveM's: the same text, whatever its length.
    for (size_t n = 1; n <= 130; ++n) {
        const std::string file = "@shop/" + std::string(n, 'a') + std::to_string(n) + ".lua";
        if (said(shortSrc, file, "shop") == said(shortSrc, "@" + file, nullptr) && said(source, file, "shop") == "@" + file) continue;
        check(false, ("getinfo: a name of " + std::to_string(file.size()) + " characters").c_str());
    }

    check(lua("local ok, i = pcall(debug.getinfo, 0) return ok and i.source == '=[C]' and i.short_src == '[C]' and i.currentline == -1"),
          "getinfo: a C function");
    check(lua("for _, n in ipairs({ -1, 50, 0x7fffffff, 0x80000000, 0x100000000, 0x100000001, math.maxinteger, math.mininteger }) do "
              "if debug.getinfo(n) ~= nil then return false end end return true"),
          "getinfo: no such level");
    check(lua("return next(debug.getinfo(1, '')) == nil and next(debug.getinfo(1, 'Lurt')) == nil"), "getinfo: the letters that give nothing");
    check(lua("return not pcall(debug.getinfo, 1, 'x') and not pcall(debug.getinfo, 1, '>S') and not pcall(debug.getinfo, 1, 'S>') "
              "and not pcall(debug.getinfo, 1, {}) and not pcall(debug.getinfo) and not pcall(debug.getinfo, 'a') and not pcall(debug.getinfo, 1.5)"),
          "getinfo: wrong arguments refused");
    check(lua("local f = function() end return not pcall(debug.getinfo, f) and not pcall(debug.getinfo, f, 'S') "
              "and not pcall(debug.getinfo, coroutine.create(f), 0) and not pcall(debug.getinfo, coroutine.running(), 1, 'S') "
              "and not pcall(debug.getinfo, _G) and not pcall(debug.getinfo, print, 'f') and not pcall(debug.getinfo, f, 'f') "
              "and not pcall(debug.getinfo, f, '>f') and not pcall(debug.getinfo, setmetatable({}, { __call = f, __index = f }), 'f')"),
          "getinfo: takes no function, coroutine or table");
    check(lua("debug.getinfo(1).source = 'x' return debug.getinfo(1).source == '@@shop/client.lua' and getmetatable(debug.getinfo(1)) == nil"),
          "getinfo: a table of its own each time");
}

// Its func: the functions that this resource's scripts made, and no other.
void getinfoFunc() {
    check(lua(R"lua(
        local main = ...
        local function me() return debug.getinfo(1, 'f').func, debug.getinfo(1).func, debug.getinfo(2, 'Sf').func end
        local a, b, c = me()
        local shop = {}
        function shop:read() local i = debug.getinfo(1, 'f') return i.func == shop.read and next(i) == 'func' and next(i, 'func') == nil end
        local file = load("local i = debug.getinfo(1, 'f') return i.func", '@@lib/imports/x.lua')
        return a == me and b == me and c == main and shop:read() and file() == file)lua"),
          "getinfo: func is the function at that level");
    // What ox_lib's class asks from 3.34 on: is one of the callers a method of the class? It stops at the first without one.
    check(lua(R"lua(
        local shop, kept = {}, { stock = 3 }
        local private = setmetatable({}, { __index = function(_, key)
            local level = 2
            while true do
                local at = debug.getinfo(level, 'f')
                if not (at and at.func) then return nil end
                for _, method in pairs(shop) do if method == at.func then return kept[key] end end
                level = level + 1
            end
        end })
        local function read() local n = private.stock return n end
        function shop:count() local n = private.stock return n end
        function shop:through() local n = read() return n end
        return shop:count() == 3 and shop:through() == 3 and read() == nil and private.stock == nil
            and select(2, pcall(shop.count)) == 3 and Run(shop.count) == 3 and Thread(shop.through) == 3 and Run(read) == nil)lua"),
          "getinfo: a method of the class asks for a private field");

    // Wherever the script's function is called from, by any letters: plain values, and of functions only those it made
    // itself.
    const char* wherever = R"lua(
        local mine, looks, given, kept, deepest = { [(...)] = true }, 0, 0, 0, 0
        local function own(f) mine[f] = true return f end
        local kinds = { source = 'string', short_src = 'string', currentline = 'number', namewhat = 'string' }
        local look = own(function()
            for _, what in ipairs({ 'S', 'l', 'n', 'L', 'u', 'r', 't', 'f', 'SlnrutLf', 'fS', 'unasked' }) do
                local level = 0
                while true do
                    local i
                    if what == 'unasked' then i = debug.getinfo(level) else i = debug.getinfo(level, what) end
                    if not i then break end
                    for k, v in pairs(i) do
                        if k == 'func' then assert(mine[v], 'a function that is not of the script, at level ' .. level)
                        else assert(type(v) == kinds[k], k) end
                    end
                    if i.source and what ~= 'S' then  -- those in C and ours have none, and all others have it
                        local others = i.source == '=[C]' or i.source == '@citizen:/scripting/lua/scheduler.lua'
                        assert((i.func == nil) == others, i.source)
                        if others then kept = kept + 1 else given = given + 1 end
                    end
                    level = level + 1
                end
                deepest = math.max(deepest, level)
            end
            looks = looks + 1
        end)
        local function says(value) return own(function() look() return value end) end
        local before, wrong = 0, {}
        local function at(where, times)  -- it was called there: the check above is no good if it never ran
            if looks - before ~= (times or 1) then wrong[#wrong + 1] = where .. ' ' .. looks - before end
            before = looks
        end
        look() at('here')
        assert(pcall(look)) at('pcall')
        xpcall(error, look) at('a handler, over error')
        xpcall(own(function() local x = nil + 1 end), look) at('a handler, over the script')
        xpcall(Run, look, error, 'x') at('a handler, over ours')
        coroutine.wrap(look)() at('a coroutine')
        assert(coroutine.resume(coroutine.create(look))) at('a coroutine resumed')
        Run(look) at('ours')
        Thread(look) at('ours, in a coroutine')
        assert(Run(pcall, look)) at('ours and pcall')
        Run(coroutine.wrap(look)) at('ours and a coroutine')
        Run(own(function() Run(look) end)) at('ours twice')
        load(look) at('a reader function')
        Run(load, look) at('ours and a reader function')
        table.sort({ 2, 1 }, says(false)) at('sort', looks - before)
        string.gsub('xx', 'x', look) at('gsub', 2)
        for _ in look do end at('an iterator')
        local meta = { __index = look, __newindex = look, __call = look, __close = look, __pairs = look, __metatable = false }
        for _, name in ipairs({ 'add', 'sub', 'mul', 'div', 'mod', 'pow', 'unm', 'idiv', 'band', 'bor', 'bxor', 'shl', 'shr', 'bnot', 'concat', 'eq', 'lt', 'le' }) do
            meta['__' .. name] = look
        end
        meta.__len, meta.__tostring = says(1), says('x')
        local t, u = setmetatable({}, meta), setmetatable({}, meta)
        local _ = t.x at('__index')
        t.x = 1 at('__newindex')
        t() at('__call')
        do local c <close> = t end at('__close')
        pcall(own(function() local c <close> = t error('x') end)) at('__close, over an error')
        local w = coroutine.create(own(function() local c <close> = t coroutine.yield() end))
        coroutine.resume(w) coroutine.close(w) at('__close, of a coroutine')
        _ = pairs(t) at('__pairs')
        _ = { t + 1, t - 1, t * 1, t / 1, t % 1, t ^ 1, -t, t // 1, t & 1, t | 1, t ~ 1, t << 1, t >> 1, ~t, t .. 'x', t == u, t < u, t <= u } at('the operators', 18)
        _ = #t at('__len')
        _ = tostring(t) at('__tostring')
        _ = ('%s'):format(t) at('format')
        local list = setmetatable({}, { __index = says('1'), __len = own(function() return 1 end), __newindex = look })
        _ = table.concat(list) at('concat')
        _ = table.unpack(list, 1, 1) at('unpack')
        table.insert(list, 'x') at('insert')
        table.move(list, 1, 1, 2) at('move', 2)
        _ = ipairs(list)(list, 0) at('ipairs')
        _ = os.time(setmetatable({}, { __index = own(function(_, k) look() return k == 'year' and 2026 or 1 end) })) at('os.time', 7)
        _ = Index(t, 'x') at('ours, __index')
        setmetatable({}, { __gc = look }) collectgarbage() at('__gc')
        assert(#wrong == 0, table.concat(wrong, ', '))
        return looks > 60 and given > 200 and kept > 200 and deepest >= 7)lua";
    check(lua(wherever), "getinfo: only the script's own functions, wherever it is asked");
    // A server may call a resource `vidino`: the names of its files start as ours do, up to "@vidino/".
    for (const char* file : {"@vidino/client.lua", "@vidino/pre.lua", "@vidino/client/prelude.lua"})
        check(lua(wherever, file, "vidino"), (std::string("getinfo: a resource called vidino, only its own functions: ") + file).c_str());

    // The original load takes binary chunks, and is on the stack while a reader function runs: right under it, and then
    // the one that scripts have. Neither comes out, nor when getinfo is what handles the reader's error (the error is the
    // level it looks at).
    check(lua(R"lua(
        local main = ...
        local levels, asked, at = nil, 0, 0
        local function is(i, level)
            local want = levels[level + 1] or nil
            assert(i.func == want and (want ~= nil or i.source == '=[C]'), 'level ' .. level)
        end
        local function reader()
            for level = 0, #levels - 1 do is(debug.getinfo(level, 'fS'), level) end
            assert(debug.getinfo(#levels) == nil)
            asked = asked + 1
        end
        local function fails() error(at) end
        levels = { false, reader, false, false, main }
        assert(load(reader))
        assert(load(reader, 'x', 'b'))
        levels = { false, reader, false, false }
        assert(coroutine.wrap(load)(reader))
        levels = { false, false, fails, false, false, false, main }
        for level = 0, 6 do
            at = level
            local ok, none, i = xpcall(load, debug.getinfo, fails)
            assert(ok and none == nil)
            is(i, level)
        end
        for _, mode in ipairs({ 'b', 'bt', 't', false }) do  -- the one that scripts have reads text only from a reader too
            local text = '\27Lua'
            local f, why = load(function() local s = text text = nil return s end, 'x', mode or nil)
            assert(f == nil and why:find('binary', 1, true), why)
        end
        return asked == 3)lua"),
          "getinfo: the original load never comes out from under a reader function");

    // getinfo as the function that C or ours call: level 1 is who calls it.
    check(lua(R"lua(
        local main = ...
        local _, byPcall = pcall(debug.getinfo, 1, 'f')
        local _, itself = pcall(debug.getinfo, 0, 'f')
        local _, thrower = xpcall(error, debug.getinfo, 1)
        local _, above = xpcall(error, debug.getinfo, 3)
        local alone = coroutine.wrap(debug.getinfo)(0, 'f')
        local hidden, run, past = Run(debug.getinfo, 1, 'f'), Run(debug.getinfo, 2, 'f'), Run(debug.getinfo, 3, 'f')
        for _, i in ipairs({ byPcall, itself, thrower, alone, hidden, run }) do assert(type(i) == 'table' and i.func == nil) end
        return above.func == main and past.func == main)lua"),
          "getinfo: func of who calls it");
    check(lua(R"lua(
        local main = ...
        getmetatable('').__index = debug.getinfo  -- ('1').f asks for the function that has the text
        local here, ours = ('1').f, Index('1', 'f')
        return here.func == main and type(ours) == 'table' and ours.func == nil)lua"),
          "getinfo: func through the metatable of strings");
    // A script that calls its own code by our name only loses what it had.
    check(lua(R"lua(
        local ask = "local i = debug.getinfo(1, 'fS') return i.func, i.source"
        for _, name in ipairs({ '@vidino/prelude.lua', '@vidino/prelude_compat.lua', '@vidino/prelude' }) do
            local func, source = load(ask, name)()
            if func ~= nil or source ~= '@citizen:/scripting/lua/scheduler.lua' then return false end
        end
        return true)lua"),
          "getinfo: code by our name has no func");
    lua_State* L = luaL_newstate();
    check(script_sandbox::loadOurs(L, "return 1", "@vidino/prelude_new.lua") == LUA_OK && lua_isfunction(L, -1), "our own Lua: by a name of ours");
    for (const char* name : {"@vidino/other.lua", "@citizen:/scripting/lua/scheduler.lua", "@shop/client.lua", "vidino/prelude.lua", "=ours", ""})
        check(script_sandbox::loadOurs(L, "return 1", name) != LUA_OK && lua_isstring(L, -1), (std::string("our own Lua: not by the name ") + name).c_str());
    lua_close(L);
}

}  // namespace

int main() {
    names();
    files();
    containment();
    gate();
    imports();
    budget();
    untyped();
    sandbox();
    getinfo();
    getinfoFunc();
    if (g_failed) {
        printf("%d check(s) failed\n", g_failed);
        return 1;
    }
    printf("script_guard_test: all checks passed\n");
    return 0;
}
