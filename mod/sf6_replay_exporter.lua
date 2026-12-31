-- SF6Replay - Offline Replay Exporter (REFramework Lua)
-- Schema Version: 1.0 (Compatible with SF6Replay Web App)
-- Uses SF6's real gBattle RE Engine layout (Player.mcPlayer, Team.mcTeam, Round, Game, sfix).
-- Safety: STRICTLY FOR OFFLINE REPLAY / LOCAL REVIEW. REFramework auto-disables Lua online.
-- Default: auto_record = false so menus/demos/training are NEVER recorded silently.
-- Install: <SF6>/reframework/autorun/sf6_replay_exporter.lua
-- Output : <SF6>/reframework/data/sf6_replay_lab/replays/replay_<timestamp>.json

local EXPORT_DIR = "sf6_replay_lab/replays/"
local SCHEMA_VERSION = "1.0"

local ROSTER = {
    "ryu", "ken", "akuma", "cammy", "luke", "chunli", "guile", "juri",
    "bison", "jp", "ed", "zangief", "rashid", "marisa", "deejay", "terry",
    "mai", "jamie", "manon", "aki", "kimberly", "lily", "blanka", "ehonda",
    "dhalsim", "elena", "sagat", "cviper", "alex", "ingrid",
}

local CHAR_ID_MAP = {
    [1] = "ryu", [2] = "luke", [3] = "kimberly", [4] = "chunli",
    [5] = "manon", [6] = "zangief", [7] = "jp", [8] = "dhalsim",
    [9] = "cammy", [10] = "ken", [11] = "deejay", [12] = "lily",
    [13] = "aki", [14] = "rashid", [15] = "blanka", [16] = "juri",
    [17] = "marisa", [18] = "guile", [19] = "ed", [20] = "ehonda",
    [21] = "jamie", [22] = "akuma", [23] = "bison", [24] = "terry",
    [25] = "mai", [26] = "elena", [27] = "sagat", [28] = "cviper",
    [29] = "alex", [30] = "ingrid",
}

local gBattleCache = nil
local state = {
    auto_record = false, -- OFF by default so title demos/training are NOT recorded accidentally
    recording = false,
    combat_live = false,
    was_combat = false,
    match_id = nil,
    player_side = 1,
    p1_char_idx = 1, -- 1 = ryu
    p2_char_idx = 2, -- 2 = ken
    raw_p1_cid = nil,
    raw_p2_cid = nil,
    current_round = 1,
    last_round_no = nil,
    rounds = {},
    frames = {},
    prev_p1_hp = 10000,
    prev_p2_hp = 10000,
    prev_p1_guard = 0,
    prev_p2_guard = 0,
    prev_p1_dmg = 0,
    prev_p2_dmg = 0,
    last_status = "Ready. Open a Replay and click Start Recording (or enable Auto-Record).",
    last_export = "None",
    live_p1_summary = "-",
    live_p2_summary = "-",
    total_frames_recorded = 0,
    idle_exit_ticks = 0,
}

local function safe_field(obj, name)
    if obj == nil then return nil end
    local ok, val = pcall(function() return obj[name] end)
    if ok then return val end
    local ok2, val2 = pcall(function() return obj:get_field(name) end)
    return ok2 and val2 or nil
end

local function sfix_num(val, fallback)
    if val == nil then return fallback or 0 end
    local ok, res = pcall(function()
        if type(val) == "number" then return val end
        if val.v ~= nil then return val.v / 65536.0 end
        return tonumber(val:call("ToString()"))
    end)
    if ok and type(res) == "number" then return res end
    return fallback or 0
end

local function round2(n)
    return math.floor((n or 0) * 100 + 0.5) / 100
end

local function roster_index_of(name)
    for i, v in ipairs(ROSTER) do
        if v == name then return i end
    end
    return nil
end

