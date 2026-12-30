-- SF6 Replay Lab - Offline Field Probe (REFramework Lua)
-- Safety: STRICTLY OFFLINE REPLAY MODE ONLY. Never bypass REFramework online guards.
-- Put this file in: <SF6>/reframework/autorun/sf6_replay_probe.lua
-- Usage: Open a Replay in SF6 -> Press Insert -> Find "SF6 Replay Lab - Field Probe" -> Click Dump

local OUTPUT_DIR = "sf6_replay_lab"
local OUTPUT_FILE = OUTPUT_DIR .. "/probe_dump.txt"
local last_status = "等待在回放模式 (Replay) 下点击探测..."

local CANDIDATE_SINGLETONS = {
    "app.battle.BattleManager",
    "app.battle.BattleReplayController",
    "app.battle.BattleSystem",
    "app.BattleFlowManager",
    "app.ReplayManager",
}

local function ensure_dir_note()
    return "如果文件写入失败，请先在游戏目录手动创建 reframework/data/sf6_replay_lab/replays/"
end

local function inspect_object(lines, label, obj, depth)
    if obj == nil or depth > 2 then return end
    local ok_td, td = pcall(function() return obj:get_type_definition() end)
    if not ok_td or td == nil then
        table.insert(lines, string.rep("  ", depth) .. label .. ": <no type_definition>")
        return
    end
    local name = td:get_full_name() or "unknown"
    table.insert(lines, string.rep("  ", depth) .. label .. " [" .. name .. "]")

    local ok_fields, fields = pcall(function() return td:get_fields() end)
    if ok_fields and fields then
        for i, f in ipairs(fields) do
            if i > 60 then
                table.insert(lines, string.rep("  ", depth + 1) .. "... (truncated)")
                break
            end
            local fname = f:get_name()
            local ftype = f:get_type()
            local tname = ftype and ftype:get_full_name() or "?"
            table.insert(lines, string.rep("  ", depth + 1) .. "field: " .. fname .. " : " .. tname)
        end
    end

    local ok_methods, methods = pcall(function() return td:get_methods() end)
    if ok_methods and methods then
        for i, m in ipairs(methods) do
            if i > 40 then
                table.insert(lines, string.rep("  ", depth + 1) .. "... (methods truncated)")
                break
            end
            local mname = m:get_name()
            table.insert(lines, string.rep("  ", depth + 1) .. "method: " .. mname .. "()")
        end
    end
end

local function run_probe()
    local lines = {
        "=== SF6 Replay Lab Field Probe ===",
        "Time: " .. os.date("%Y-%m-%d %H:%M:%S"),
        "",
    }

    local found_any = false
    for _, sname in ipairs(CANDIDATE_SINGLETONS) do
        local ok, inst = pcall(function() return sdk.get_managed_singleton(sname) end)
        if ok and inst ~= nil then
            found_any = true
            inspect_object(lines, "Singleton " .. sname, inst, 0)
            table.insert(lines, "")
        end
    end

    -- Also check native singletons for battle/replay clues
    table.insert(lines, "--- Managed Type Search (Replay / Battle / Work) ---")
    local ok_types = pcall(function()
        for _, tname in ipairs({
            "app.battle.BattleCore",
            "app.battle.BattleWork",
            "app.battle.PlayerWork",
            "gBattle.Player",
            "gBattle.Work",
        }) do
            local td = sdk.find_type_definition(tname)
            if td then
                table.insert(lines, "FOUND TYPE: " .. tname)
            end
        end
    end)

    if not found_any and not ok_types then
        table.insert(lines, "未找到预期单例，请确认已进入回放播放画面。")
    end

    local content = table.concat(lines, "\n")
    local ok_write = pcall(function()
        fs.write(OUTPUT_FILE, content)
    end)

    if ok_write then
        last_status = "已导出探测日志 -> reframework/data/" .. OUTPUT_FILE
    else
        last_status = "写入失败！" .. ensure_dir_note()
    end
end

re.on_draw_ui(function()
    if imgui.tree_node("SF6 Replay Lab - Field Probe") then
        imgui.text("仅用于离线回放模式：导出当前 SF6 版本的战斗对象字段")
        imgui.text_colored(last_status, 0xFF38BDF8)
        if imgui.button("立即探测并导出 probe_dump.txt") then
            run_probe()
        end
        imgui.tree_pop()
    end
end)
