// The libraries of a client script's Lua state (script_sandbox.h).
#include "script_sandbox.h"

extern "C" {
#include "lauxlib.h"
#include "lua.h"
#include "lualib.h"
}

#include <climits>
#include <cstring>
#include <initializer_list>
#include <string_view>

namespace script_sandbox {
namespace {

// `load` that reads text only, whatever mode the caller asks for.
int loadText(lua_State* L) {
    int n = lua_gettop(L);
    lua_pushvalue(L, lua_upvalueindex(1));  // the original load
    lua_pushvalue(L, 1);
    if (n >= 2) lua_pushvalue(L, 2); else lua_pushnil(L);
    lua_pushstring(L, "t");
    int args = 3;
    if (n >= 4) {
        lua_pushvalue(L, 4);
        args = 4;
    }
    lua_call(L, args, LUA_MULTRET);
    return lua_gettop(L) - n;
}

// The chunks of VI-DINO's own Lua start with this (scripts.cpp: prelude.lua, prelude_compat.lua, prelude_runtimes.lua).
constexpr std::string_view kOurChunks = "@vidino/prelude";

bool isOurs(std::string_view chunk) { return chunk.compare(0, kOurChunks.size(), kOurChunks) == 0; }

// What FiveM calls its own there. Scripts that look for who called them skip that name, some by comparing it whole.
constexpr std::string_view kFiveMRuntime = "citizen:/scripting/lua/scheduler.lua";

// A file's name as Lua shortens it for short_src (luaO_chunkid): the end of it after "..." when it is too long.
void pushShortName(lua_State* L, std::string_view name) {
    constexpr size_t kMost = LUA_IDSIZE - 1, kDots = 3;
    if (name.size() <= kMost) {
        lua_pushlstring(L, name.data(), name.size());
        return;
    }
    name.remove_prefix(name.size() - (kMost - kDots));
    lua_pushliteral(L, "...");
    lua_pushlstring(L, name.data(), name.size());
    lua_concat(L, 2);
}

// `debug.getinfo(level [, what])` that says where the code at a stack level is, `source` and `short_src` ('S') and
// `currentline` ('l'), how it was called, `namewhat` ('n': "method", "local"...), and which function it is, `func` ('f').
// FiveM's libraries ask for these (ox_lib: the first ones as it loads, `func` to know a class's own methods). The other
// letters of Lua's own are taken and give nothing.
// `func` is only for the functions of what this resource's scripts loaded, which they made themselves. Never one in C:
// the original load is on the stack while a reader function runs, and it takes binary chunks. Never one of our own Lua
// (loadOurs): they are called with what the host gives and were written for our callers only.
// Nor is a function or a coroutine taken in place of the level: what can be asked about is the calls of the coroutine
// that asks.
// Upvalue 1: "@resource/", the start of the names of this resource's files.
int getinfo(lua_State* L) {
    const lua_Integer level = luaL_checkinteger(L, 1);
    const char* what = luaL_optstring(L, 2, "Slnf");
    if (what[std::strspn(what, "SlnrutLf")] != '\0') return luaL_argerror(L, 2, "invalid option");
    lua_Debug d;
    if (level < 0 || level > INT_MAX || !lua_getstack(L, static_cast<int>(level), &d)) {
        lua_pushnil(L);  // past the last level, as in Lua
        return 1;
    }
    lua_getinfo(L, "Sln", &d);
    const std::string_view source(d.source, d.srclen);
    lua_createtable(L, 0, 5);
    if (std::strchr(what, 'f') && !isOurs(source)) {
        lua_getinfo(L, "f", &d);  // pushes it
        if (lua_iscfunction(L, -1)) lua_pop(L, 1);
        else lua_setfield(L, -2, "func");
    }
    if (std::strchr(what, 'S')) {
        size_t n = 0;
        const char* own = lua_tolstring(L, lua_upvalueindex(1), &n);
        const std::string_view files(own, n);
        // FiveM's name, without the '@' that starts it, where ours is another: a resource's file is
        // "@@resource/file" there and "@resource/file" here (so our errors and tracebacks say "resource/file:12").
        std::string_view name;
        if (isOurs(source)) name = kFiveMRuntime;
        else if (source.compare(0, files.size(), files) == 0) name = source;
        if (name.empty()) {
            lua_pushlstring(L, source.data(), source.size());
            lua_setfield(L, -2, "source");
            lua_pushstring(L, d.short_src);
        } else {
            lua_pushliteral(L, "@");
            lua_pushlstring(L, name.data(), name.size());
            lua_concat(L, 2);
            lua_setfield(L, -2, "source");
            pushShortName(L, name);
        }
        lua_setfield(L, -2, "short_src");
    }
    if (std::strchr(what, 'l')) {
        lua_pushinteger(L, d.currentline);
        lua_setfield(L, -2, "currentline");
    }
    if (std::strchr(what, 'n')) {
        lua_pushstring(L, d.namewhat);
        lua_setfield(L, -2, "namewhat");
    }
    return 1;
}

// Replaces global table `lib` with a new table holding only `keep` of its fields.
void keepOnly(lua_State* L, const char* lib, std::initializer_list<const char*> keep) {
    lua_getglobal(L, lib);
    lua_newtable(L);
    if (lua_istable(L, -2)) {
        for (const char* k : keep) {
            lua_getfield(L, -2, k);
            lua_setfield(L, -2, k);
        }
    }
    lua_setglobal(L, lib);
    lua_pop(L, 1);
    // The copy in package.loaded (luaL_requiref put it there) goes too: nothing may reach the original.
    lua_getfield(L, LUA_REGISTRYINDEX, LUA_LOADED_TABLE);
    if (lua_istable(L, -1)) {
        lua_getglobal(L, lib);
        lua_setfield(L, -2, lib);
    }
    lua_pop(L, 1);
}

}  // namespace

void open(lua_State* L, const char* resource) {
    luaL_requiref(L, LUA_GNAME, luaopen_base, 1);
    luaL_requiref(L, LUA_COLIBNAME, luaopen_coroutine, 1);
    luaL_requiref(L, LUA_TABLIBNAME, luaopen_table, 1);
    luaL_requiref(L, LUA_STRLIBNAME, luaopen_string, 1);
    luaL_requiref(L, LUA_MATHLIBNAME, luaopen_math, 1);
    luaL_requiref(L, LUA_UTF8LIBNAME, luaopen_utf8, 1);
    luaL_requiref(L, LUA_DBLIBNAME, luaopen_debug, 1);
    luaL_requiref(L, LUA_OSLIBNAME, luaopen_os, 1);
    lua_pop(L, 8);
    keepOnly(L, LUA_OSLIBNAME, {"clock", "date", "time", "difftime"});
    keepOnly(L, LUA_DBLIBNAME, {"traceback"});  // the prelude's error reports use it
    lua_getglobal(L, LUA_DBLIBNAME);
    lua_pushfstring(L, "@%s/", resource);
    lua_pushcclosure(L, getinfo, 1);  // ours, not Lua's
    lua_setfield(L, -2, "getinfo");
    lua_pop(L, 1);
    // string.dump only makes binary chunks, which load refuses; it goes as well. The strings' own
    // metatable points at the same table, so this covers ("").dump too.
    lua_getglobal(L, LUA_STRLIBNAME);
    lua_pushnil(L);
    lua_setfield(L, -2, "dump");
    lua_pop(L, 1);
    for (const char* k : {"dofile", "loadfile", "require", "package", "io", "ffi", "loadstring"}) {
        lua_pushnil(L);
        lua_setglobal(L, k);
    }
    lua_getglobal(L, "load");
    lua_pushcclosure(L, loadText, 1);
    lua_setglobal(L, "load");
}

int loadOurs(lua_State* L, const char* text, const char* name) {
    if (isOurs(name)) return luaL_loadbuffer(L, text, std::strlen(text), name);
    lua_pushfstring(L, "%s: our own Lua has a name that starts with %s", name, kOurChunks.data());
    return LUA_ERRSYNTAX;
}

}  // namespace script_sandbox
