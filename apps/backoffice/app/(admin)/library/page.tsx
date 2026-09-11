import { ListChecks, Plus } from 'lucide-react';

import { ExerciseLibrary } from '@/components/exercise-library';
import { Card, Field, PageHeader, SectionHeader, buttonClass, inputClass } from '@/components/ui';
import { createExercise } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Exercise } from '@/lib/types';

export default async function LibraryPage() {
  await requireAdmin();
  const supabase = await createClient();

  const { data } = await supabase.from('exercises').select('*').order('name');
  const exercises = (data ?? []) as Exercise[];

  return (
    <>
      <PageHeader
        title="Exercise library"
        subtitle="Every movement you can put in a programme. Add anything that is missing."
        icon={<ListChecks size={20} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div>
          <ExerciseLibrary exercises={exercises} />
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <SectionHeader title="Add an exercise" icon={<Plus size={16} />} />
          <Card>
            <form action={createExercise} className="space-y-4">
              <Field label="Name">
                <input name="name" required placeholder="Hip Adduction" className={inputClass} />
              </Field>
              <Field label="Muscle group">
                <input name="muscle_group" placeholder="Adductors" className={inputClass} />
              </Field>
              <Field label="Equipment">
                <input name="equipment" placeholder="Machine" className={inputClass} />
              </Field>
              <Field label="Difficulty">
                <select name="difficulty" defaultValue="beginner" className={inputClass}>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </Field>
              <Field label="Coaching cue" hint="One line the member reads mid-set.">
                <input
                  name="coaching_cues"
                  placeholder="Squeeze for a beat at the end range."
                  className={inputClass}
                />
              </Field>
              <Field label="Video URL">
                <input name="video_url" type="url" placeholder="https://" className={inputClass} />
              </Field>

              <button type="submit" className={buttonClass('primary')}>
                <Plus size={16} />
                Add to library
              </button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
