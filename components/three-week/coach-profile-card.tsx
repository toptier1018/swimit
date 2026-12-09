"use client";

import { useState } from "react";
import type { ThreeWeekCoachProfile } from "@/lib/three-week/constants";

type Props = {
  profile: ThreeWeekCoachProfile;
};

function BulletList({
  items,
  className = "",
}: {
  items: string[];
  className?: string;
}) {
  return (
    <ul className={`space-y-0.5 break-keep text-sm leading-6 text-gray-700 ${className}`}>
      {items.map((item) => (
        <li key={item}>· {item}</li>
      ))}
    </ul>
  );
}

export function ThreeWeekCoachProfileCard({ profile }: Props) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = Boolean(profile.photoSrc) && !photoFailed;

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-blue-100 bg-white px-3.5 py-3.5">
      <div className="flex gap-3">
        <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          {showPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.photoSrc}
              alt={`${profile.displayName} 사진`}
              className="h-full w-full object-cover"
              onError={() => {
                console.warn("[3주과정UI] 코치 사진 로드 실패:", profile.photoSrc);
                setPhotoFailed(true);
              }}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center px-1 text-center text-[10px] leading-4 text-slate-400">
              <span>사진</span>
              <span>준비중</span>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-keep text-base font-extrabold text-gray-950">
            🏊 {profile.displayName}
          </p>
          <BulletList items={profile.summary} className="mt-1.5" />
        </div>
      </div>

      {profile.career?.length ? (
        <div>
          <p className="text-xs font-bold text-gray-800">주요 경력</p>
          <BulletList items={profile.career} className="mt-1" />
        </div>
      ) : null}

      {profile.credentials?.length ? (
        <div>
          <p className="text-xs font-bold text-gray-800">학력 · 자격</p>
          <BulletList items={profile.credentials} className="mt-1" />
        </div>
      ) : null}

      <div>
        <p className="text-xs font-bold text-blue-800">전문 영역</p>
        <BulletList items={profile.specialties} className="mt-1" />
      </div>

      <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
        <p className="text-xs font-bold text-gray-800">이런 분들에게 추천</p>
        <BulletList items={profile.recommendedFor} className="mt-1" />
      </div>
    </div>
  );
}
