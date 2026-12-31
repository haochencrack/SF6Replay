-- SF6Replay - Offline gBattle Field Probe (REFramework Lua)
-- Safety: OFFLINE REPLAY / TRAINING INSPECTION ONLY.
-- Install: <SF6>/reframework/autorun/sf6_replay_probe.lua
-- Usage: Open a Replay in SF6 -> Press Insert -> Script Generated UI -> SF6Replay - Field Probe

local OUTPUT_DIR = "sf6_replay_lab"
local OUTPUT_FILE = OUTPUT_DIR .. "/probe_dump.txt"
local last_status = "Ready. Open a Replay and click Dump."

local FILTER_KEYWORDS = {
    "chara", "fighter", "burn", "counter", "punish", "combo", "round",
    "mode", "replay", "style", "catch", "dmg", "guard", "focus", "vital",
    "super", "gauge", "win", "timer", "stage", "match", "name", "player",
    "side", "team", "phase", "state", "flow", "battle", "id",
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

local function matches_any_keyword(name)
    local lower = string.lower(tostring(name or ""))
    for _, kw in ipairs(FILTER_KEYWORDS) do
        if string.find(lower, kw, 1, true) ~= nil then
            return true
        end
    end
    return false
end

local function dump_matching_fields(lines, label, obj, limit)
    limit = limit or 80
    if obj == nil then
        table.insert(lines, label .. ": <nil>")
        return
    end
    local ok_td, td = pcall(function() return obj:get_type_definition() end)
    if not ok_td or td == nil then
        table.insert(lines, label .. ": <no type_definition>")
        return
    end
    table.insert(lines, label .. " [" .. tostring(td:get_full_name()) .. "]")
    local ok_f, fields = pcall(function() return td:get_fields() end)
    if not ok_f or not fields then return end
    local count = 0
    for _, f in ipairs(fields) do
        local fname = tostring(f:get_name() or "")
        if matches_any_keyword(fname) then
            count = count + 1
            if count > limit then
                table.insert(lines, "  ... (truncated at " .. tostring(limit) .. ")")
                break
            end
            local ftype = f:get_type()
            local tname = ftype and tostring(ftype:get_full_name()) or "?"
            local val_str = ""
            local ok_v, v = pcall(function() return f:get_data(obj) end)
            if ok_v and (type(v) == "number" or type(v) == "boolean" or type(v) == "string") then
                val_str = " = " .. tostring(v)
            end
            table.insert(lines, "  field: " .. fname .. " : " .. tname .. val_str)
        end
    end
    if count == 0 then
        table.insert(lines, "  (no keyword matches)")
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
        "=== SF6Replay gBattle Field Probe (v2) ===",
        "Time: " .. os.date("%Y-%m-%d %H:%M:%S"),
        "Combat Live (both heal_new > 0): " .. tostring(check_gbattle_live()),
        "",
    }

    local ok_gb, gB = pcall(function() return sdk.find_type_definition("gBattle") end)
    if not ok_gb or gB == nil then
        table.insert(lines, "ERROR: gBattle type_definition not found!")
    else
        local sPlayer, sTeam, sGame, sRound, sSetting, sInfo = nil, nil, nil, nil, nil, nil
        pcall(function() sPlayer = gB:get_field("Player"):get_data(nil) end)
        pcall(function() sTeam = gB:get_field("Team"):get_data(nil) end)
        pcall(function() sGame = gB:get_field("Game"):get_data(nil) end)
        pcall(function() sRound = gB:get_field("Round"):get_data(nil) end)
        pcall(function() sSetting = gB:get_field("Setting"):get_data(nil) end)
        pcall(function() sInfo = gB:get_field("Info"):get_data(nil) end)

        if sRound then
            table.insert(lines, "sRound.RoundNo = " .. tostring(safe_field(sRound, "RoundNo")))
        end
        if sGame then
            table.insert(lines, "sGame.stage_timer = " .. tostring(safe_field(sGame, "stage_timer")))
        end

        if sPlayer then
            local cPlayer = safe_field(sPlayer, "mcPlayer")
            if cPlayer then
                for idx = 0, 1 do
                    local p = nil
                    pcall(function() p = cPlayer[idx] end)
                    table.insert(lines, "")
                    table.insert(lines, string.format("[Player P%d Live Snapshot]", idx + 1))
                    if p then
                        local pos = safe_field(p, "pos")
                        local eng = nil
                        pcall(function() eng = p.mpActParam.ActionPart._Engine end)
                        table.insert(lines, "  vital_new    = " .. tostring(safe_field(p, "vital_new")))
                        table.insert(lines, "  heal_new     = " .. tostring(safe_field(p, "heal_new")))
                        table.insert(lines, "  focus_new    = " .. tostring(safe_field(p, "focus_new")))
                        table.insert(lines, "  guard_time   = " .. tostring(safe_field(p, "guard_time")))
                        table.insert(lines, "  damage_time  = " .. tostring(safe_field(p, "damage_time")))
                        table.insert(lines, "  hit_stop     = " .. tostring(safe_field(p, "hit_stop")))
                        table.insert(lines, "  pose_st      = " .. tostring(safe_field(p, "pose_st")))
                        table.insert(lines, "  pos.x (m)    = " .. tostring(pos and ((sfix_num(safe_field(pos, "x")) or 0) / 100.0) or nil))
                        table.insert(lines, "  pos.y (m)    = " .. tostring(pos and ((sfix_num(safe_field(pos, "y")) or 0) / 100.0) or nil))
                        table.insert(lines, "  CharaID      = " .. tostring(safe_field(p, "CharaID") or safe_field(p, "chara_id") or safe_field(p, "fighter_id")))
                        if eng then
                            pcall(function() table.insert(lines, "  ActionID     = " .. tostring(eng:get_ActionID())) end)
                            pcall(function() table.insert(lines, "  ActionFrame  = " .. tostring(sfix_num(eng:get_ActionFrame()))) end)
                            pcall(function() table.insert(lines, "  ActionEnd    = " .. tostring(sfix_num(eng:get_ActionFrameNum()))) end)
                            pcall(function() table.insert(lines, "  MarginFrame  = " .. tostring(sfix_num(eng:get_MarginFrame()))) end)
                        end
                    end
                end
                table.insert(lines, "")
                local p0 = nil
                pcall(function() p0 = cPlayer[0] end)
                dump_matching_fields(lines, "cPlayer[0] matched fields", p0, 90)
            end
        end

        if sTeam then
            local cTeam = safe_field(sTeam, "mcTeam")
            if cTeam then
                table.insert(lines, "")
                for idx = 0, 1 do
                    local t = nil
                    pcall(function() t = cTeam[idx] end)
                    if t then
                        table.insert(lines, string.format("cTeam[%d].mSuperGauge = %s", idx, tostring(safe_field(t, "mSuperGauge"))))
                    end
                end
                local t0 = nil
                pcall(function() t0 = cTeam[0] end)
                dump_matching_fields(lines, "cTeam[0] matched fields", t0, 60)
            end
        end

        table.insert(lines, "")
        dump_matching_fields(lines, "sRound matched fields", sRound, 40)
        table.insert(lines, "")
        dump_matching_fields(lines, "sGame matched fields", sGame, 60)
        table.insert(lines, "")
        dump_matching_fields(lines, "sSetting matched fields", sSetting, 60)
        table.insert(lines, "")
        dump_matching_fields(lines, "sInfo matched fields", sInfo, 60)
    end

    table.insert(lines, "")
    table.insert(lines, "[Extra Singletons]")
    local ok_fm, fm = pcall(function() return sdk.get_managed_singleton("app.bFlowManager") end)
    if ok_fm and fm then
        dump_matching_fields(lines, "app.bFlowManager matched fields", fm, 60)
    end

    local content = table.concat(lines, "\n")
    local ok_write, err = pcall(function()
        fs.write(OUTPUT_FILE, content)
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
        if imgui.button("Dump gBattle & Replay Info -> probe_dump.txt") then
            run_probe()
        end
        imgui.tree_pop()
    end
end)
