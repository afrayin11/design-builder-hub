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
- `src/routes/index.tsx` owns all filter and data state; modules under `src/components/dcc/` are presentational and receive computed rows. Why: one filter state shared by every module and by Presentation Mode.
- Business calculations live in `src/lib/` as pure functions with a test in `src/test/` (`period.ts`, `alerts.ts`, `stock-calc.ts`, `targets.ts`, `dms.ts`). Never recompute them inside a component. Why: one definition per figure.
- Presentation slides render only from a `Snapshot` object built once when the presentation starts (`components/dcc/presentation.tsx`). Why: no slide may change mid-meeting; the audience window gets the same snapshot.
- Slides are drawn on a fixed 1600x900 canvas scaled to fit; size slide content in px. Why: identical layout on stage, previews and the audience window.
