import { cookies } from "next/headers";
import { getUser } from "@/lib/auth";
import { closedTips, TIP_COOKIE, TIP_META_KEY, TIPS, type TipPage } from "@/lib/helpTips";
import { CloseTipButton } from "./HelpTipClose";

/** "What is this page?" tip. Hidden once this user closes it. */
export async function HelpTip({ page }: { page: TipPage }) {
  const [{ user }, jar] = await Promise.all([getUser(), cookies()]);
  if (closedTips(user?.user_metadata?.[TIP_META_KEY], jar.get(TIP_COOKIE)?.value).has(page)) return null;
  const t = TIPS[page];
  return (
    <aside className="help-tip" aria-label={t.title}>
      <div>
        {t.body ? (
          <>
            <b>{t.title}</b> {t.body}
            <div className="small" style={{ marginTop: 4 }}>{t.first}</div>
          </>
        ) : (
          <><b>Start here:</b> {t.first.replace(/^Start here: /, "")}</>
        )}
      </div>
      <CloseTipButton page={page} />
    </aside>
  );
}
