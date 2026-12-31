-- SF6Replay - Silent Full-Auto Offline Replay Exporter (REFramework Lua)
-- Schema Version: 1.0 (Compatible with SF6Replay Web App + Auto-Recorder Daemon)
-- Features:
--   1. True Replay-Only detection via gBattle.Setting.GameMode (app.EGameMode enum or value 24).
--   2. Dynamic RE Engine enum reflection on gBattle.Setting.TeamData to auto-detect ALL 30 characters.
--   3. Real vital_max (e.g. 10500 Alex), counter_dm_flag/counter_fw_flag, and cTeam.mWinCount.
--   4. Writes recorder_signal.json on Replay start/end so the local Node daemon auto-starts/stops video capture.
-- Safety: STRICTLY OFFLINE REPLAY MODE ONLY by default. REFramework auto-disables Lua online.
-- Install: <SF6>/reframework/autorun/sf6_replay_exporter.lua
-- Output : <SF6>/reframework/data/sf6_replay_lab/replays/<matchId>.json

local DATA_DIR = "sf6_replay_lab/"
local EXPORT_DIR = DATA_DIR .. "replays/"
local SIGNAL_FILE = DATA_DIR .. "recorder_signal.json"
local SCHEMA_VERSION = "1.0"

local ROSTER = {
    "ryu", "ken", "akuma", "cammy", "luke", "chunli", "guile", "juri",
    "bison", "jp", "ed", "zangief", "rashid", "marisa", "deejay", "terry",
    "mai", "jamie", "manon", "aki", "kimberly", "lily", "blanka", "ehonda",
    "dhalsim", "elena", "sagat", "cviper", "alex", "ingrid",
}

local ENUM_CHAR_ALIASES = {
    RYU = "ryu", KEN = "ken",
    AKUMA = "akuma", GOUKI = "akuma", GOUKI_AKUMA = "akuma",
    CAMMY = "cammy", LUKE = "luke",
    CHUNLI = "chunli", CHUN_LI = "chunli", CHUN = "chunli",
    GUILE = "guile", JURI = "juri",
    BISON = "bison", MBISON = "bison", M_BISON = "bison", VEGA = "bison", VEGA_MBISON = "bison",
    JP = "jp", ED = "ed", ZANGIEF = "zangief", RASHID = "rashid",
    MARISA = "marisa", DEEJAY = "deejay", DEE_JAY = "deejay",
    TERRY = "terry", MAI = "mai", JAMIE = "jamie",
    MANON = "manon", AKI = "aki", A_K_I = "aki",
    KIMBERLY = "kimberly", LILY = "lily", BLANKA = "blanka",
    EHONDA = "ehonda", E_HONDA = "ehonda", HONDA = "ehonda",
    DHALSIM = "dhalsim", ELENA = "elena", SAGAT = "sagat",
    CVIPER = "cviper", C_VIPER = "cviper", VIPER = "cviper",
    ALEX = "alex", INGRID = "ingrid",
}

local gBattleCache = nil
local enum_cache = {}

