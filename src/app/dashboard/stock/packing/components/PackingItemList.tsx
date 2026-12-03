'use client';

import { useEffect, useRef } from 'react';
import { Check, Package as PackageIcon } from 'lucide-react';

/**
 * 「발송 상품 목록」 — 사진 · 이름 · 담음/필요 **타일 그리드**
 * (FEATURE_2609_40 / PLAN D10 · D33, FEATURE_2609_54 / PLAN D2 · D3).
 *
 * 🔴 상태를 갖지 않는다. 값은 페이지가 소유하고 여기는 그리기만 한다.
 * 🔴 `activeRowKey` 강조가 기능이다 — 「숫자 + Enter = 수량 수정」이 **고른 줄 하나**(↑↓ 또는
 * 스캔으로 이동)에만 적용되므로(2609_40/D33 · 2609_53/D8), 무엇이 바뀌는지 화면에 보여야 한다.
 * 표에서 타일로 바뀌면서 강조는 **테두리**로 옮겼다(2609_54/D2).
 * 🔴 강조와 수량 수정 모두 **줄 key**(`orderLineId:productId`)로 다룬다. 물품 id 로 다루면 같은
 * 물품이 두 줄에 있을 때 어느 줄인지 정할 수 없다.
 * 🔴 담음 수량은 **큰 숫자 자체가 입력칸**이다(2609_54/D3). 숫자만 그리면 마우스로 고치는 길이
 * 사라진다 — 2609_53/D8 이 일부러 살려 둔 길이다.
 * 🔴 ↑↓ 는 **포커스를 옮기지 않는다**(2609_53/D5). 고른 타일이 화면 밖으로 나가지 않게
 * `scrollIntoView({ block: 'nearest' })` 만 쓴다 (`PendingParcelList` 와 같은 방식).
 */
export interface PackedRow {
  orderLineId: number;
  productId: number;
  productName: string;
  itemName: string;
  barcodeId: string | null;
  /** 물품 사진. 없으면 `null` → 회색 자리를 그린다 (2609_54/D2) */
  imageUrl: string | null;
  /** 지금까지 담은 수량 */
  packedQty: number;
  /** 이 박스에 담을 수 있는 수량(= 서버가 준 잔량) */
  remainingQty: number;
  parcelId: number;
  /** 「주문번호 · 판매자」 of the line when several bundles are packed together, null otherwise (FEATURE_2612_02 D9) */
  orderLabel: string | null;
}

export interface PackingItemListProps {
  items: PackedRow[];
  /** 고른 줄 key = `orderLineId:productId`. 이 타일만 강조된다 */
  activeRowKey: string | null;
  /** 수량 직접 입력 — 첫 인자는 **줄 key** 다(물품 id 가 아니다) */
  onQuantityChange: (key: string, qty: number) => void;
}

export function PackingItemList({ items, activeRowKey, onQuantityChange }: PackingItemListProps) {
  // 타일이 많으면 고른 타일이 화면 밖으로 나간다 → 그 타일만 보이게 끌어온다(포커스 이동이 아니다)
  const activeTileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeTileRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeRowKey]);

  if (items.length === 0) {
    return <div className="p-8 text-center text-gray-700">담을 물품이 없습니다</div>;
  }

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      {items.map((item) => {
        const done = item.packedQty >= item.remainingQty;
        const key = `${item.orderLineId}:${item.productId}`;
        const highlighted = key === activeRowKey;
        return (
          <div
            key={key}
            ref={highlighted ? activeTileRef : undefined}
            className={`rounded-lg border p-3 bg-white ${
              highlighted ? 'border-amber-400 ring-2 ring-amber-400' : 'border-gray-200'
            }`}
          >
            {item.imageUrl ? (
              /* 🔴 `next/image` 를 쓰지 않는다: 사진은 S3 공개 버킷의 **임의 도메인**이라(2608_04)
                 도메인마다 `next.config` 에 등록해야 한다. 같은 화면의 상자 사진·상품 썸네일도
                 이미 `<img>` 다 — 한 화면에 두 방식이 섞이는 것이 더 나쁘다. */
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.imageUrl}
                alt={`${item.productName} 사진`}
                className="aspect-square w-full rounded bg-gray-100 object-contain"
              />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center rounded bg-gray-100">
                <PackageIcon size={40} className="text-gray-600" aria-label="사진 없음" />
              </div>
            )}

            <div className="mt-2 flex items-start gap-1">
              {done && (
                <Check size={22} className="mt-1 shrink-0 text-green-600" aria-label="다 담음" />
              )}
              {/* 🔴 상품 이름은 작업자가 실물과 대조하는 값이라 크게 그린다(2026-09-17 사용자 지시).
                  `line-clamp-2` 는 유지한다 — 이름 길이에 따라 타일 높이가 들쭉날쭉해지면
                  ↑↓ 로 고른 타일을 눈으로 좇기 어려워진다. 전체 이름은 `title` 로 본다. */}
              <span
                className="line-clamp-2 text-xl font-bold leading-snug text-gray-900"
                title={item.productName}
              >
                {item.productName}
              </span>
            </div>
            <p className="truncate text-xs text-gray-700">{item.itemName}</p>
            {item.orderLabel && (
              <p className="truncate text-xs text-gray-500">{item.orderLabel}</p>
            )}

            {/* 🔴 담은 수량 = 「담음 / 필요」 한 줄(2026-09-17 사용자 지시).
                ① 라벨을 붙여 `0/6` 이 무슨 숫자인지 읽지 않아도 알게 하고
                ② 담은 쪽만 크게·진하게(작업자가 좇는 숫자는 이것 하나다)
                ③ 다 담으면 줄 전체가 초록 면으로 바뀐다 — 타일을 훑을 때 색으로 먼저 걸린다.
                🔴 큰 숫자 **자체가 입력칸**이다(2609_54/D3). 숫자로만 바꾸면 마우스로 고치는 길이
                사라진다 — 2609_53/D8 이 일부러 살려 둔 길이다. */}
            <div
              className={`mt-2 flex items-center justify-between rounded-lg px-3 py-2 ${
                done ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-900'
              }`}
            >
              <span
                className={`text-xs font-medium ${done ? 'text-white/80' : 'text-gray-700'}`}
              >
                담음
              </span>
              <div className="flex items-baseline gap-1">
                <input
                  type="number"
                  min={0}
                  max={item.remainingQty}
                  value={item.packedQty}
                  onChange={(event) => onQuantityChange(key, Number(event.target.value))}
                  aria-label={`${item.productName} 담은 수량`}
                  className="w-12 border-0 bg-transparent p-0 text-right text-3xl font-bold tabular-nums text-inherit focus:rounded focus:ring-2 focus:ring-blue-500"
                />
                <span
                  className={`text-xl font-semibold tabular-nums ${
                    done ? 'text-white/80' : 'text-gray-700'
                  }`}
                >
                  / {item.remainingQty}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
