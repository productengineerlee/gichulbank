"use client";

import { blankDisplayName, decodeBlankAnswer, encodeBlankAnswer, isEssayHint, parseBlankLabels } from "@/lib/text-answer";

interface TextAnswerInputProps {
  /** questions.answer_format_hint — "blanks:ㄱ|ㄴ" 이면 빈칸마다 입력칸을 나눈다 */
  formatHint?: string | null;
  value: string;
  disabled?: boolean;
  /** 숫자형 문항(통계 계산 등)은 숫자 키패드 */
  numeric?: boolean;
  placeholder?: string;
  note?: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
}

/** 주관식 답안 입력: 빈칸이 하나면 입력칸 하나, 여러 개면 빈칸(ㄱ·ㄴ·ㄷ)마다 입력칸 */
export function TextAnswerInput({ formatHint, value, disabled, numeric, placeholder, note, onChange, onEnter }: TextAnswerInputProps) {
  const labels = parseBlankLabels(formatHint);
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && onEnter) { event.preventDefault(); onEnter(); }
  };
  if (isEssayHint(formatHint)) {
    return <label className="text-answer essay"><span>답안 작성 <small>서술형은 자동 채점하지 않고, 제출하면 모범답안을 보여 줍니다</small></span>
      <textarea rows={6} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} placeholder={placeholder ?? "답안을 서술하세요"} />
    </label>;
  }
  if (!labels) {
    return <label className="text-answer"><span>답안 입력</span>
      <input inputMode={numeric ? "decimal" : "text"} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} placeholder={placeholder ?? "정답을 입력하세요"} autoComplete="off" />
      {note && <small>{note}</small>}
    </label>;
  }
  const values = decodeBlankAnswer(value) ?? {};
  const update = (label: string, next: string) => onChange(encodeBlankAnswer(Object.fromEntries(labels.map((item) => [item, item === label ? next : values[item] ?? ""]))));
  return <div className="text-answer blanks">
    <span>답안 입력 <small>빈칸마다 하나씩 입력하세요</small></span>
    {labels.map((label) => <label key={label} className="blank-row">
      <b>{blankDisplayName(label)}</b>
      <input value={values[label] ?? ""} disabled={disabled} onChange={(event) => update(label, event.target.value)} onKeyDown={onKeyDown} placeholder={`${blankDisplayName(label)}에 들어갈 답`} autoComplete="off" />
    </label>)}
    {note && <small>{note}</small>}
  </div>;
}
