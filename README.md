# SF6Replay

开源、纯本地运行的《街头霸王 6》离线回放复盘工作台（Local-First）。零账号、零后端上传，所有对局记录与帧笔记均保存在浏览器本地 IndexedDB 中。

- **Nexus Mods**：https://www.nexusmods.com/streetfighter6/mods/4838
- **GitHub**：https://github.com/haochencrack/SF6Replay

## 核心功能

- **全自动回放联动录制（零点击）**：在 SF6 里播放 CFN 回放时，配套 Lua 脚本会自动锁定 **Replay 模式**、通过 `gBattle.Player.mPlayerType` + `gBattle.Info.set_info.PlType` 真实识别双方角色（覆盖 Year 1–3 全 30 名角色），并向本地服务发送 `recorder_signal.json` 信号；本地服务默认自动调用 **OBS Studio WebSocket**（Windows DX12 零黑屏）或备用 **FFmpeg（NVENC）** 开录、停录，并自动将 `<matchId>.json` 与 `<matchId>.mp4` 配对入库。
- **真实录像同步复盘**：支持自动配对或拖入 OBS / Steam / ShadowPlay / Xbox Game Bar 的 `.mp4 / .webm / .mov`，提供 `±1F` 逐帧步进、0.25x~1.5x 慢放、A-B 循环、画面画笔/箭头/圆圈标注（Telestrator）、一键对齐失误帧与失误自动暂停。
- **全 30 角色经典 6 键最大伤确反**：读取确反那一帧的有利帧数、间距、版中/版边、斗气格数与烧干状态、SA/残血 CA 气槽和对手剩余血量，自动给出「可斩杀 KO（省资源最优）/ 满资源最大伤 / 无资源保底」，用彩色经典 6 键图标直观标出按键并支持一键复制。
- **失误识别与高分段参考**：按 60FPS 检测真帧陷阱、伪连空隙、漏确反、确反亏伤、漏防空、DI 未反应与拆投空挥吃垫步，提供地道格斗术语解法（`OD升龙`、`抢 4F`、`PP`、`绿冲`、`反DI`、`延迟拆投` 等）及 1800+ MR 实战选择分布。
- **跨局角色习惯聚合**：按对手角色汇总高频失误，点击一键跳回对应帧。
- **自动路径识别**：自动扫描 Steam `Street Fighter 6`、REFramework 回放目录、`Videos\SF6Replay`、Steam 录屏目录与系统 `Videos` / `Captures`（也支持静态托管下通过 `npm run bridge` 或浏览器目录监听接入）。
- **胜方角色入场背景 & 帧笔记 / 分享链接**：切换对局自动换成胜方角色背景；按 `N` 将心得固定在当前帧，或一键生成 `#share=...` 分享链接。

---

## 快速上手（首次 3 步 + 日常 1 步）

### 一、首次安装（只需配置一次）

