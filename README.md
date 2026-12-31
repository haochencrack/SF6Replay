# SF6Replay

开源、纯本地运行的《街头霸王 6》离线回放复盘工作台（Local-First）。零账号、零后端上传，所有对局记录与帧笔记均保存在浏览器本地 IndexedDB 中。

## 核心功能

- **真实录像同步复盘**：拖入或自动配对 OBS / Steam / ShadowPlay 录制的 `.mp4 / .webm / .mov`，支持 `±1F` 逐帧步进、A-B 循环慢放、画面画笔/箭头/圆圈标注（Telestrator）、一键对齐失误帧与失误自动暂停。
- **全自动回放联动录制（零点击）**：配合 REFramework 离线导出脚本的 `recorder_signal.json` 信号（仅 Replay 模式生效，动态解析 `gBattle.Setting.TeamData` 自动识别全 30 角色），本地服务自动调用 **OBS WebSocket**（优先）或 **FFmpeg 硬件编码（NVENC）** 开录、停录并自动完成 JSON 与 `.mp4` 配对。
- **自动路径识别与配对**：本地 `npm run dev` 自动扫描 Steam `Street Fighter 6`、REFramework 回放目录及系统 `Videos` / `Captures` / `gamerecordings`；静态托管下可配合本机扫描桥 `npm run bridge` 或直接通过浏览器绑定目录递归监听。
- **帧陷阱 / 伪连 / 确反 / 防空 / DI 分析**：自动标注失误帧与 60FPS Frame Meter，给出实用确反与应对路线（`OD升龙`、`抢 4F`、`PP`、`绿冲`、`反DI`、`延迟拆投` 等）及 1800+ MR 实战选择分布。
- **全 30 角色经典 6 键最大伤确反**：结合确反那一帧的有利帧数、间距、版中/版边、斗气格数与烧干状态、SA/CA 气槽与对手剩余血量，自动给出可斩杀省资源最优解、满资源最大伤和无资源保底连，并用经典 6 键彩色图标直观标出按键。
- **跨局角色习惯聚合**：按对手角色汇总高频失误，点击可一键跳回对应帧。
- **胜方角色入场背景**：内置 30 名角色背景映射，切换对局时自动更换为胜方角色入场图。
- **本地帧笔记 & 轻量分享链接**：按 `N` 将笔记固定到当前帧，或一键生成 `#share=...` 分享链接。

---

## 本地运行与构建

> **Windows 快捷方式**：直接双击根目录的 **`启动SF6Replay.bat`** 即可自动安装依赖（首次）、启动本地服务并打开浏览器 `http://localhost:5173/`。
> 若手动在 Windows PowerShell 运行命令且阻止 `npm.ps1`，请改用 `npm.cmd`。

```bash
npm install
npm run test      # 运行单元测试 (Vitest)
npm run dev       # 启动开发服务器（内置本机路径自动识别）
npm run bridge    # 可选：为静态托管版本启动本机路径扫描服务
npm run build     # TypeScript 检查 + 生产构建 (dist/)
```

---

## Mod 接入指南（REFramework Lua）

网页端本身仅负责解析回放 JSON 与同步播放录像；若要在打完 SF6 后自动产出逐帧对战数据，请按以下步骤配置配套离线 Mod。

### 联机安全说明

REFramework 默认会在排位 / 休闲 / 房间联机对局中自动关闭 Lua 脚本。本项目脚本**严格仅在观看回放 (Replay) 时生效**，绝不读取或提示联机实时数据，也不向任何外部服务器上传文件。

### 三步安装与使用

1. **安装 REFramework**
   下载适配《街头霸王 6》PC 版的最新版 REFramework，将 `dinput8.dll` 放入 SF6 游戏根目录。
2. **放入离线导出脚本**
   将本仓库 `mod/` 目录下的两个 Lua 脚本复制到游戏目录的 `reframework/autorun/`：
   - `mod/sf6_replay_exporter.lua`
   - `mod/sf6_replay_probe.lua`
   在游戏内观看回放时，脚本会自动录制帧数据并在角落弹出提示，回放结束后自动写入 JSON。
3. **绑定目录自动导入**
   使用 Chrome / Edge 打开网页右上角 **「自动导入」**，绑定 `reframework/data/sf6_replay_lab/replays/`，之后每看完一局回放网页会自动入库（也可以直接拖入或点击「导入」选择 JSON 文件）。

### 脚本说明与补丁校准

- **`mod/sf6_replay_exporter.lua`（回放自动导出 + 实时 HUD 脚本）**：回放开始自动录帧、实时弹出帧陷阱 / 伪连 / 确反窗口提示，结束自动写入 JSON。
- **`mod/sf6_replay_probe.lua`（版本字段探测脚本 Field Probe）**：SF6 平衡补丁或大版本更新后，在回放模式按 `Insert` 打开 REFramework 菜单，一键导出 `probe_dump.txt`，用于快速核对并对齐最新引擎字段。

### JSON 数据协议规范 (Schema v1.0)

```json
{
  "schemaVersion": "1.0",
  "matchId": "sf6-20261230-203000",
  "playedAt": "2026-12-30T20:30:00Z",
  "gameVersion": "SF6 2026.12",
  "playerSide": 1,
  "p1": { "name": "You", "characterId": "ryu", "mr": 1712 },
  "p2": { "name": "Opponent", "characterId": "ken", "mr": 1784 },
  "winnerSide": 2,
  "rounds": [
    {
      "roundNumber": 1,
      "winnerSide": 2,
      "frames": [
        {
          "frame": 1,
          "p1": {
            "x": -0.65, "y": 0, "hp": 10000, "maxHp": 10000,
            "drive": 60000, "burnout": false, "superMeter": 10000,
            "actionId": 205, "moveName": "2LP", "state": "startup",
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
├── mod/                        # REFramework 离线 Lua 脚本（导出 + 字段探测）
│   ├── sf6_replay_exporter.lua
│   └── sf6_replay_probe.lua
├── public/
│   └── assets/challengers/     # 30 名角色入场/角色背景图
├── scripts/                    # 本机路径自动扫描与独立桥接服务
│   ├── sf6-auto-bridge.mjs
│   └── sf6-auto-scanner.mjs
├── src/
│   ├── components/             # UI 组件（播放台、帧画板、教练面板、自动导入等）
│   ├── data/                   # 角色表、背景映射
│   ├── engine/                 # 失误分析、习惯聚合、视频配对、同步与分享编解码
│   ├── storage/                # IndexedDB 与目录监听/本机 API 封装
│   └── types/                  # TypeScript 类型定义
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 开源协议与版权说明

- 本项目源代码基于 **MIT License** 开源，详见 [LICENSE](./LICENSE)。
- `public/assets/challengers/*.jpg` 为 Capcom《街头霸王 6》官方公开的入场/角色宣传图片，仅用于个人学习与非盈利本地复盘展示，版权归 Capcom Co., Ltd. 所有。若将本项目部署为公开商业或大众站点，请自行替换为拥有授权的背景素材。
