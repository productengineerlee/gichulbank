"use client";

import { useFormStatus } from "react-dom";

/** 등록 중에는 버튼을 잠가 같은 글이 두 번 올라가지 않게 한다. */
export function SubmitButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? "등록 중…" : children}</button>;
}
