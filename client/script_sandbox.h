// The libraries a client script's Lua state gets (see script_sandbox.cpp). Free of the game, so that
// script_guard_test.cpp can test it with only the Lua library.
#pragma once

struct lua_State;

namespace script_sandbox {

// Opens the allowed libraries in a fresh state and takes away the rest:
//   base (no dofile, loadfile; `load` reads text only), coroutine, table, string (no dump), math, utf8,
//   os with only clock, date, time and difftime, debug with only traceback and a getinfo of ours that says
//   where the code at a stack level is and never gives a function.
// No io, no package or require, no ffi.
// `resource`: whose state it is. getinfo gives its files FiveM's names, "@@resource/file".
void open(lua_State* L, const char* resource);

}  // namespace script_sandbox
