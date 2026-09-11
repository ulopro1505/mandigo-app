import { Card, Field, buttonClass, inputClass } from './ui';
import { saveDietPlan } from '@/lib/actions';
import type { DietPlan, Profile } from '@/lib/types';

/* A plain server-rendered form -- no client state needed, so nothing here ships
   as JavaScript. The single-active rule is enforced by a database trigger, not
   by this form. */
export function DietPlanForm({
  members,
  plan,
  defaultMemberId,
}: {
  members: Profile[];
  plan?: DietPlan;
  defaultMemberId?: string;
}) {
  return (
    <form action={saveDietPlan} className="space-y-5">
      {plan ? <input type="hidden" name="id" value={plan.id} /> : null}

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan title">
            <input
              name="title"
              defaultValue={plan?.title ?? ''}
              placeholder="Cut phase - week 1 to 4"
              required
              className={inputClass}
            />
          </Field>

          <Field label="For member">
            <select
              name="user_id"
              defaultValue={plan?.user_id ?? defaultMemberId ?? ''}
              required
              className={inputClass}
            >
              <option value="">Pick a member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name ?? m.email}
                  {m.role === 'admin' ? ' (coach)' : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Starts on">
            <input
              name="starts_on"
              type="date"
              defaultValue={plan?.starts_on ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Ends on">
            <input
              name="ends_on"
              type="date"
              defaultValue={plan?.ends_on ?? ''}
              className={inputClass}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">Daily targets</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Optional. Shown as a summary above the plan in the app.
        </p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Calories">
            <input
              name="calories"
              type="number"
              min={0}
              defaultValue={plan?.calories ?? ''}
              placeholder="2800"
              className={inputClass}
            />
          </Field>
          <Field label="Protein (g)">
            <input
              name="protein_g"
              type="number"
              min={0}
              defaultValue={plan?.protein_g ?? ''}
              placeholder="180"
              className={inputClass}
            />
          </Field>
          <Field label="Carbs (g)">
            <input
              name="carbs_g"
              type="number"
              min={0}
              defaultValue={plan?.carbs_g ?? ''}
              placeholder="300"
              className={inputClass}
            />
          </Field>
          <Field label="Fats (g)">
            <input
              name="fats_g"
              type="number"
              min={0}
              defaultValue={plan?.fats_g ?? ''}
              placeholder="75"
              className={inputClass}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">The plan</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Write it however you coach. Meal by meal, day by day, rules and swaps -- the member sees
          exactly this text.
        </p>
        <textarea
          name="body"
          rows={18}
          defaultValue={plan?.body ?? ''}
          placeholder={
            'BREAKFAST (08:00)\n- 4 eggs, 2 slices wholemeal toast\n- 1 banana\n\nLUNCH (13:00)\n- 200g chicken breast\n- 150g rice, cooked weight\n- Large salad, 1 tbsp olive oil\n\nNOTES\n- 3L water minimum.\n- Swap chicken for lean beef twice a week if you want.'
          }
          className={`${inputClass} font-mono text-[13px] leading-relaxed`}
        />
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={buttonClass('primary')}>
          {plan ? 'Save plan' : 'Assign plan'}
        </button>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={plan ? plan.is_active : true}
            className="size-4 rounded border-input accent-[var(--brand)]"
          />
          Make this their current plan
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        Activating this plan retires the member&apos;s previous one. Older plans stay as history.
      </p>
    </form>
  );
}
