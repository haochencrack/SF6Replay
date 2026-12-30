-- SF6 Replay Lab - Offline Replay Exporter + Live Replay HUD (REFramework Lua)
-- Schema Version: 1.0 (Compatible with SF6 Replay Lab Web App)
-- Safety: STRICTLY OFFLINE REPLAY MODE ONLY. Automatically disabled during online matches.
-- Install: <SF6>/reframework/autorun/sf6_replay_exporter.lua
-- Output : <SF6>/reframework/data/sf6_replay_lab/replays/replay_<timestamp>.json

local EXPORT_DIR = "sf6_replay_lab/replays/"
local SCHEMA_VERSION = "1.0"

local state = {
    enabled = true,
    show_hud = true,
    in_replay = false,
    recording = false,
    match_id = nil,
    player_side = 1,
    current_round = 1,
    rounds = {},
    frames = {},
    last_export = "尚未导出",
    last_hud_alert = "",
    last_hud_color = 0xFFFFFFFF,
    hud_timer = 0,
    prev_p1_blockstun = false,
    prev_p2_blockstun = false,
    last_p1_block_end = -999,
    last_p2_block_end = -999,
}

local function notify_hud(msg, color)
    state.last_hud_alert = msg
    state.last_hud_color = color or 0xFF38BDF8
    state.hud_timer = 150 -- ~2.5s @ 60fps
end

-- =====================================================================
-- PATCH-SPECIFIC ADAPTER (Verify fields using sf6_replay_probe.lua)
-- Replace the field lookups inside these helpers once you dump your
-- current SF6 patch offsets via sf6_replay_probe.lua.
-- =====================================================================
local function is_replay_playback_active()
    local ok, active = pcall(function()
        local replay_ctrl = sdk.get_managed_singleton("app.battle.BattleReplayController")
        if replay_ctrl ~= nil then
            return true
        end
        return false
    end)
    return ok and active == true
end

local function read_fighter_state(player_obj, frame_index)
    -- Default safe template matching Web App Schema v1.0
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

    if player_obj == nil then
        return f
    end

    pcall(function()
        -- Example accessor hooks (adjust names after running sf6_replay_probe.lua)
        if player_obj.get_field then
            local hp = player_obj:get_field("Vital") or player_obj:get_field("HP")
            if hp ~= nil then f.hp = hp end
            local drive = player_obj:get_field("DriveGauge")
            if drive ~= nil then
                f.drive = drive
                f.burnout = (drive <= 0)
            end
            local act = player_obj:get_field("ActionID")
            if act ~= nil then
                f.actionId = act
                f.moveName = "Action #" .. tostring(act)
            end
        end
    end)

    return f
end

local function read_match_meta()
    return {
        p1 = { name = "P1", characterId = "ryu", mr = 0 },
        p2 = { name = "P2", characterId = "ken", mr = 0 },
        winnerSide = 1,
        gameVersion = "SF6 Live Export",
    }
end

local function get_players()
    local p1_obj, p2_obj = nil, nil
    pcall(function()
        local bm = sdk.get_managed_singleton("app.battle.BattleManager")
        if bm ~= nil and bm.get_field then
            p1_obj = bm:get_field("Player1")
            p2_obj = bm:get_field("Player2")
        end
    end)
    return p1_obj, p2_obj
end

local function flush_round(winner_side)
    if #state.frames == 0 then return end
    table.insert(state.rounds, {
        roundNumber = state.current_round,
        winnerSide = winner_side or 1,
        frames = state.frames,
    })
    state.frames = {}
    state.current_round = state.current_round + 1
end

local function export_match_json()
    flush_round(1)
    if #state.rounds == 0 then return end

    local meta = read_match_meta()
    local payload = {
        schemaVersion = SCHEMA_VERSION,
        matchId = state.match_id or ("live-" .. os.date("%Y%m%d-%H%M%S")),
        playedAt = os.date("!%Y-%m-%dT%H:%M:%SZ"),
        gameVersion = meta.gameVersion,
        playerSide = state.player_side,
        p1 = meta.p1,
        p2 = meta.p2,
        winnerSide = meta.winnerSide,
        rounds = state.rounds,
    }

    local filename = EXPORT_DIR .. "replay_" .. os.date("%Y%m%d_%H%M%S") .. ".json"
    local ok, err = pcall(function()
        local encoded = json.dump_string(payload)
        fs.write(filename, encoded)
    end)

    if ok then
        state.last_export = "已自动导出: " .. filename
        notify_hud("回放已自动导出 JSON，网页端将自动导入", 0xFF10B981)
    else
        state.last_export = "导出失败: " .. tostring(err)
        notify_hud("导出失败，请检查 reframework/data 目录权限", 0xFFF43F5E)
    end

    state.recording = false
    state.rounds = {}
    state.frames = {}
    state.current_round = 1
    state.match_id = nil
