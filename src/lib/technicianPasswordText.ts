import type { TechTextKey } from "@/lib/technicianText";
import type { PasswordProblem } from "@/services/technicianPasswordService";

/** What each password problem says, as a title and a line under it, in the technician's language. */
const PASSWORD_PROBLEM_TEXT: Partial<Record<PasswordProblem, [TechTextKey, TechTextKey]>> = {
  short: ["newpw.short", "newpw.shortSub"],
  long: ["newpw.long", "newpw.longSub"],
  easy: ["newpw.easy", "newpw.easySub"],
  same: ["newpw.same", "newpw.sameSub"],
  temporary_expired: ["newpw.expired", "newpw.expiredSub"],
  session: ["newpw.expired", "newpw.expiredSub"],
  wait: ["login.wait", "login.waitSub"],
  offline: ["login.offline", "login.offlineSub"],
  wrong_current: ["change.wrong", "change.wrongSub"],
};

export const passwordProblemText = (problem: PasswordProblem): [TechTextKey, TechTextKey] =>
  PASSWORD_PROBLEM_TEXT[problem] ?? ["pw.failed", "pw.failedSub"];