local function get_battle_refs()
    if gBattleCache == nil then
        local ok, gb = pcall(function() return sdk.find_type_definition("gBattle") end)
        if ok and gb then gBattleCache = gb end
    end
    if gBattleCache == nil then return nil, nil, nil, nil, nil, nil end

    local sPlayer, cPlayer, sTeam, cTeam, sRound, sGame = nil, nil, nil, nil, nil, nil
    pcall(function() sPlayer = gBattleCache:get_field("Player"):get_data(nil) end)
    pcall(function() sTeam = gBattleCache:get_field("Team"):get_data(nil) end)
    pcall(function() sRound = gBattleCache:get_field("Round"):get_data(nil) end)
    pcall(function() sGame = gBattleCache:get_field("Game"):get_data(nil) end)
    if sPlayer then cPlayer = safe_field(sPlayer, "mcPlayer") end
    if sTeam then cTeam = safe_field(sTeam, "mcTeam") end
    return sPlayer, cPlayer, sTeam, cTeam, sRound, sGame
end

-- Real SF6 combat check: both fighters have valid health cap (heal_new > 0).
-- Excludes menus, character select, and loading screens cleanly.
local function is_combat_active(cPlayer)
    if not cPlayer then return false end
    local ok, active = pcall(function()
        local p0 = cPlayer[0]
        local p1 = cPlayer[1]
        if not p0 or not p1 then return false end
        local cap0 = p0.heal_new
        local cap1 = p1.heal_new
        return (cap0 ~= nil and cap0 > 0) and (cap1 ~= nil and cap1 > 0)
    end)
    return ok and active == true
end

local function try_detect_char_id(player_obj, team_obj, slot_idx)
    local raw = nil
    local candidates = { "CharaID", "chara_id", "FighterId", "fighter_id", "mCharaID", "mFighterID" }
    for _, fname in ipairs(candidates) do
        local v = safe_field(player_obj, fname)
        if type(v) == "number" and v > 0 then
            raw = v
            break
        end
    end
    if raw == nil and team_obj ~= nil then
        for _, fname in ipairs(candidates) do
            local v = safe_field(team_obj, fname)
            if type(v) == "number" and v > 0 then
                raw = v
                break
            end
        end
    end
    -- Try gBattle.Setting / gBattle.Info if still nil
    if raw == nil and gBattleCache ~= nil then
        pcall(function()
            local info = gBattleCache:get_field("Info"):get_data(nil)
            local ps = info and (safe_field(info, "Players") or safe_field(info, "mPlayerInfo"))
            local entry = ps and ps[slot_idx]
            if entry then
                for _, fname in ipairs(candidates) do
                    local v = safe_field(entry, fname)
                    if type(v) == "number" and v > 0 then
                        raw = v
                        break
                    end
                end
            end
        end)
    end

    if raw ~= nil and CHAR_ID_MAP[raw] then
        return roster_index_of(CHAR_ID_MAP[raw]), raw
    end
    return nil, raw
end

