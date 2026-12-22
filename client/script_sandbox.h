// The libraries a client script's Lua state gets (see script_sandbox.cpp). Free of the game, so that
// script_guard_test.cpp can test it with only the Lua library.
#pragma once

struct lua_State;

namespace script_sandbox {

// Opens the allowed libraries in a fresh state and takes away the rest:
//   base (no dofile, loadfile; `load` reads text only), coroutine, table, string (no dump), math, utf8,
//   os with only clock, date, time and difftime, debug with only traceback and a getinfo of ours that says
//   where the code at a stack level is, and gives a function only when it is one of the scripts' own.
// No io, no package or require, no ffi.
// `resource`: whose state it is. getinfo gives its files FiveM's names, "@@resource/file".
void open(lua_State* L, const char* resource);

// Compiles VI-DINO's own Lua (the preludes) and leaves it on the stack, as luaL_loadbuffer does. Its name has to start
// with "@vidino/prelude" or it is an error: by that name getinfo never gives one of its functions.
int loadOurs(lua_State* L, const char* text, const char* name);

}  // namespace script_sandbox
