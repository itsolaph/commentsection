import { Suspense } from "react";
import { CommentSectionGame } from "@/components/CommentSectionGame";

export default function HomePage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, fontFamily: "monospace" }}>LOADING COMMENTSECTION...</div>}>
      <CommentSectionGame />
    </Suspense>
  );
}