1. **安装运行环境**
   - 安装 [Node.js](https://nodejs.org/)（18 或以上版本）。
2. **安装 REFramework 与离线导出脚本**
   - 下载适配《街头霸王 6》PC 版的最新版 **REFramework**（如 `praydog/REFramework-nightly`），将 `dinput8.dll` 放入 SF6 游戏根目录。
   - 将本仓库 `mod/`（或 N 网压缩包根目录 `reframework/autorun/`）里的两个 Lua 脚本复制到 `<SF6根目录>\reframework\autorun\`：
     - `sf6_replay_exporter.lua`
     - `sf6_replay_probe.lua`
3. **自动录视频后端（推荐 OBS WebSocket）**
   - **方式 A · 联动 OBS Studio WebSocket（强烈推荐，Windows DX12 零黑屏）**：
     打开 OBS → **工具 → WebSocket 服务器设置 → 勾选「启用 WebSocket 服务器」**（默认端口 `4455`），在来源中添加 **「游戏采集」** 或 **「窗口采集」** 指向 `Street Fighter 6`。日常保持 OBS 在后台打开，在 SF6Replay 网页右上角「自动识别」抽屉点击 **「检测 OBS」** 确认连通即可；回放结束时会自动重命名并归档至 `C:\Users\<用户名>\Videos\SF6Replay\<matchId>.mp4`。
   - **方式 B · FFmpeg 录屏（仅适合窗口化/非 DX12 或手动备用）**：
     ```powershell
     winget install --id Gyan.FFmpeg.Essentials -e
     ```
     注意：Windows 上 SF6 使用 DirectX 12 全屏/无边框窗口，直接用 FFmpeg `gdigrab` 容易抓到黑屏，因此默认后端已改为 OBS WebSocket，FFmpeg 仅作备用。
   - *(如不需要自动录视频，也可在网页右上角「自动识别」抽屉里停用自动录制，改用 `Win + Alt + R` 或 `Win + Alt + G` 录屏后拖入。)*

### 二、日常使用（零手动点击）

1. **启动工作台**：直接双击根目录的 **`启动SF6Replay.bat`**（首次会自动执行 `npm install`，然后启动本地服务并打开浏览器 `http://localhost:5173/`；复盘期间保持黑窗开启）。
2. **播放回放**：在 SF6 里进入 **CFN → 我的回放 / 精彩回放** 并播放任意对局：
   - 无需按 `Insert`，无需手动选角色，也无需按录屏热键；
   - 脚本锁定**仅 Replay 模式生效**（自动跳过训练模式与标题演示），后台静默录帧并同步触发 OBS / FFmpeg 自动录屏；
   - 播完自动生成 `<matchId>.json` 与 `<matchId>.mp4` 并自动配对入库，切回浏览器即可开始复盘！

> 若在开发模式手动敲命令（Windows PowerShell 阻止 `npm.ps1` 时请用 `npm.cmd`）：
> ```bash
> npm install
> npm run test      # 运行单元测试 (Vitest)
> npm run dev       # 启动开发服务器（含本机路径自动识别与自动录制守护）
> npm run bridge    # 可选：为静态托管版本启动本机扫描与录制桥接服务
> npm run build     # TypeScript 检查 + 生产构建 (dist/)
> ```

---

## Mod 技术说明与联机安全

### 联机安全说明

REFramework 默认会在排位 / 休闲 / 房间联机对局中自动关闭 Lua 脚本。本项目脚本**默认锁定 `Replay Mode ONLY`（`gBattle.Setting.GameMode == Replay` / `24`）**，绝不读取或提示联机实时数据，也不会误录训练模式或标题演示，更不会向任何外部服务器上传文件。

### 脚本说明与补丁校准

- **`mod/sf6_replay_exporter.lua`（静默全自动回放导出脚本）**
  - 读取 SF6 真实 **`gBattle`** RE Engine 结构（`Player.mcPlayer`、`Team.mcTeam`、`Round.RoundNo`、`Setting.GameMode`、`Info.set_info`），坐标自动转换为米制（`cm ÷ 100`）；
  - 三层角色自动识别：**`gBattle.Player.mPlayerType[0/1].mValue`**（主）→ **`gBattle.Info.set_info[1/2].PlType`**（备）→ `gBattle.Setting.TeamData`（兜底），内置 Capcom 官方全 **30 名角色**内部 ID 映射（跳过未使用的 `23`/`24`，覆盖 Year 1–3：包含 Alex、Ingrid、C. Viper、Sagat、Elena、Mai、Terry、M. Bison 及 SiRN/Dark 变体）；若首帧未读到会自动在后续帧补抓并刷新 `recorder_signal.json`，仍失败时自动导出 `char_detect_debug.json` 供排查；
  - 读取真实 `vital_max`、`counter_dm_flag`、`cTeam.mWinCount`，回放开始/结束自动写出 `reframework/data/sf6_replay_lab/recorder_signal.json` 触发本地 OBS/FFmpeg 自动录屏，并输出 `reframework/data/sf6_replay_lab/replays/<matchId>.json`；
  - 菜单界面采用纯英文 ASCII 显示（避免 REFramework 默认字体缺少中文字库导致空白），显示原始角色 ID 与识别来源（如 `Src: mPlayerType`）；更新脚本后可在游戏内按 **`Insert` → `ScriptRunner` → `Reset Scripts`** 热重载。
- **`mod/sf6_replay_probe.lua`（版本字段探测脚本 Field Probe v4）**
  - SF6 大版本或平衡补丁更新后，在回放模式按 **`Insert`** → `Script Generated UI` → `SF6Replay - Field Probe`，一键导出 `[Character ID Probe]`（`mPlayerType`、`set_info.PlType`）以及 `GameMode`、`TeamData` 和战斗对象快照至 `reframework/data/sf6_replay_lab/probe_dump.txt`，用于快速核对最新引擎字段。

### JSON 数据协议规范 (Schema v1.0)

```json
{
  "schemaVersion": "1.0",
  "matchId": "sf6-20261231-203000",
  "playedAt": "2026-12-31T20:30:00Z",
  "gameVersion": "SF6 Replay Export",
  "playerSide": 1,
  "p1": { "name": "P1", "characterId": "alex", "mr": 0 },
  "p2": { "name": "P2", "characterId": "jamie", "mr": 0 },
  "winnerSide": 1,
  "rounds": [
    {
      "roundNumber": 1,
      "winnerSide": 1,
      "frames": [
        {
          "frame": 1,
          "p1": {
            "x": -1.5, "y": 0, "hp": 10500, "maxHp": 10500,
            "drive": 60000, "burnout": false, "superMeter": 10000,
            "actionId": 205, "moveName": "Act #205", "state": "startup",
            "moveFrame": 1, "recoveryLeft": 0, "stunLeft": 0,
            "frameAdv": 0, "hitResult": "none", "pressedButton": true
          },
          "p2": { "...": "同构字段" }
        }
      ]
    }
  ]
}
```

---

## 目录结构

```text
SF6Replay/
├── 启动SF6Replay.bat           # Windows 一键双击启动脚本
├── mod/                        # REFramework 离线 Lua 脚本（导出 + 字段探测）
│   ├── sf6_replay_exporter.lua
│   └── sf6_replay_probe.lua
├── public/
│   └── assets/challengers/     # 30 名角色入场/角色背景图
├── scripts/                    # 本机路径扫描、桥接服务与全自动录制守护
│   ├── sf6-auto-bridge.mjs
│   ├── sf6-auto-recorder.mjs
│   └── sf6-auto-scanner.mjs
├── src/
│   ├── components/             # UI 组件（播放台、帧画板、经典6键按键条、自动导入等）
│   ├── data/                   # 角色表、背景映射、全 30 角色经典 6 键确反连段库
│   ├── engine/                 # 失误分析、确反优选与解析、习惯聚合、视频配对、同步与分享
│   ├── storage/                # IndexedDB 与目录监听/本机 API 封装
│   └── types/                  # TypeScript 类型定义
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 更新日志 (v1.0.3)

- **修复全 30 角色自动识别**：重构角色读取逻辑为 `gBattle.Player.mPlayerType[0/1].mValue`（主）→ `gBattle.Info.set_info[1/2].PlType`（备）→ `Setting.TeamData`（兜底），内置 Capcom 官方 Year 1–3 全 30 角色内部 ID 映射（解决回放模式误回退为隆 vs 肯的问题），支持录制中自动补抓并更新 `recorder_signal.json` 与 `char_detect_debug.json` 诊断输出。
- **OBS Studio WebSocket 设为默认自动录制后端**：规避 Windows 下 DirectX 12 游戏使用 FFmpeg `gdigrab` 抓屏黑屏的问题；支持实时「检测 OBS」、录制结束自动重命名归档至 `Videos\SF6Replay\<matchId>.mp4`。
- **Field Probe 升级至 v4**：新增 `[Character ID Probe]` 分段，直接输出 `mPlayerType` 与 `set_info.PlType`。

---

## 开源协议与版权说明

- 本项目源代码基于 **MIT License** 开源，详见 [LICENSE](./LICENSE)。
- `public/assets/challengers/*.jpg` 为 Capcom《街头霸王 6》官方公开的入场/角色宣传图片，仅用于个人学习与非盈利本地复盘展示，版权归 Capcom Co., Ltd. 所有。若将本项目部署为公开商业或大众站点，请自行替换为拥有授权的背景素材。
