import { renderSocialCardImage } from "@/lib/og-render";

export const runtime = "edge";
export const alt = "FocusDesk — Focus Better, Achieve Better | Study OS & AI Coach";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return renderSocialCardImage();
}