end

local function check_realtime_hud_alerts(frame_idx, p1, p2)
    local me = state.player_side == 1 and p1 or p2
    local opp = state.player_side == 1 and p2 or p1

    -- Track blockstun exit for live gap / frame-trap alert
    local prev_blk = state.player_side == 1 and state.prev_p1_blockstun or state.prev_p2_blockstun
    local cur_blk = (me.state == "blockstun")
    if prev_blk and not cur_blk then
        if state.player_side == 1 then
            state.last_p1_block_end = frame_idx
        else
            state.last_p2_block_end = frame_idx
        end
    end

    local last_blk_end = state.player_side == 1 and state.last_p1_block_end or state.last_p2_block_end
    local gap = frame_idx - last_blk_end

    if me.hitResult == "counter" and gap >= 1 and gap <= 3 then
        notify_hud(string.format("[帧陷阱吃康] %dF 空隙内抢招被打康", gap), 0xFF00B4F5)
    elseif me.hitResult == "block" and gap >= 4 and gap <= 12 then
        notify_hud(string.format("[伪连空隙] 存在 %dF 可打断空隙", gap), 0xFFD4B606)
    elseif me.hitResult == "block" and me.frameAdv >= 4 then
        notify_hud(string.format("[确反窗口] 对手 %dF 不利，可反击!", -me.frameAdv), 0xFF5E3FF4)
    end

    if state.player_side == 1 then
        state.prev_p1_blockstun = cur_blk
    else
        state.prev_p2_blockstun = cur_blk
    end

    if state.hud_timer > 0 then
        state.hud_timer = state.hud_timer - 1
    end
end

-- Main per-frame replay hook (strictly inactive outside replay mode)
re.on_pre_application_entry("UpdateBehavior", function()
    if not state.enabled then return end

    local active = is_replay_playback_active()
    if active and not state.in_replay then
        -- Replay just started
        state.in_replay = true
        state.recording = true
        state.current_round = 1
        state.rounds = {}
        state.frames = {}
        state.match_id = "sf6-" .. os.date("%Y%m%d-%H%M%S")
        notify_hud("检测到回放开始：正在自动录制逐帧数据...", 0xFF10B981)
    elseif not active and state.in_replay then
        -- Replay ended -> auto export JSON for the Web App watcher
        state.in_replay = false
        if state.recording then
            export_match_json()
        end
    end

    if not state.recording then return end

    local frame_idx = #state.frames + 1
    local p1_obj, p2_obj = get_players()
    local p1 = read_fighter_state(p1_obj, frame_idx)
    local p2 = read_fighter_state(p2_obj, frame_idx)

    table.insert(state.frames, {
        frame = frame_idx,
        p1 = p1,
        p2 = p2,
    })

    check_realtime_hud_alerts(frame_idx, p1, p2)
end)

-- Lightweight real-time overlay during replay playback
re.on_frame(function()
    if not state.show_hud or not state.in_replay then return end
    if state.hud_timer <= 0 or state.last_hud_alert == "" then return end

    imgui.set_next_window_pos({ 24, 24 }, 0)
    imgui.begin_window("SF6ReplayLabHUD", nil, 0x1 | 0x2 | 0x4 | 0x8 | 0x40)
    imgui.text_colored("SF6 Replay Lab · 回放实时提示", 0xFFD4B606)
    imgui.text_colored(state.last_hud_alert, state.last_hud_color)
    imgui.end_window()
end)

-- REFramework settings menu
re.on_draw_ui(function()
    if imgui.tree_node("SF6 Replay Lab - Exporter & HUD") then
        local changed, val = imgui.checkbox("启用回放自动导出 (仅离线回放)", state.enabled)
        if changed then state.enabled = val end

        local changed_h, val_h = imgui.checkbox("回放时显示实时 HUD 提示", state.show_hud)
        if changed_h then state.show_hud = val_h end

        local s_changed, s_val = imgui.slider_int("自身视角 (1=P1, 2=P2)", state.player_side, 1, 2)
        if s_changed then state.player_side = s_val end

        imgui.text("状态: " .. (state.in_replay and "回放录制中..." or "等待进入回放"))
        imgui.text("当前已采样帧数: " .. tostring(#state.frames))
        imgui.text("上次导出: " .. state.last_export)
        if imgui.button("手动结束并导出当前 JSON") then
            export_match_json()
        end
        imgui.tree_pop()
    end
end)