local function read_fighter(player_obj, team_obj, prev_guard, prev_dmg)
    local f = {
        x = 0.0,
        y = 0.0,
        hp = 10000,
        maxHp = 10000,
        drive = 60000,
        burnout = false,
        superMeter = 0,
        actionId = 0,
        moveName = "idle",
        state = "idle",
        moveFrame = 0,
        recoveryLeft = 0,
        stunLeft = 0,
        frameAdv = 0,
        hitResult = "none",
        pressedButton = false,
    }
    if not player_obj then return f, 0, 0 end

    local guard_time = 0
    local damage_time = 0
    local cur_frame = 0
    local end_frame = 0
    local margin_frame = 0

    pcall(function()
        local hp = safe_field(player_obj, "vital_new")
        if type(hp) == "number" then f.hp = math.max(0, math.floor(hp)) end

        local max_hp = safe_field(player_obj, "heal_new")
        if type(max_hp) == "number" and max_hp >= f.hp and max_hp >= 9000 then
            f.maxHp = math.floor(max_hp)
        end

        local drive = safe_field(player_obj, "focus_new")
        if type(drive) == "number" then
            f.drive = math.max(0, math.floor(drive))
            f.burnout = (f.drive <= 0)
        end

        if team_obj then
            local sa = safe_field(team_obj, "mSuperGauge")
            if type(sa) == "number" then
                f.superMeter = math.max(0, math.min(30000, math.floor(sa)))
            end
        end

        local pos = safe_field(player_obj, "pos")
        if pos then
            -- SF6 gBattle coordinates are in cm (-765..+765); convert to meters (-7.65..+7.65)
            f.x = round2(sfix_num(safe_field(pos, "x"), 0) / 100.0)
            f.y = round2(sfix_num(safe_field(pos, "y"), 0) / 100.0)
        end

        guard_time = math.floor(safe_field(player_obj, "guard_time") or 0)
        damage_time = math.floor(safe_field(player_obj, "damage_time") or 0)

        local act_param = safe_field(player_obj, "mpActParam")
        local eng = nil
        if act_param then
            local part = safe_field(act_param, "ActionPart")
            if part then eng = safe_field(part, "_Engine") end
        end
        if eng then
            f.actionId = math.floor(eng:get_ActionID() or 0)
            cur_frame = math.floor(sfix_num(eng:get_ActionFrame(), 0))
            end_frame = math.floor(sfix_num(eng:get_ActionFrameNum(), 0))
            margin_frame = math.floor(sfix_num(eng:get_MarginFrame(), 0))
            f.moveFrame = cur_frame
            -- Prefer IASA (margin_frame) over total end_frame to avoid inflated frame advantage
            local target_end = (margin_frame > 0 and margin_frame > cur_frame) and margin_frame or end_frame
            if target_end > cur_frame then
                f.recoveryLeft = math.min(45, target_end - cur_frame)
            end
        end
    end)

    if damage_time > 0 then
        f.state = "hitstun"
        f.stunLeft = damage_time
        f.moveName = "Hitstun"
        if prev_dmg == 0 then f.hitResult = "hit" end
    elseif guard_time > 0 then
        f.state = "blockstun"
        f.stunLeft = guard_time
        f.moveName = "Block"
        if prev_guard == 0 then f.hitResult = "block" end
    elseif f.y > 0.12 then
        f.state = "jump"
        f.moveName = f.actionId > 0 and ("Jump #" .. tostring(f.actionId)) or "Jump"
    elseif f.actionId >= 200 then
        f.moveName = "Act #" .. tostring(f.actionId)
        f.pressedButton = (cur_frame <= 2)
        if margin_frame > 0 and cur_frame > margin_frame then
            f.state = "recovery"
        elseif cur_frame <= 8 then
            f.state = "startup"
        elseif f.recoveryLeft > 10 then
            f.state = "active"
        else
            f.state = "recovery"
        end
    else
        f.state = "idle"
        f.moveName = "Idle"
    end

    return f, guard_time, damage_time
end

