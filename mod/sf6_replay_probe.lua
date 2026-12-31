-- SF6Replay - Offline gBattle Field Probe (v4, REFramework Lua)
-- Safety: OFFLINE REPLAY / TRAINING INSPECTION ONLY.
-- Install: <SF6>/reframework/autorun/sf6_replay_probe.lua
-- Usage: Open a Replay in SF6 -> Press Insert -> Script Generated UI -> SF6Replay - Field Probe

local OUTPUT_DIR = "sf6_replay_lab"
local OUTPUT_FILE = OUTPUT_DIR .. "/probe_dump.txt"
local last_status = "Ready. Open a Replay and click Dump."
local enum_cache = {}

local FILTER_KEYWORDS = {
    "chara", "fighter", "burn", "counter", "punish", "combo", "round",
    "mode", "replay", "style", "catch", "dmg", "guard", "focus", "vital",
    "super", "gauge", "win", "timer", "stage", "match", "name", "player",
    "side", "team", "phase", "state", "flow", "battle", "id", "kind", "type",
}

local function sfix_num(val)
    if val == nil then return nil end
    local ok, res = pcall(function()
        if type(val) == "number" then return val end
        if val.v ~= nil then return val.v / 65536.0 end
        return tonumber(val:call("ToString()"))
    end)
    return ok and res or nil
end

local function safe_field(obj, name)
    if obj == nil then return nil end
    local ok, val = pcall(function() return obj[name] end)
    if ok then return val end
    local ok2, val2 = pcall(function() return obj:get_field(name) end)
    return ok2 and val2 or nil
end

local function resolve_enum_name(field_type, val)
    if field_type == nil or type(val) ~= "number" then return nil end
    local ok_n, tname = pcall(function() return tostring(field_type:get_full_name()) end)
    if not ok_n or not tname then return nil end
    local map = enum_cache[tname]
    if map == nil then
        map = {}
        pcall(function()
            local is_enum = field_type:is_a("System.Enum")
            if not is_enum then return end
            for _, sf in ipairs(field_type:get_fields()) do
                if sf:is_static() then
                    local ok_v, v = pcall(function() return sf:get_data(nil) end)
                    if ok_v and type(v) == "number" then
                        map[v] = tostring(sf:get_name())
                    end
                end
            end
        end)
        enum_cache[tname] = map
    end
    return map[val]
end

local function matches_any_keyword(name)
    local lower = string.lower(tostring(name or ""))
    for _, kw in ipairs(FILTER_KEYWORDS) do
        if string.find(lower, kw, 1, true) ~= nil then
            return true
        end
    end
    return false
end

local function dump_object_recursive(lines, label, obj, depth, max_depth, limit)
    if obj == nil then
        table.insert(lines, string.rep("  ", depth) .. label .. ": <nil>")
        return
    end
    local ok_td, td = pcall(function() return obj:get_type_definition() end)
    if not ok_td or td == nil then
        table.insert(lines, string.rep("  ", depth) .. label .. " = " .. tostring(obj))
        return
    end
    table.insert(lines, string.rep("  ", depth) .. label .. " [" .. tostring(td:get_full_name()) .. "]")
    local ok_f, fields = pcall(function() return td:get_fields() end)
    if not ok_f or not fields then return end
    local count = 0
    for _, f in ipairs(fields) do
        local fname = tostring(f:get_name() or "")
        if depth > 0 or matches_any_keyword(fname) then
            count = count + 1
            if count > limit then
                table.insert(lines, string.rep("  ", depth + 1) .. "... (truncated)")
                break
            end
            local ftype = f:get_type()
            local tname = ftype and tostring(ftype:get_full_name()) or "?"
            local ok_v, v = pcall(function() return f:get_data(obj) end)
            if ok_v and (type(v) == "number" or type(v) == "boolean" or type(v) == "string") then
                local ename = (type(v) == "number") and resolve_enum_name(ftype, v) or nil
                local suffix = ename and (" (" .. ename .. ")") or ""
                table.insert(lines, string.rep("  ", depth + 1) .. fname .. " : " .. tname .. " = " .. tostring(v) .. suffix)
            elseif ok_v and v ~= nil and depth < max_depth then
                local is_arr = false
                pcall(function() is_arr = string.find(tname, "[]", 1, true) ~= nil end)
                if is_arr then
                    table.insert(lines, string.rep("  ", depth + 1) .. fname .. " : " .. tname)
                    for i = 0, 1 do
                        local ok_el, el = pcall(function() return v[i] end)
                        if ok_el and el ~= nil then
                            dump_object_recursive(lines, fname .. "[" .. tostring(i) .. "]", el, depth + 2, max_depth, 35)
                        end
                    end
                else
                    dump_object_recursive(lines, fname, v, depth + 1, max_depth, 35)
                end
            else
                table.insert(lines, string.rep("  ", depth + 1) .. fname .. " : " .. tname)
            end
        end
    end
end

local function check_gbattle_live()
    local ok, live = pcall(function()
        local gB = sdk.find_type_definition("gBattle")
        if not gB then return false end
        local sPlayer = gB:get_field("Player"):get_data(nil)
        if not sPlayer then return false end
        local cPlayer = sPlayer.mcPlayer
        if not cPlayer or not cPlayer[0] or not cPlayer[1] then return false end
        return (cPlayer[0].heal_new or 0) > 0 and (cPlayer[1].heal_new or 0) > 0
    end)
    return ok and live == true
end

