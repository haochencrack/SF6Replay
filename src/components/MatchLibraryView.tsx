import { useMemo, useState } from 'react';
import { Download, Search, Trash2, UploadCloud } from 'lucide-react';
import { getCharacter } from '../data/characters';
import type { MatchAnalysis, ReplayRecord } from '../types/replay';

interface MatchLibraryViewProps {
  replays: ReplayRecord[];
  analyses: Map<string, MatchAnalysis>;
  onOpenMatch: (matchId: string) => void;
  onDeleteMatch: (matchId: string) => void;
  onUploadFiles: (files: FileList) => void;
}

const SOURCE_LABELS: Record<NonNullable<ReplayRecord['source']>, { text: string; cls: string }> = {
  demo: { text: '示范', cls: 'border border-[#767B8A] text-[#4E5361]' },
  folder: { text: '自动导入', cls: 'bg-[#1D7A52] text-white' },
  upload: { text: '手动上传', cls: 'bg-[#B38222] text-white' },
  shared: { text: '分享链接', cls: 'bg-[#162246] text-white' },
};

export function MatchLibraryView({
  replays,
  analyses,
  onOpenMatch,
  onDeleteMatch,
  onUploadFiles,
}: MatchLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return replays;
    return replays.filter((r) => {
      const p1 = getCharacter(r.p1.characterId);
      const p2 = getCharacter(r.p2.characterId);
      return (
        r.matchId.toLowerCase().includes(q) ||
        r.p1.name.toLowerCase().includes(q) ||
        r.p2.name.toLowerCase().includes(q) ||
        p1.nameZh.includes(q) ||
        p2.nameZh.includes(q) ||
        p1.nameEn.toLowerCase().includes(q) ||
        p2.nameEn.toLowerCase().includes(q)
      );
    });
  }, [replays, query]);

  const downloadReplayJson = (replay: ReplayRecord) => {
    const blob = new Blob([JSON.stringify(replay, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${replay.matchId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-7 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#111318] pb-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-[#111318]">对局记录</h1>
          <p className="mt-1 text-xs text-[#4E5361]">
            所有回放数据均保存在当前浏览器 IndexedDB 本地库，零服务器上传。
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#767B8A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索角色、玩家名或 ID..."
            className="w-full border border-[#16181F] bg-[#FCFBF8] py-1.5 pr-3 pl-8 text-xs text-[#111318] placeholder:text-[#767B8A] focus:border-[#C62828] focus:outline-none"
          />
        </div>
      </div>

      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length > 0) {
            onUploadFiles(e.dataTransfer.files);
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center border-2 border-dashed p-7 text-center ${
          dragging
            ? 'border-[#C62828] bg-[#EAE3D2]'
            : 'border-[#16181F]/35 bg-[#EFECE3] hover:border-[#111318]'
        }`}
      >
        <input
          type="file"
          accept=".json,application/json"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <UploadCloud className={`h-7 w-7 ${dragging ? 'text-[#C62828]' : 'text-[#4E5361]'}`} />
        <div className="mt-2 text-sm font-black text-[#111318]">
          拖拽 SF6 回放 JSON 文件至此，或点击选择文件
        </div>
        <div className="mt-0.5 text-xs text-[#4E5361]">支持批量导入 · 本地解析</div>
      </label>

      {/* Tournament Ledger Table */}
      <div className="overflow-x-auto">
        <div className="mb-2 text-xs font-bold text-[#4E5361]">
          共显示 {filtered.length} / {replays.length} 局
        </div>
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-y-2 border-[#111318] bg-[#EAE5DA] text-[11px] font-black text-[#111318]">
              <th className="px-3 py-2.5">时间</th>
              <th className="px-3 py-2.5">对阵</th>
              <th className="px-3 py-2.5">结果</th>
              <th className="px-3 py-2.5">失误节点</th>
              <th className="px-3 py-2.5">可避免失血</th>
              <th className="px-3 py-2.5">来源</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5CFC2]">
            {filtered.map((r) => {
              const a = analyses.get(r.matchId);
              const meSide = a?.perspectiveSide ?? r.playerSide;
              const meChar = getCharacter(meSide === 1 ? r.p1.characterId : r.p2.characterId);
              const oppChar = getCharacter(meSide === 1 ? r.p2.characterId : r.p1.characterId);
              const oppName = meSide === 1 ? r.p2.name : r.p1.name;
              const isWin = r.winnerSide === meSide;
              const src = SOURCE_LABELS[r.source ?? 'demo'];

              return (
                <tr key={r.matchId} className="hover:bg-[#EAE5DA]/75">
                  <td className="telemetry-mono px-3 py-3 text-[#4E5361]">
                    {new Date(r.playedAt).toLocaleString('zh-CN', { hour12: false })}
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-black text-[#111318]">
                      {meChar.nameZh} <span className="font-normal text-[#767B8A]">vs</span> {oppChar.nameZh}
                    </div>
                    <div className="text-[11px] text-[#767B8A]">{oppName}</div>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`telemetry-mono inline-block px-2 py-0.5 text-[10px] font-black text-white ${
                        isWin ? 'bg-[#162246]' : 'bg-[#C62828]'
                      }`}
                    >
                      {isWin ? 'WIN' : 'LOSS'}
                    </span>
                  </td>
                  <td className="telemetry-mono px-3 py-3 font-bold text-[#111318]">
                    {a ? a.events.length : 0} 处
                  </td>
                  <td className="telemetry-mono px-3 py-3 font-black text-[#C62828]">
                    {a ? `${a.avoidableDamageTaken.toLocaleString()} HP` : '-'}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block px-2 py-0.5 text-[10px] font-bold ${src.cls}`}>
                      {src.text}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenMatch(r.matchId)}
                        className="bg-[#111318] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#C62828]"
                      >
                        复盘
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadReplayJson(r)}
                        title="导出 JSON"
                        className="border border-[#C9C2B2] bg-[#FCFBF8] p-1 text-[#111318] hover:border-[#111318]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMatch(r.matchId)}
                        title="删除对局"
                        className="border border-[#C9C2B2] bg-[#FCFBF8] p-1 text-[#111318] hover:border-[#C62828] hover:text-[#C62828]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-[#767B8A]">
                  没有匹配的回放记录。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