local function flush_round(winner_hint)
    if #state.frames < 15 then
        state.frames = {}
        return
    end
    local last = state.frames[#state.frames]
    local w = winner_hint
    if not w then
        w = (last.p1.hp >= last.p2.hp) and 1 or 2
    end
    table.insert(state.rounds, {
        roundNumber = state.current_round,
        winnerSide = w,
        frames = state.frames,
    })
    state.frames = {}
    state.current_round = state.current_round + 1
end

local function export_json()
    flush_round(nil)
    if #state.rounds == 0 then
        state.last_status = "No frames recorded yet."
        state.recording = false
        return
    end

    local p1_wins, p2_wins = 0, 0
    for _, r in ipairs(state.rounds) do
        if r.winnerSide == 1 then p1_wins = p1_wins + 1 else p2_wins = p2_wins + 1 end
    end
    local match_winner = (p1_wins >= p2_wins) and 1 or 2

    local payload = {
        schemaVersion = SCHEMA_VERSION,
        matchId = state.match_id or ("sf6-" .. os.date("%Y%m%d-%H%M%S")),
        playedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
        gameVersion = "SF6 Live Export",
        playerSide = state.player_side,
        p1 = { name = "P1", characterId = ROSTER[state.p1_char_idx] or "ryu", mr = 0 },
        p2 = { name = "P2", characterId = ROSTER[state.p2_char_idx] or "ken", mr = 0 },
        winnerSide = match_winner,
        rounds = state.rounds,
    }

    local filename = EXPORT_DIR .. "replay_" .. os.date("%Y%m%d_%H%M%S") .. ".json"
    local ok = false
    local err_msg = nil

    if json and json.dump_file then
        local ok_df, res = pcall(function() return json.dump_file(filename, payload) end)
        if ok_df and res then ok = true end
    end
    if not ok then
        local ok_wr, err = pcall(function()
            fs.write(filename, json.dump_string(payload))
        end)
        ok = ok_wr
        err_msg = err
    end

    if ok then
        state.last_export = filename
        state.last_status = "EXPORTED: reframework/data/" .. filename
    else
        state.last_status = "EXPORT ERROR: " .. tostring(err_msg)
    end

    state.recording = false
    state.rounds = {}
    state.frames = {}
    state.current_round = 1
    state.last_round_no = nil
    state.total_frames_recorded = 0
    state.idle_exit_ticks = 0
    state.match_id = nil
end

local function start_new_recording(cPlayer, cTeam)
    state.recording = true
    state.current_round = 1
    state.last_round_no = nil
    state.rounds = {}
    state.frames = {}
    state.total_frames_recorded = 0
    state.idle_exit_ticks = 0
    state.prev_p1_guard = 0
    state.prev_p2_guard = 0
    state.prev_p1_dmg = 0
    state.prev_p2_dmg = 0
    state.match_id = "sf6-" .. os.date("%Y%m%d-%H%M%S")

    if cPlayer then
        local p0, p1 = nil, nil
        local t0, t1 = nil, nil
        pcall(function() p0 = cPlayer[0]; p1 = cPlayer[1] end)
        if cTeam then pcall(function() t0 = cTeam[0]; t1 = cTeam[1] end) end
        local idx1, raw1 = try_detect_char_id(p0, t0, 0)
        local idx2, raw2 = try_detect_char_id(p1, t1, 1)
        state.raw_p1_cid = raw1
        state.raw_p2_cid = raw2
        if idx1 then state.p1_char_idx = idx1 end
        if idx2 then state.p2_char_idx = idx2 end
    end
    state.last_status = "Recording... (" .. state.match_id .. ")"
end

re.on_pre_application_entry("UpdateBehavior", function()
    local _, cPlayer, _, cTeam, sRound = get_battle_refs()
    local live = is_combat_active(cPlayer)
    state.combat_live = live

    if live then
        state.idle_exit_ticks = 0
        local p1_obj, p2_obj, t1_obj, t2_obj = nil, nil, nil, nil
        pcall(function() p1_obj = cPlayer[0]; p2_obj = cPlayer[1] end)
        if cTeam then pcall(function() t1_obj = cTeam[0]; t2_obj = cTeam[1] end) end

        local p1, g1, d1 = read_fighter(p1_obj, t1_obj, state.prev_p1_guard, state.prev_p1_dmg)
        local p2, g2, d2 = read_fighter(p2_obj, t2_obj, state.prev_p2_guard, state.prev_p2_dmg)

        -- Compute clamped realistic frame advantage on block
        if p1.hitResult == "block" and p2.recoveryLeft > 0 then
            local adv = math.max(-25, math.min(25, p2.recoveryLeft - g1))
            p1.frameAdv = adv
            p2.frameAdv = -adv
        end
        if p2.hitResult == "block" and p1.recoveryLeft > 0 then
            local adv = math.max(-25, math.min(25, p1.recoveryLeft - g2))
            p2.frameAdv = adv
            p1.frameAdv = -adv
        end

        state.live_p1_summary = string.format(
            "HP %d | DR %d | SA %d | X %.2fm | Act %d | G %d H %d",
            p1.hp, p1.drive, p1.superMeter, p1.x, p1.actionId, g1, d1
        )
        state.live_p2_summary = string.format(
            "HP %d | DR %d | SA %d | X %.2fm | Act %d | G %d H %d",
            p2.hp, p2.drive, p2.superMeter, p2.x, p2.actionId, g2, d2
        )

        if state.auto_record and not state.was_combat and not state.recording then
            start_new_recording(cPlayer, cTeam)
        end

        if state.recording then
            local round_no = sRound and safe_field(sRound, "RoundNo") or nil
            if type(round_no) == "number" and round_no > 0 then
                if state.last_round_no ~= nil and round_no ~= state.last_round_no and #state.frames > 30 then
                    local w = (state.prev_p1_hp >= state.prev_p2_hp) and 1 or 2
                    flush_round(w)
                end
                state.last_round_no = round_no
            end

            table.insert(state.frames, {
                frame = #state.frames + 1,
                p1 = p1,
                p2 = p2,
            })
            state.total_frames_recorded = state.total_frames_recorded + 1
        end

        state.prev_p1_hp = p1.hp
        state.prev_p2_hp = p2.hp
        state.prev_p1_guard = g1
        state.prev_p2_guard = g2
        state.prev_p1_dmg = d1
        state.prev_p2_dmg = d2
    elseif state.recording then
        -- Grace period (~120 ticks) so round-end cutscenes don't prematurely end the match
        state.idle_exit_ticks = state.idle_exit_ticks + 1
        if state.auto_record and state.idle_exit_ticks > 120 then
            export_json()
        end
    end

    state.was_combat = live
end)

re.on_draw_ui(function()
    if imgui.tree_node("SF6Replay - Exporter") then
        imgui.text_colored(
            "Combat Active: " .. (state.combat_live and "YES (In Match/Replay)" or "NO (Menu / Idle)"),
            state.combat_live and 0xFF50FA7B or 0xFFFFB86C
        )
        imgui.text("Status: " .. state.last_status)
        imgui.text("Last Export: " .. state.last_export)
        imgui.separator()

        imgui.text("P1: " .. state.live_p1_summary)
        imgui.text("P2: " .. state.live_p2_summary)
        if state.raw_p1_cid or state.raw_p2_cid then
            imgui.text(string.format("Detected Raw CharID -> P1: %s | P2: %s", tostring(state.raw_p1_cid), tostring(state.raw_p2_cid)))
        end
        imgui.separator()

        local ca, va = imgui.checkbox("Auto-Record (OFF by default to skip demos/training)", state.auto_record)
        if ca then state.auto_record = va end

        local cs, vs = imgui.slider_int("My Side (1=P1, 2=P2)", state.player_side, 1, 2)
        if cs then state.player_side = vs end

        local cp1, vp1 = imgui.combo("P1 Character", state.p1_char_idx, ROSTER)
        if cp1 then state.p1_char_idx = vp1 end

        local cp2, vp2 = imgui.combo("P2 Character", state.p2_char_idx, ROSTER)
        if cp2 then state.p2_char_idx = vp2 end

        imgui.text(string.format(
            "Recording: %s | Round: %d | Frames: %d (Total: %d)",
            state.recording and "ON" or "OFF",
            state.current_round,
            #state.frames,
            state.total_frames_recorded
        ))

        if not state.recording then
            if imgui.button("Start Recording Now") then
                local _, cPlayer, _, cTeam = get_battle_refs()
                start_new_recording(cPlayer, cTeam)
            end
        else
            if imgui.button("Stop & Export JSON Now") then
                export_json()
            end
        end

        imgui.tree_pop()
    end
end)
