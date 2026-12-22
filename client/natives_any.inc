// What the untyped arguments ('a' in natives_fivem.inc) of the game's named natives are, so that no script makes the
// game write to or read from an address that is none. Written by hand. Every named native with one has a row here;
// scripts_test --pointer-test goes through the whole table and fails for one that has none.
//
// { FiveM name, id, one letter for each untyped argument, in order },  // what it is
//
//   The game writes there. A script leaves the argument out, as in FiveM, and gets what was written as one more result:
//     i  an int, a hash or a BOOL     f  a float     v  a Vector3     e  an entity
//   The game reads it and writes it back. A script gives the number, as in FiveM, and gets what is there after:
//     I  an int (a blip, a sequence)  E  an entity: the game takes the address of its 16-byte reference
//   Not an address of the script's:
//     s  a text; a number becomes its text, as in FiveM, and nothing, false or 0 an empty one     0  always 0
//     a  nobody has said what it is, but the native works in the game with what scripts give it, so it gets that: the
//        copy of a text, or a number that is not the address of any memory
//   Instead of those, one letter that refuses the whole native with a Lua error, before the game is called:
//     #  it takes the address of a list or a structure of the game's
//     ?  what its arguments are in GTA VI is not known: the signatures do not agree with the table, or there is none
//     !  it hangs or closes the game
//
// Where the types come from (2026-12-22): the signature of each native in gta6.gg's catalogue (data 20261129), next to
// FiveM's (runtime.fivem.net/doc/natives.json) and alloc8or's for GTA V and RDR3, and the number of cells GTA VI's own
// scripts pass (ViceHook's NativeDB). Where the catalogue has no types, an older signature counts only if its cells add
// up to the same number; the comment says so. An `a` that turned out to be a value is typed in natives_fivem.inc instead
// (tools/natives_vidino_names.json, param_types). Of those the game reads, 97 in 100 are addresses, so one that nothing
// is known of is refused, not tried. Natives with no name (N_0x...) are not here.
//
// SET_AMMO_IN_CLIP takes no weapon hash in GTA VI: given one, its handler faults while it holds a lock of the game's,
// and the game freezes and aborts 30 s later (0.3.5-beta.8, seen when another player reloaded). GetCurrentPedWeapon(ped,
// true), as FiveM's scripts call it, had the game write the weapon at address 1, with the same end (2026-12-21).
{"AddRelationshipGroup", 0xD6A6DBC9C781CF9Aull, "i"},  // the group
{"AddRope", 0xF64ADA162607BAABull, "?"},  // an address last in the older games, and the rest is not in their order
{"CanStartItemInteraction", 0x09D93418D2E643B2ull, "?"},
{"ClearSequenceTask", 0x63B77273C7BEBDD1ull, "I"},  // the sequence
{"ClonePed", 0xF6BF758C39719D5Aull, "?"},
{"CreateNewScriptedPedAmbientSpeech", 0x9C643B9A8D1B2E3Bull, "#"},
{"CreateScenarioPointHash", 0xBE24A75E6B48BA31ull, "a"},  // tried in the game (VI-MP/VI-MP#530)
{"CreateScenarioPointHashAttachedToEntity", 0x658BF9B286B54EC8ull, "a"},  // the same argument as CreateScenarioPointHash's
{"CreateShockingEvent", 0xC465D7B835ECEA3Cull, "#"},
{"CreateSpeedVolume", 0x51891F834418971Cull, "?"},
{"DatabindingAddDataBoolFromPath", 0x7147EE9826BD19E9ull, "?"},
{"DeleteCarriable", 0x50E65678F2F24D49ull, "E"},
{"DeleteEntity", 0x42E65B68B32C7387ull, "E"},
{"DeleteMissionTrain", 0xF8174A8FF2C9CF04ull, "E"},
{"DeleteObject", 0x78DD3D9C6CE6EBD9ull, "E"},
{"DeletePed", 0x066C9A3A33F10EBFull, "E"},
{"DeleteScenarioPoint", 0xB0A5FD7C7E6B7201ull, "E"},
{"DeleteVehicle", 0x73B58F071DF56F62ull, "E"},
{"DrawSpriteAlphaModeUv", 0x7EA9CE4910A25596ull, "?"},
{"EventsUiPeekMessage", 0x0D8086C86FDC8EFCull, "#"},
{"FireSingleBullet", 0x95D5986334365DE0ull, "#"},
{"GetActualScreenResolution", 0xB7AE79EB148BBA50ull, "ii"},  // width, height
{"GetAmmoInClipByInventoryUid", 0x767F0AE99870FF7Aull, "#"},
{"GetAmmoInPedWeaponFromGuid", 0xDE0AE69BB7DC0EC5ull, "#"},
{"GetBestPedShortarmGuid", 0xB83308C90AD426B4ull, "#"},
{"GetBestPedWeaponInInventory", 0xEB3717478467AFF9ull, "#"},
{"GetClosestFirePos", 0x80BB7D9E49B9049Aull, "v"},  // where
{"GetClosestPed", 0x58807E9B3CC54789ull, "e"},  // the ped
{"GetClosestRoad", 0x5A8F016DECD0AD44ull, "vviif"},  // both ends of the road, its lanes each way, its width (FiveM's signature, and its 10 cells)
{"GetClosestVehicleNodeWithHeading", 0x34DBCCABDC3002B3ull, "vf"},  // the node, its heading
{"GetColorFromName", 0x05064E36467E22D2ull, "iiii"},  // red, green, blue, alpha
{"GetCoordsOfProjectileTypeWithinDistance", 0x97EFAD2028C369F5ull, "v"},  // where
{"GetCurrWeatherState", 0xCBD0EB0DF539864Dull, "iif"},  // the weather, the next one, how far between them
{"GetCurrentAmmoTypeFromGuid", 0xA9A929595062E985ull, "#"},
{"GetCurrentPedVehicleWeapon", 0x32C7CD23EFE8A7D4ull, "i"},  // the weapon
{"GetCurrentPedWeapon", 0x465FE2ABC5781BB4ull, "i"},  // the weapon
{"GetDiscoverableNameHashAndTypeForEntity", 0xC4007492FEC69C85ull, "i"},  // the type
{"GetEntityPlayerIsFreeAimingAt", 0xF47CF152597E83EEull, "e"},  // the entity
{"GetEntityQuaternion", 0x2EDAE1E0ED4ED0A7ull, "ffff"},  // x, y, z, w (FiveM's signature, and its 6 cells)
{"GetEntityWorldPositionOfDimensions", 0xE85EAEBA0C025659ull, "vv"},  // the least corner, the greatest
{"GetEventData", 0xB43C52820BB931FCull, "#"},
{"GetForcedWeather", 0x0A2C87B322A9F541ull, "ii"},  // the weather, the next one
{"GetGroundZAndMaterialFor3dCoord", 0x004F7197441A49C1ull, "?"},
{"GetGroundZAndNormalFor3dCoord", 0x9CE61954D5D63565ull, "fv"},  // the height, the normal
{"GetGroupSize", 0xA35F65BA7219601Cull, "ii"},  // whether it has a leader, how many follow
{"GetHashKey", 0x36D40BF6D8EA1B16ull, "s"},
{"GetHudScreenPositionFromWorldPosition", 0x710EF4BD4C637E9Dull, "ff"},  // x, y
{"GetInteriorLocationAndNamehash", 0xC3D4FD797BAE1782ull, "vi"},  // where, the name
{"GetLengthOfLiteralString", 0x80C6E1F184E0E32Eull, "s"},
{"GetLinePlaneIntersection", 0x3BD7DA745495FB31ull, "f"},  // how far along the line
{"GetMaxAmmo", 0x85DF36CC23E9EDD3ull, "i"},  // the most it takes
{"GetMaxAmmoByType", 0x8CB2BC12796D1755ull, "i"},  // the most it takes
{"GetModelDimensions", 0x2FAB58182347222Aull, "vv"},  // the least corner, the greatest
{"GetNavmeshRouteDistanceRemaining", 0x238B29D2390A3F43ull, "fi"},  // the distance, whether the path is ready
{"GetNthClosestVehicleNodeFavourDirection", 0x9F9D0EB5D053DCA5ull, "?"},
{"GetNthClosestVehicleNodeIdWithHeading", 0x58088992BEEB1557ull, "fi"},  // the heading, the lanes (RedM's signature and the game's; FiveM's says a place)
{"GetPedCurrentMoveBlendRatio", 0x2D3AC8F409FE9A1Eull, "ff"},  // x, y
{"GetPedLastDamageBone", 0x42615B6328A69F09ull, "i"},  // the bone
{"GetPedNearbyPeds", 0x8173B594DC070A03ull, "#"},
{"GetPedNearbyVehicles", 0x05DEF27D30079634ull, "#"},
{"GetPedWeaponGuidAtAttachPoint", 0xA71ADD9A96D61DDEull, "#"},
{"GetPedWeapontypeInSlot", 0x12BD107A5DF6EB7Dull, "?"},
{"GetPlayerDismountTimestamp", 0x7F8ADB0301DBABC2ull, "?"},
{"GetPlayerFreeAimClosestEntity", 0x13EB5E998516C3BAull, "e"},  // the entity
{"GetPlayerInteractionTargetEntity", 0x3CD0DB1EC11E0857ull, "e"},  // the entity
{"GetPlayerTargetEntity", 0x6637598F5199C222ull, "e"},  // the entity
{"GetPositionBySideOfRoad", 0x737FF61BE90B904Eull, "v"},  // where
{"GetPosixTime", 0x587B1BAA6FCC752Bull, "iiiiii"},  // year, month, day, hour, minute, second (FiveM's signature, and its 6 cells)
{"GetProjectileOfProjectileTypeWithinDistance", 0x9EFA59526A876795ull, "ve"},  // where, the projectile
{"GetPropForScenarioPoint", 0x7B50C4B17652077Aull, "?"},
{"GetRandomVehicleNode", 0xBF48C5826C1F247Bull, "vi"},  // where, the node
{"GetSafeCoordForPed", 0x75BE663549E37178ull, "v"},  // where
{"GetScenarioPointsInArea", 0x1421E34ACBA13C48ull, "#"},
{"GetScreenCoordFromWorldCoord", 0x3374F13934AF2850ull, "ff"},  // x, y
{"GetShapeTestResult", 0xAEF704E212175383ull, "ivve"},  // whether it hit, where, the surface's normal, what
{"GetShapeTestResultIncludingMaterial", 0xCB8BC0376085ADD5ull, "ivvie"},  // whether it hit, where, the surface's normal, its material, what (FiveM's signature, and its 6 cells)
{"GetSpawnDataForRoadNode", 0xA4747B395C86E46Eull, "vf"},  // where, the heading
{"GetStreetNameAtCoord", 0x4B3E1B3FD14BEF8Dull, "ii"},  // the street, the crossing road
{"GetVehicleColours", 0x9CD285459F2C40F9ull, "ii"},  // the first colour, the second
{"GetVehicleIsDummy", 0x34EC359184E16AE4ull, "?"},
{"GetVehicleNodePosition", 0xDB211E0471728D00ull, "v"},  // where
{"GetVehicleNodeProperties", 0x578EFCBCA05A775Eull, "ii"},  // the density, the flags (FiveM's signature, and its 4 cells)
{"GetVehiclePetrolCapacityAndLevel", 0x9D3825FF88C2ACF0ull, "ff"},  // the tank, what is in it (VI-DINO's own finding, with floats)
{"GetVehicleTrailerVehicle", 0x613CF8BE307985DCull, "e"},  // the trailer
{"GetVolumeBounds", 0x0D239F60A8C8E665ull, "vv"},  // the least corner, the greatest
{"GetWaterHeight", 0xD77EC09603574DC0ull, "f"},  // the height
{"GetWaterHeightNoWaves", 0x5D9D3FC0230C96F5ull, "f"},  // the height
{"GiveLoadoutToPed", 0xCAC8B3FE410DB19Eull, "?"},
{"HasBulletImpactedInBox", 0xEE2CB9F59BC22092ull, "?"},
{"InventoryCreateItemCollectionWithFilter", 0xC1A5C0029BF076F3ull, "#"},
{"InventoryEquipItemWithGuid", 0x7AD89F2F8CBCEE1Dull, "#"},
{"InventoryGetChildrenInSlotCount", 0x60C53ABAFCC11B47ull, "#"},
{"InventoryGetFullInventoryItemData", 0x4FC0409EFDA5E4E0ull, "#"},
{"InventoryGetGuidFromItemid", 0xE7A37576779202C1ull, "#"},
{"InventoryGetInventoryItem", 0x3B546F7668FF1710ull, "#"},
{"InventoryGetInventoryItemChild", 0xD4C7C4BB3265B7A0ull, "#"},
{"InventoryGetInventoryItemCompatibleSlots", 0x6F84BBD7653AC349ull, "#"},
{"InventoryGetInventoryItemCountWithGuid", 0xFDC7DDEE3681F2DCull, "#"},
{"InventoryGetInventoryItemEquippedInSlot", 0x4DA0A53541FEDA8Eull, "#"},
{"InventoryGetInventoryItemFitSlot", 0x90507B02466E01E9ull, "#"},
{"InventoryGetItemFromCollectionIndex", 0x2C0326487D05DB3Cull, "#"},
{"InventoryRemoveInventoryItemWithItemid", 0x0328E842CB0780BFull, "?"},
{"InventorySwapInventoryItem", 0xE4325CEB0D8AC296ull, "#"},
{"InventoryUseMissionInventory", 0x439300A7595560A9ull, "?"},
{"InverseKinematicsPointAt", 0x13AFBB72F46085FEull, "#"},
{"InverseKinematicsRequestLookAt", 0xCBD44B3A990614BBull, "#"},
{"IsPedEvasiveDiving", 0x91EFA767BEB9BE3Dull, "e"},  // what it dives from
{"ItemdatabaseCreateItemCollection", 0x65186BF78E105866ull, "#"},
{"ItemdatabaseFilloutAcquireCost", 0x0307BB72CAD44418ull, "#"},
{"ItemdatabaseFilloutAwardItemInfo", 0x229BB694EDE2DFFAull, "#"},
{"ItemdatabaseFilloutAwardUnlockFlag", 0x35D6BF6472FD66B7ull, "#"},
{"ItemdatabaseFilloutBundleUiData", 0xC8D72D9C8B3C4EF6ull, "#"},
{"ItemdatabaseFilloutBuyAwardAcquireCosts", 0x8985F65D4AD1DF09ull, "#"},
{"ItemdatabaseFilloutBuyAwardUiData", 0x319E2840072F6107ull, "#"},
{"ItemdatabaseFilloutItemByName", 0x82CBE33BD59EF411ull, "#"},
{"ItemdatabaseFilloutItemEffectIdInfo", 0xD802E54030D2C9F2ull, "#"},
{"ItemdatabaseFilloutItemEffectIds", 0x23AA44196C86419Full, "#"},
{"ItemdatabaseFilloutItemInfo", 0x4023EC4D016F5443ull, "#"},
{"ItemdatabaseFilloutUiData", 0x2398539F4790833Dull, "#"},
{"ItemdatabaseGetAcquireCost", 0x985DA88A988D57C3ull, "#"},
{"ItemdatabaseGetAwardCostModifiers", 0x5C7B18AA17E2FC87ull, "#"},
{"ItemdatabaseGetBundleAcquireCost", 0x40078091C5F49985ull, "#"},
{"ItemdatabaseGetBundleItemCount", 0xFEFEA206CCCD96A4ull, "#"},
{"ItemdatabaseGetBundleItemInfo", 0xB49974A8A2B75881ull, "#"},
{"ItemdatabaseGetComponentItem", 0x8DF3D1BE78AF0965ull, "i"},  // the item
{"ItemdatabaseGetFitsSlotInfo", 0x9312AD9E88DEF3EBull, "i"},  // the slot
{"ItemdatabaseGetHasSlotInfo", 0x817C893075642F24ull, "i"},  // the slot
{"ItemdatabaseGetItemPriceModifiers", 0x8654F3B7B14C8554ull, "#"},
{"NavmeshActivateSwap", 0x26DEA6ED83CCB00Bull, "s"},
{"NavmeshDeactivateSwap", 0xFC4479F9AD84683Dull, "s"},
{"NetworkAreHandlesTheSame", 0x1EEF0DE8A8245FB6ull, "#"},
{"NetworkBail", 0x12B59CE98E74147Full, "?"},
{"NetworkGetLocalHandle", 0x94993271179FAE87ull, "#"},
{"NetworkGetPlayerFromGamerHandle", 0x0A5F5B6231A09763ull, "#"},
{"NetworkHandleFromFriend", 0x281E882D2BA347E8ull, "#"},
{"NetworkHandleFromMemberId", 0x29E1A3B35F02DE41ull, "#"},
{"NetworkHandleFromPlayer", 0x938C494CC7714D47ull, "#"},
{"NetworkHandleFromString", 0x16F673F7EF8D8444ull, "?"},
{"NetworkHandleFromUserId", 0x078513A3232AE227ull, "#"},
{"NetworkHashFromGamerHandle", 0x30D35713A7A8A53Cull, "#"},
{"NetworkIsHandleValid", 0xF571BECC908646C4ull, "#"},
{"NetworkResurrectLocalPlayer2", 0x38A1A230BEAB4827ull, "?"},
{"NetworkSetLocalPlayerInvincibleTime", 0xB156FF787B8057ACull, "?"},
{"OpenSequenceTask", 0xD9461ED4177AB5BCull, "I"},  // the sequence
{"PlayAmbientSpeechFromPositionNative", 0x12CC81BA129BFFE8ull, "#"},
{"PlayEntityScriptedAnim", 0xB818030E885E113Aull, "#"},
{"PlayPedAmbientSpeechNative", 0xD72BDB9D71FB0122ull, "#"},
{"Printstring", 0x5B0F1F5A271C2DD5ull, "s"},
{"RemoveBlip", 0xB8555AB50D3C3625ull, "I"},  // the blip
{"RemoveNavmeshBlockingObject", 0x6A6A83F1B9C66587ull, "?"},
{"RemoveObjectHighDetailModel", 0x9C50EA5369F459D8ull, "0"},  // the game does not read it
{"RemoveWeaponFromPedByGuid", 0x6E7EEB7AAE3C48EAull, "#"},
{"RequestStreamedTextureDict", 0x7564A64B94C1FF5Eull, "s"},
{"RequestVolumeLockWithArgs", 0xABC5EDE96572F653ull, "#"},
{"SetAmmoInClip", 0x29A34B68232D56CBull, "!"},
{"SetAnimFilter", 0x4EF83194F9141FBDull, "?"},
{"SetCamDofParams", 0x0B0E404D1B486BA1ull, "#"},
{"SetCoverTaskTarget", 0x32EE013EC1515AEEull, "?"},
{"SetCurrentPedWeaponByGuid", 0xC2A86DC7ED046A01ull, "#"},
{"SetEntityAsNoLongerNeeded", 0xE9D4698BB68E2D07ull, "E"},
{"SetItemPromptInfoRequest", 0xCAF09BEC02BE2E2Bull, "?"},
{"SetMissionTrainAsNoLongerNeeded", 0xB64B641744189B7Cull, "E"},
{"SetObjectAsNoLongerNeeded", 0xA45A5C19C51DD214ull, "E"},
{"SetPedAsNoLongerNeeded", 0xC9AB631CDA6A22BDull, "E"},
{"SetVehicleAsNoLongerNeeded", 0xBE729DC69D64058Bull, "E"},
{"SetVehicleTurnsToFaceCoord", 0xB355AA74DF65D1B5ull, "?"},
{"SpawnpointsGetSearchResult", 0x380A916FD7F381C5ull, "fff"},  // x, y, z
{"StartNewScriptWithNameHash", 0x5ACCC56D14E3983Cull, "0"},  // the game does not read it
{"StatIdGetBool", 0x518C0B70EE4A192Dull, "#"},
{"StatIdGetDate", 0x870F945DF6893C47ull, "#"},
{"StatIdGetFloat", 0x63953AB228519363ull, "#"},
{"StatIdGetInt", 0x37FD10C1898043D5ull, "#"},
{"StatIdIncrementFloat", 0x5C29F6C6B5B81C71ull, "#"},
{"StatIdIncrementInt", 0xFB320DA195FE7B16ull, "#"},
{"StatIdIsValid", 0xE368BC003B701E68ull, "#"},
{"StatIdSetBool", 0xCD98285EC4AEF8CAull, "#"},
{"StatIdSetFloat", 0xEF3A1097B7E42095ull, "#"},
{"StatIdSetInt", 0x6A19A1115B220A20ull, "#"},
{"TaskCombatAnimalChargePed", 0x30660C9711C55BEBull, "0"},  // the game does not read it
{"TaskConfront", 0x20A33A96C5D5DF8Eull, "?"},
{"TaskEnterCover", 0x5192505EB68D5FDDull, "?"},
{"TaskEnterTransport", 0x77D63490511C522Full, "#"},
{"TaskExitTransport", 0xB77087C73D8C5A47ull, "#"},
{"TaskFleeCoordVia", 0x82DA150AC6F1F496ull, "?"},
{"TaskFleePedVia", 0xEF1B30E2A7FD1F06ull, "?"},
{"TaskFollowAndConverseWithPed", 0x18C6D4AAB7600333ull, "?"},
{"TaskFollowPavementToCoord", 0xB18F2271E4EB8ABEull, "?"},
{"TaskFollowPointRoute", 0x11DECFABEA00D8D0ull, "?"},
{"TaskFollowWaypointRecordingAdvanced", 0x3E6435ADF303EC14ull, "?"},
{"TaskGoToCoordAnyMeansExtraParamsWithCruiseSpeed", 0xACE584FD471329E0ull, "?"},
{"TaskInvestigate", 0xF2D80404A37AEBABull, "0"},  // the game does not read it
{"TaskLeadAndConverse", 0xCC398F7355E68EE2ull, "?"},
{"TaskLeaveVehicle", 0x5B6F41FD2C24319Eull, "0"},  // as this client calls it (animsync.h)
{"TaskMelee", 0x4C72E4F5B7D3662Full, "?"},
{"TaskPutPedDirectlyIntoCoverFromCoords", 0x460656842075A7AAull, "0"},  // the game does not read it
{"TaskShootWithWeapon", 0xD675188DF7556A17ull, "#"},
{"TaskStartScenarioInPlace2", 0xD3102DEA56E81C60ull, "?"},
{"TaskVehicleFollowWaypointRecording", 0x24E30812CEDC0559ull, "?"},
{"TestVerticalProbeAgainstAllWater", 0xE1CEBD1DD4CBAE05ull, "f"},  // the height
{"UiPromptSetTag", 0xD1E3705136AD7FE8ull, "?"},
{"ViCrashNowString", 0x2F379AA0F02C1306ull, "!"},
{"ViCreateObjectAsync", 0xB5D931480F975EE7ull, "#"},  // CreateObject, CreatePed and CreateVehicle are this client's
{"ViCreatePedAsync", 0x84FAC91ED5FE7B56ull, "#"},  // CreateObject, CreatePed and CreateVehicle are this client's
{"ViCreateVehicleAsync", 0xE964952958DEF7B3ull, "#"},  // CreateObject, CreatePed and CreateVehicle are this client's
{"ViCreateWorldItemAsync", 0x369B62E9F091CA37ull, "#"},  // CreateObject, CreatePed and CreateVehicle are this client's
{"ViGiveItemToPedAsync", 0xF6B90B9A3B4F8493ull, "#"},  // CreateObject, CreatePed and CreateVehicle are this client's
{"WaypointRecordingGetClosestWaypoint", 0xF7E0789049D65D67ull, "i"},  // the point
{"WaypointRecordingGetCoord", 0xA36F4C9ED04768BFull, "v"},  // where
{"WaypointRecordingGetNumPoints", 0xFE5F8DCBACBCACD3ull, "i"},  // how many
