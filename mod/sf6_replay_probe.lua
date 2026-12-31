-- SF6Replay - Offline gBattle Field Probe (REFramework Lua)
-- Safety: OFFLINE REPLAY / TRAINING INSPECTION ONLY.
-- Install: <SF6>/reframework/autorun/sf6_replay_probe.lua
-- Usage: Enter a Replay in SF6 -> Press Insert -> Script Generated UI -> SF6Replay - Field Probe

local OUTPUT_DIR = "sf6_replay_lab"
local OUTPUT_FILE = OUTPUT_DIR .. "/probe_dump.txt"
local last_status = "Ready. Open a Replay and click Dump."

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

local function check_gbattle_live()
    local ok, live = pcall(function()
        local gB = sdk.find_type_definition("gBattle")
        if not gB then return false end
        local sPlayer = gB:get_field("Player"):get_data(nil)
        if not sPlayer then return false end
        return (sPlayer.prev_no_push_bit ~= nil and sPlayer.prev_no_push_bit ~= 0)
    end)
    return ok and live == true
end

local function dump_matching_fields(lines, label, obj, pattern)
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
    for _, f in ipairs(fields) do
        local fname = tostring(f:get_name() or "")
        local lower = string.lower(fname)
        if pattern == nil or string.find(lower, pattern) then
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
end

local function run_probe()
    local lines = {
        "=== SF6Replay gBattle Field Probe ===",
        "Time: " .. os.date("%Y-%m-%d %H:%M:%S"),
        "Battle Live (prev_no_push_bit ~= 0): " .. tostring(check_gbattle_live()),
        "",
    }

    local ok_gb, gB = pcall(function() return sdk.find_type_definition("gBattle") end)
    if not ok_gb or gB == nil then
        table.insert(lines, "ERROR: gBattle type_definition not found!")
    else
        table.insert(lines, "[gBattle static fields]")
        local ok_fields, fields = pcall(function() return gB:get_fields() end)
        if ok_fields and fields then
            for _, f in ipairs(fields) do
                local ftype = f:get_type()
                local tname = ftype and tostring(ftype:get_full_name()) or "?"
                table.insert(lines, "  " .. tostring(f:get_name()) .. " : " .. tname)
            end
        end
        table.insert(lines, "")

        local sPlayer = nil
        local sTeam = nil
        local sGame = nil
        pcall(function() sPlayer = gB:get_field("Player"):get_data(nil) end)
        pcall(function() sTeam = gB:get_field("Team"):get_data(nil) end)
        pcall(function() sGame = gB:get_field("Game"):get_data(nil) end)

        if sPlayer then
            table.insert(lines, "sPlayer.prev_no_push_bit = " .. tostring(safe_field(sPlayer, "prev_no_push_bit")))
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
                        table.insert(lines, "  pos.x        = " .. tostring(pos and sfix_num(safe_field(pos, "x")) or nil))
                        table.insert(lines, "  pos.y        = " .. tostring(pos and sfix_num(safe_field(pos, "y")) or nil))
                        if eng then
                            pcall(function() table.insert(lines, "  ActionID     = " .. tostring(eng:get_ActionID())) end)
                            pcall(function() table.insert(lines, "  ActionFrame  = " .. tostring(sfix_num(eng:get_ActionFrame()))) end)
                            pcall(function() table.insert(lines, "  ActionEnd    = " .. tostring(sfix_num(eng:get_ActionFrameNum()))) end)
                            pcall(function() table.insert(lines, "  MarginFrame  = " .. tostring(sfix_num(eng:get_MarginFrame()))) end)
                        end
                        if idx == 0 then
                            table.insert(lines, "")
                            dump_matching_fields(lines, "cPlayer[0] matched fields", p, "chara|fighter|id|burn|counter|punish|combo|round|style|mode|replay|catch|dmg|guard|focus|vital")
                        end
                    else
                        table.insert(lines, "  <nil>")
                    end
                end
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
                        if idx == 0 then
                            dump_matching_fields(lines, "cTeam[0] matched fields", t, "super|gauge|round|win|chara|fighter|vital|score|mode|id")
                        end
                    end
                end
            end
        end

        if sGame then
            table.insert(lines, "")
            dump_matching_fields(lines, "sGame matched fields", sGame, "round|mode|replay|win|timer|state|phase|match|stage|pause|battle")
        end
    end

    table.insert(lines, "")
    table.insert(lines, "[Extra Managed Singletons]")
    for _, sname in ipairs({
        "app.bFlowManager",
        "app.BattleDesc",
        "app.FightManager",
        "app.battle.BattleManager",
        "app.battle.BattleReplayController",
        "app.ReplayManager",
    }) do
        local ok_s, inst = pcall(function() return sdk.get_managed_singleton(sname) end)
        if ok_s and inst ~= nil then
            table.insert(lines, "  FOUND: " .. sname)
        end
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
        imgui.text("gBattle Active: " .. (live and "YES (In Match/Replay)" or "NO (Menu / Idle)"))
        imgui.text_colored(last_status, live and 0xFF50FA7B or 0xFFFFB86C)
        if imgui.button("Dump gBattle & Replay Info -> probe_dump.txt") then
            run_probe()
        end
        imgui.tree_pop()
    end
end)