local function run_probe()
    local lines = {
        "=== SF6Replay gBattle Field Probe (v4) ===",
        "Time: " .. os.date("%Y-%m-%d %H:%M:%S"),
        "Combat Live (both heal_new > 0): " .. tostring(check_gbattle_live()),
        "",
    }

    local ok_gb, gB = pcall(function() return sdk.find_type_definition("gBattle") end)
    if not ok_gb or gB == nil then
        table.insert(lines, "ERROR: gBattle type_definition not found!")
    else
        local sSetting, sRound, sGame, sTeam, sPlayer, sInfo = nil, nil, nil, nil, nil, nil
        pcall(function() sSetting = gB:get_field("Setting"):get_data(nil) end)
        pcall(function() sRound = gB:get_field("Round"):get_data(nil) end)
        pcall(function() sGame = gB:get_field("Game"):get_data(nil) end)
        pcall(function() sTeam = gB:get_field("Team"):get_data(nil) end)
        pcall(function() sPlayer = gB:get_field("Player"):get_data(nil) end)
        pcall(function() sInfo = gB:get_field("Info"):get_data(nil) end)

        table.insert(lines, "[Character ID Probe]")
        if sPlayer then
            local mtypes = safe_field(sPlayer, "mPlayerType")
            for idx = 0, 1 do
                local raw, mval = nil, nil
                if mtypes then
                    pcall(function() raw = mtypes[idx] end)
                    if raw == nil then pcall(function() raw = mtypes:get_element(idx) end) end
                    if raw == nil then
                        local ok_e, elems = pcall(function() return mtypes:get_elements() end)
                        if ok_e and type(elems) == "table" then raw = elems[idx + 1] end
                    end
                    if raw ~= nil then
                        mval = safe_field(raw, "mValue")
                    end
                end
                table.insert(lines, string.format(
                    "  sPlayer.mPlayerType[%d] raw=%s | mValue=%s",
                    idx, tostring(raw), tostring(mval)
                ))
            end
        else
            table.insert(lines, "  sPlayer: <nil>")
        end
        if sInfo then
            local set_info = safe_field(sInfo, "set_info")
            local ok_e, elems = pcall(function() return set_info and set_info:get_elements() or nil end)
            for idx = 1, 2 do
                local elem, pl_type = nil, nil
                if ok_e and type(elems) == "table" then
                    elem = elems[idx]
                elseif set_info then
                    pcall(function() elem = set_info[idx - 1] end)
                end
                if elem ~= nil then
                    pl_type = safe_field(elem, "PlType")
                end
                table.insert(lines, string.format(
                    "  sInfo.set_info[%d].PlType = %s",
                    idx, tostring(pl_type)
                ))
            end
        else
            table.insert(lines, "  sInfo: <nil>")
        end
        table.insert(lines, "")

        if sSetting then
            local gm = safe_field(sSetting, "GameMode")
            local gm_td = sdk.find_type_definition("app.EGameMode")
            local gm_name = (type(gm) == "number") and resolve_enum_name(gm_td, gm) or nil
            table.insert(lines, string.format("sSetting.GameMode = %s (%s)", tostring(gm), tostring(gm_name)))
            table.insert(lines, "")
            dump_object_recursive(lines, "sSetting", sSetting, 0, 2, 50)
            table.insert(lines, "")
            local team_data = safe_field(sSetting, "TeamData")
            if team_data then
                for i = 0, 1 do
                    local td_item = nil
                    pcall(function() td_item = team_data[i] end)
                    if td_item then
                        dump_object_recursive(lines, "sSetting.TeamData[" .. tostring(i) .. "]", td_item, 0, 2, 50)
                        table.insert(lines, "")
                    end
                end
            end
        end

        if sTeam then
            local cTeam = safe_field(sTeam, "mcTeam")
            if cTeam then
                for i = 0, 1 do
                    local t = nil
                    pcall(function() t = cTeam[i] end)
                    if t then
                        table.insert(lines, string.format("cTeam[%d].mSuperGauge=%s mWinCount=%s",
                            i, tostring(safe_field(t, "mSuperGauge")), tostring(safe_field(t, "mWinCount"))))
                    end
                end
            end
        end

        if sPlayer then
            local cPlayer = safe_field(sPlayer, "mcPlayer")
            if cPlayer then
                for idx = 0, 1 do
                    local p = nil
                    pcall(function() p = cPlayer[idx] end)
                    if p then
                        local pos = safe_field(p, "pos")
                        table.insert(lines, string.format(
                            "P%d: vital=%s/%s focus=%s x=%.2fm y=%.2fm guard=%s dmg=%s counter=%s/%s",
                            idx + 1,
                            tostring(safe_field(p, "vital_new")),
                            tostring(safe_field(p, "vital_max")),
                            tostring(safe_field(p, "focus_new")),
                            (pos and (sfix_num(safe_field(pos, "x")) or 0) / 100.0 or 0),
                            (pos and (sfix_num(safe_field(pos, "y")) or 0) / 100.0 or 0),
                            tostring(safe_field(p, "guard_time")),
                            tostring(safe_field(p, "damage_time")),
                            tostring(safe_field(p, "counter_dm_flag")),
                            tostring(safe_field(p, "counter_fw_flag"))
                        ))
                    end
                end
            end
        end
    end

    local ok_write, err = pcall(function()
        fs.write(OUTPUT_FILE, table.concat(lines, "\n"))
    end)
    if ok_write then
        last_status = "SAVED: reframework/data/" .. OUTPUT_FILE
    else
        last_status = "WRITE ERROR: " .. tostring(err)
    end
end

re.on_draw_ui(function()
    if imgui.tree_node("SF6Replay - Field Probe") then
        local live = check_gbattle_live()
        imgui.text("Combat Active: " .. (live and "YES (In Match/Replay)" or "NO (Menu / Idle)"))
        imgui.text_colored(last_status, live and 0xFF50FA7B or 0xFFFFB86C)
        if imgui.button("Dump gBattle TeamData & GameMode -> probe_dump.txt") then
            run_probe()
        end
        imgui.tree_pop()
    end
end)
