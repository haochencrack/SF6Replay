import { ArrowLeft, Download } from 'lucide-react';

interface ShareViewBannerProps {
  matchId: string;
  onSaveToLocal: () => void;
  onExitShare: () => void;
}

export function ShareViewBanner({
  matchId,
  onSaveToLocal,
  onExitShare,
}: ShareViewBannerProps) {
  return (
    <div className="border-b border-[#16181F] bg-[#EAE3D2]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-8">
        <div className="text-xs text-[#111318]">
          <span className="mr-2 bg-[#B38222] px-1.5 py-0.5 text-[10px] font-bold text-white">
            分享视图
          </span>
          <span className="font-bold">正在查看只读复盘链接</span>
          <span className="telemetry-mono ml-2 text-[#4E5361]">ID: {matchId}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveToLocal}
            className="flex items-center gap-1.5 bg-[#111318] px-3 py-1 text-xs font-bold text-white hover:bg-[#2A2E38]"
          >
            <Download className="h-3 w-3" />
            存入本地对局记录
          </button>
          <button
            type="button"
            onClick={onExitShare}
            className="flex items-center gap-1.5 border border-[#16181F] bg-[#F4F1EA] px-3 py-1 text-xs font-bold text-[#111318] hover:bg-[#E2DDD0]"
          >
            <ArrowLeft className="h-3 w-3" />
            返回工作区
          </button>
        </div>
      </div>
    </div>
  );
}