local state = {
    auto_record = true,   -- Silent full-auto recording (guarded by only_replay = true!)
    only_replay = true,   -- Strictly ignore training, title demos, arcade, etc.
    recording = false,
    in_replay_mode = false,
    combat_live = false,
    match_id = nil,
    player_side = 1,
    p1_char_idx = 1,
    p2_char_idx = 2,
    p1_detected = false,
    p2_detected = false,
    detected_mode_label = "-",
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
    last_p1_wins = 0,
    last_p2_wins = 0,
    last_status = "Waiting for Replay playback (auto-record ON, Replay-only)...",
    last_export = "None",
    live_p1_summary = "-",
    live_p2_summary = "-",
    total_frames_recorded = 0,
    idle_exit_ticks = 0,
    end_round_wait = 0,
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

local function resolve_enum_name(type_def, int_val)
    if type_def == nil or type(int_val) ~= "number" then return nil end
    local ok_n, tname = pcall(function() return tostring(type_def:get_full_name()) end)
    if not ok_n or not tname then return nil end
    local map = enum_cache[tname]
    if map == nil then
        map = {}
        pcall(function()
            if not type_def:is_a("System.Enum") then return end
            for _, sf in ipairs(type_def:get_fields()) do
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
    return map[int_val]
end

local function write_signal(signal_state, extra)
    local payload = {
        state = signal_state,
        updatedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    }
    if extra then
        for k, v in pairs(extra) do payload[k] = v end
    end
    pcall(function()
        if json and json.dump_file then
            json.dump_file(SIGNAL_FILE, payload)
        else
            fs.write(SIGNAL_FILE, json.dump_string(payload))
        end
    end)
end

local function normalize_enum_char_name(raw_name)
    if not raw_name then return nil end
    local cleaned = string.upper(tostring(raw_name))
    -- Strip common prefixes/suffixes like EFighterType_ALEX or CHARA_JAMIE
    for token, cid in pairs(ENUM_CHAR_ALIASES) do
        if cleaned == token then return cid end
    end
    -- Try token split on underscore
    for part in string.gmatch(cleaned, "[A-Z0-9]+") do
        if ENUM_CHAR_ALIASES[part] then
            return ENUM_CHAR_ALIASES[part]
        end
    end
    return nil
end

-- Recursively inspect gBattle.Setting.TeamData[slot] for a character enum matching our 30-fighter roster
local function detect_char_from_object(obj, depth, visited)
    if obj == nil or depth > 3 then return nil end
    local key = tostring(obj)
    if visited[key] then return nil end
    visited[key] = true

    local ok_td, td = pcall(function() return obj:get_type_definition() end)
    if not ok_td or td == nil then return nil end
    local ok_f, fields = pcall(function() return td:get_fields() end)
    if not ok_f or not fields then return nil end

    -- Pass 1: prioritize fields whose names suggest fighter/character
    for _, pass in ipairs({ 1, 2 }) do
        for _, f in ipairs(fields) do
            local fname = tostring(f:get_name() or "")
            local lower = string.lower(fname)
            local is_hint = (
                string.find(lower, "fighter", 1, true) ~= nil or
                string.find(lower, "chara", 1, true) ~= nil or
                string.find(lower, "char", 1, true) ~= nil or
                string.find(lower, "style", 1, true) ~= nil
            )
            if (pass == 1 and is_hint) or (pass == 2 and not is_hint) then
                local ftype = f:get_type()
                local tname = ""
                pcall(function() tname = tostring(ftype:get_full_name()) end)
                local ok_v, v = pcall(function() return f:get_data(obj) end)
                if ok_v and v ~= nil then
                    if type(v) == "number" then
                        local ename = resolve_enum_name(ftype, v)
                        if ename then
                            local matched = normalize_enum_char_name(ename)
                            if matched then return matched end
                        end
                    elseif type(v) == "string" then
                        local matched = normalize_enum_char_name(v)
                        if matched then return matched end
                    elseif depth < 3 and (is_hint or string.find(tname, "Player", 1, true) or string.find(tname, "Team", 1, true)) then
                        local is_arr = string.find(tname, "[]", 1, true) ~= nil
                        if is_arr then
                            local ok_el, el = pcall(function() return v[0] end)
                            if ok_el and el ~= nil then
                                local found = detect_char_from_object(el, depth + 1, visited)
                                if found then return found end
                            end
                        else
                            local found = detect_char_from_object(v, depth + 1, visited)
                            if found then return found end
                        end
                    end
                end
            end
        end
    end
    return nil
end

local function detect_characters(sSetting)
    if not sSetting then return nil, nil end
    local c1, c2 = nil, nil
    pcall(function()
        local team_data = safe_field(sSetting, "TeamData")
        if team_data then
            local td0 = team_data[0]
            local td1 = team_data[1]
            if td0 then c1 = detect_char_from_object(td0, 0, {}) end
            if td1 then c2 = detect_char_from_object(td1, 0, {}) end
        end
    end)
    return c1, c2
end

local function get_battle_refs()
    if gBattleCache == nil then
        local ok, gb = pcall(function() return sdk.find_type_definition("gBattle") end)
        if ok and gb then gBattleCache = gb end
    end
    if gBattleCache == nil then return nil, nil, nil, nil, nil, nil end

    local sPlayer, cPlayer, sTeam, cTeam, sRound, sSetting = nil, nil, nil, nil, nil, nil
    pcall(function() sPlayer = gBattleCache:get_field("Player"):get_data(nil) end)
    pcall(function() sTeam = gBattleCache:get_field("Team"):get_data(nil) end)
    pcall(function() sRound = gBattleCache:get_field("Round"):get_data(nil) end)
    pcall(function() sSetting = gBattleCache:get_field("Setting"):get_data(nil) end)
    if sPlayer then cPlayer = safe_field(sPlayer, "mcPlayer") end
    if sTeam then cTeam = safe_field(sTeam, "mcTeam") end
    return sPlayer, cPlayer, sTeam, cTeam, sRound, sSetting
end

local function check_is_replay_mode(sSetting)
    if not sSetting then return false, "-" end
    local gm = safe_field(sSetting, "GameMode")
    if type(gm) ~= "number" then return false, "Unknown" end
    local gm_td = sdk.find_type_definition("app.EGameMode")
    local gm_name = resolve_enum_name(gm_td, gm)
    local label = tostring(gm) .. (gm_name and (" (" .. gm_name .. ")") or "")
    local is_replay = false
    if gm_name and string.find(string.upper(gm_name), "REPLAY", 1, true) ~= nil then
        is_replay = true
    elseif gm == 24 then
        -- Verified from live SF6 Replay probe_dump.txt (app.EGameMode = 24)
        is_replay = true
    end
    return is_replay, label
end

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
    local is_counter = false

    pcall(function()
        local hp = safe_field(player_obj, "vital_new")
        if type(hp) == "number" then f.hp = math.max(0, math.floor(hp)) end

        -- Real character max HP (e.g. Alex = 10500, Akuma = 9000)
        local vmax = safe_field(player_obj, "vital_max")
        if type(vmax) == "number" and vmax >= 8000 then
            f.maxHp = math.floor(vmax)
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
            f.x = round2(sfix_num(safe_field(pos, "x"), 0) / 100.0)
            f.y = round2(sfix_num(safe_field(pos, "y"), 0) / 100.0)
        end

        guard_time = math.floor(safe_field(player_obj, "guard_time") or 0)
        damage_time = math.floor(safe_field(player_obj, "damage_time") or 0)
        is_counter = (safe_field(player_obj, "counter_dm_flag") == true) or (safe_field(player_obj, "counter_fw_flag") == true)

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
            local target_end = (margin_frame > 0 and margin_frame > cur_frame) and margin_frame or end_frame
            if target_end > cur_frame then
                f.recoveryLeft = math.min(45, target_end - cur_frame)
            end
        end
    end)

    if damage_time > 0 then
        f.state = "hitstun"
        f.stunLeft = damage_time
        f.moveName = is_counter and "Counter Hit" or "Hitstun"
        if prev_dmg == 0 then
            f.hitResult = is_counter and "counter" or "hit"
        end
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
        state.recording = false
        write_signal("idle", { lastMatchId = state.match_id or "" })
        return
    end

    -- Use real cTeam.mWinCount if available, otherwise tally round winners
    local match_winner = 1
    if state.last_p1_wins > state.last_p2_wins then
        match_winner = 1
    elseif state.last_p2_wins > state.last_p1_wins then
        match_winner = 2
    else
        local w1, w2 = 0, 0
        for _, r in ipairs(state.rounds) do
            if r.winnerSide == 1 then w1 = w1 + 1 else w2 = w2 + 1 end
        end
        match_winner = (w1 >= w2) and 1 or 2
    end

    local mid = state.match_id or ("sf6-" .. os.date("%Y%m%d-%H%M%S"))
    local p1_char = ROSTER[state.p1_char_idx] or "ryu"
    local p2_char = ROSTER[state.p2_char_idx] or "ken"

    local payload = {
        schemaVersion = SCHEMA_VERSION,
        matchId = mid,
        playedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
        gameVersion = "SF6 Replay Export",
        playerSide = state.player_side,
        p1 = { name = "P1", characterId = p1_char, mr = 0 },
        p2 = { name = "P2", characterId = p2_char, mr = 0 },
        winnerSide = match_winner,
        rounds = state.rounds,
    }

    local filename = EXPORT_DIR .. mid .. ".json"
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
        state.last_export = mid .. ".json (" .. p1_char .. " vs " .. p2_char .. ")"
        state.last_status = "AUTO-EXPORTED: " .. state.last_export
        write_signal("idle", {
            lastMatchId = mid,
            jsonFile = mid .. ".json",
            p1 = p1_char,
            p2 = p2_char,
            endedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
        })
    else
        state.last_status = "EXPORT ERROR: " .. tostring(err_msg)
        write_signal("idle", { lastMatchId = mid, error = tostring(err_msg) })
    end

    state.recording = false
    state.rounds = {}
    state.frames = {}
    state.current_round = 1
    state.last_round_no = nil
    state.total_frames_recorded = 0
    state.idle_exit_ticks = 0
    state.end_round_wait = 0
    state.match_id = nil
end

local function start_new_recording(sSetting)
    state.recording = true
    state.current_round = 1
    state.last_round_no = nil
    state.rounds = {}
    state.frames = {}
    state.total_frames_recorded = 0
    state.idle_exit_ticks = 0
    state.end_round_wait = 0
    state.prev_p1_guard = 0
    state.prev_p2_guard = 0
    state.prev_p1_dmg = 0
    state.prev_p2_dmg = 0
    state.last_p1_wins = 0
    state.last_p2_wins = 0
    state.match_id = "sf6-" .. os.date("%Y%m%d-%H%M%S")

    local d1, d2 = detect_characters(sSetting)
    state.p1_detected = (d1 ~= nil)
    state.p2_detected = (d2 ~= nil)
    if d1 and roster_index_of(d1) then state.p1_char_idx = roster_index_of(d1) end
    if d2 and roster_index_of(d2) then state.p2_char_idx = roster_index_of(d2) end

    local p1_char = ROSTER[state.p1_char_idx] or "ryu"
    local p2_char = ROSTER[state.p2_char_idx] or "ken"
    state.last_status = "Recording Replay: " .. p1_char .. " vs " .. p2_char

    write_signal("recording", {
        matchId = state.match_id,
        p1 = p1_char,
        p2 = p2_char,
        startedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    })
end

re.on_pre_application_entry("UpdateBehavior", function()
    local _, cPlayer, _, cTeam, sRound, sSetting = get_battle_refs()
    local is_replay, mode_label = check_is_replay_mode(sSetting)
    state.in_replay_mode = is_replay
    state.detected_mode_label = mode_label

    local live = is_combat_active(cPlayer)
    state.combat_live = live

    local allowed_mode = (not state.only_replay) or is_replay

    if live and allowed_mode then
        state.idle_exit_ticks = 0
        state.end_round_wait = 0

        if state.auto_record and not state.recording then
            start_new_recording(sSetting)
        end

        local p1_obj, p2_obj, t1_obj, t2_obj = nil, nil, nil, nil
        pcall(function() p1_obj = cPlayer[0]; p2_obj = cPlayer[1] end)
        if cTeam then pcall(function() t1_obj = cTeam[0]; t2_obj = cTeam[1] end) end

        if t1_obj then
            local w1 = safe_field(t1_obj, "mWinCount")
            if type(w1) == "number" then state.last_p1_wins = w1 end
        end
        if t2_obj then
            local w2 = safe_field(t2_obj, "mWinCount")
            if type(w2) == "number" then state.last_p2_wins = w2 end
        end

        local p1, g1, d1 = read_fighter(p1_obj, t1_obj, state.prev_p1_guard, state.prev_p1_dmg)
        local p2, g2, d2 = read_fighter(p2_obj, t2_obj, state.prev_p2_guard, state.prev_p2_dmg)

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
            "HP %d/%d | DR %d | SA %d | X %.2fm | G %d H %d",
            p1.hp, p1.maxHp, p1.drive, p1.superMeter, p1.x, g1, d1
        )
        state.live_p2_summary = string.format(
            "HP %d/%d | DR %d | SA %d | X %.2fm | G %d H %d",
            p2.hp, p2.maxHp, p2.drive, p2.superMeter, p2.x, g2, d2
        )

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
        -- Between rounds vs match end:
        -- If Replay mode ended OR idle too long (~180 frames = 3s) OR a player won 2 rounds and KO finished
        if not is_replay and state.only_replay then
            export_json()
        else
            state.idle_exit_ticks = state.idle_exit_ticks + 1
            local match_decided = (state.last_p1_wins >= 2 or state.last_p2_wins >= 2)
            local limit = match_decided and 90 or 240
            if state.auto_record and state.idle_exit_ticks > limit then
                export_json()
            end
        end
    end
end)

re.on_draw_ui(function()
    if imgui.tree_node("SF6Replay - Auto Exporter") then
        imgui.text_colored(
            string.format("GameMode: %s | Replay: %s", state.detected_mode_label, state.in_replay_mode and "YES" or "NO"),
            state.in_replay_mode and 0xFF50FA7B or 0xFFFFB86C
        )
        imgui.text("Status: " .. state.last_status)
        imgui.text("Last Export: " .. state.last_export)
        imgui.text(string.format(
            "Detected: P1=%s (%s) | P2=%s (%s) | Wins %d-%d",
            ROSTER[state.p1_char_idx] or "?", state.p1_detected and "auto" or "manual",
            ROSTER[state.p2_char_idx] or "?", state.p2_detected and "auto" or "manual",
            state.last_p1_wins, state.last_p2_wins
        ))
        imgui.separator()

        imgui.text("P1: " .. state.live_p1_summary)
        imgui.text("P2: " .. state.live_p2_summary)
        imgui.separator()

        local ca, va = imgui.checkbox("Silent Auto-Record + Video Signal", state.auto_record)
        if ca then state.auto_record = va end

        local co, vo = imgui.checkbox("Replay Mode ONLY (skip Training/Demos)", state.only_replay)
        if co then state.only_replay = vo end

        local cs, vs = imgui.slider_int("My Side (1=P1, 2=P2)", state.player_side, 1, 2)
        if cs then state.player_side = vs end

        local cp1, vp1 = imgui.combo("P1 Override", state.p1_char_idx, ROSTER)
        if cp1 then state.p1_char_idx = vp1 end

        local cp2, vp2 = imgui.combo("P2 Override", state.p2_char_idx, ROSTER)
        if cp2 then state.p2_char_idx = vp2 end

        imgui.text(string.format(
            "Recording: %s | Round: %d | Frames: %d",
            state.recording and "ON" or "OFF",
            state.current_round,
            state.total_frames_recorded
        ))

        if not state.recording then
            if imgui.button("Start Recording Now") then
                local _, _, _, _, _, sSetting = get_battle_refs()
                start_new_recording(sSetting)
            end
        else
            if imgui.button("Stop & Export JSON Now") then
                export_json()
            end
        end

        imgui.tree_pop()
    end
end)
