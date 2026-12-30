<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- `src/components/dcc/Dashboard.tsx` owns all filter and data state (mounted by the protected `/dashboard` route); modules under `src/components/dcc/` are presentational and receive computed rows. Why: one filter state shared by every module and by Presentation Mode.
- Business calculations live in `src/lib/` as pure functions with a test in `src/test/` (`period.ts`, `alerts.ts`, `stock-calc.ts`, `targets.ts`, `dms.ts`). Never recompute them inside a component. Why: one definition per figure.
- Presentation slides render only from a `Snapshot` object built once when the presentation starts (`components/dcc/presentation.tsx`). Why: no slide may change mid-meeting; the audience window gets the same snapshot.
- Slides are drawn on a fixed 1600x900 canvas scaled to fit; size slide content in px. Why: identical layout on stage, previews and the audience window.

- Lovable Cloud owns shared operational data: staged `dcc_import_chunks` are validated by SQL RPCs and only a completed import becomes the current `dcc_sources` pointer. Why: auditability, bounded writes, and no partially imported data shown to the team.
- Target writes go only through `dcc_save_targets` (reason + expected version); direct client table writes are not granted. Why: preserve before/after history and reject concurrent overwrites.
- `user_roles` controls authorization; System Admin alone manages users/config/approvals, System Admin and Sales Manager write data/targets, SPV and ASM read only. SQL enforces each operation. Why: hiding a control is not a security boundary.
- SPV/ASM/SM presentation perspectives are separate from `user_roles`; changing a perspective never changes account permissions. The main account uses server-side username resolution with Cloud Auth password verification and private login-attempt counters. Why: one identity can inspect three views without privilege escalation or exposing identity resolution.
- Main-account login and recovery resolve the confirmed email from the retained Cloud Auth user ID, never a copied email secret or pending email change. Why: email changes must preserve identity and cannot silently break login.
- Account pages are under `src/routes/_authenticated/` (client-only session gate). `/` is a public sign-in screen. Protected functions also verify the bearer token and database permissions. Why: no SSR session loops or publicly callable private actions.
- `localStorage` is only for temporary UI filters and presentation snapshot transfer (plus the read-only legacy migration path), never for current shared operational data. Why: all accounts must see the same official data.
