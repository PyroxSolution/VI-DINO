// TASK_GO_STRAIGHT_TO_COORD as the game reads it (rp-beta6 probe 7, from the exe: handler 0x44C5BE0 copies argument
// cells 2-11 byte for byte into an 80-byte C struct and calls 0x44E7260). The struct is packed by 4 bytes:
//   +0x00 target x, y, z, w   +0x10 f32 speed (move blend ratio)   +0x14 i32 timeout ms (-1 none)
//   +0x18 u8 flag             +0x1C f32 slide distance             +0x20 f32 final heading (40000 = none)
//   +0x24 16-byte entity to face (zero: none)                     +0x40 x, y, z, w to face (all zero: use +0x20)
// Header-only and free of the game: the client's own calls (vidino.cpp) and the scripts' (scripts.cpp) share it.
#pragma once
#include <cstdint>
#include <cstring>

namespace gostraight {

constexpr uint64_t kNative = 0xB0E190742894A84Bull;

// What goes after the ped (whose reference is cells 0 and 1).
struct Cells {
    uint64_t c[10];
};

inline Cells cells(float x, float y, float z, float speed, int32_t timeoutMs, float slide, float heading) {
    uint8_t s[80] = {};
    std::memcpy(s + 0x00, &x, 4);
    std::memcpy(s + 0x04, &y, 4);
    std::memcpy(s + 0x08, &z, 4);
    std::memcpy(s + 0x10, &speed, 4);
    std::memcpy(s + 0x14, &timeoutMs, 4);
    std::memcpy(s + 0x1C, &slide, 4);
    std::memcpy(s + 0x20, &heading, 4);
    Cells out;
    static_assert(sizeof out.c == sizeof s, "the struct is ten cells");
    std::memcpy(out.c, s, sizeof s);
    return out;
}

}  // namespace gostraight
