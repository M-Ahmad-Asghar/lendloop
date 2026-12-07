"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CATEGORIES, CATEGORY_LABEL, CONDITIONS, CONDITION_LABEL, LIMITS, type Category, type Condition } from "@/lib/catalog";
import { useAction } from "@/lib/useAction";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ChoiceGroup, Field, Input, TextArea } from "@/components/ui/Field";
import { CategoryChip } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";

type Values = { name: string; category: Category | undefined; condition: Condition | undefined; description: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(v: Values): Errors {
  const e: Errors = {};
  const name = v.name.trim();
  if (!name) e.name = "Give your tool a name.";
  else if (name.length < LIMITS.toolName.min) e.name = `At least ${LIMITS.toolName.min} characters.`;
  else if (name.length > LIMITS.toolName.max) e.name = `At most ${LIMITS.toolName.max} characters.`;
  if (!v.category) e.category = "Pick a category.";
  if (!v.condition) e.condition = "Pick a condition.";
  if (v.description.length > LIMITS.description.max) e.description = `At most ${LIMITS.description.max} characters.`;
  return e;
}

/** Errors appear only after a submit attempt, and focus moves to the first one (rule 20). */
export function ToolForm({ initial, toolId }: { initial?: Values; toolId?: Id<"tools"> }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial ?? { name: "", category: undefined, condition: undefined, description: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const create = useAction(useMutation(api.tools.create), { success: "Listed. Neighbours can see it now." });
  const update = useAction(useMutation(api.tools.update), { success: "Changes saved." });
  const pending = create.pending || update.pending;

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    const next = { ...values, [k]: v };
    setValues(next);
    if (submitted) setErrors(validate(next));
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const errs = validate(values);
    setErrors(errs);
    const first = (Object.keys(errs) as (keyof Values)[])[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] textarea`)?.focus();
      return;
    }
    const payload = { name: values.name.trim(), category: values.category!, condition: values.condition!, description: values.description.trim() };
    const res = toolId ? await update.run({ toolId, ...payload }) : await create.run(payload);
    if (res.ok) router.push(toolId ? `/tools/${toolId}` : "/listings");
    else if (res.error.field) setErrors({ [res.error.field]: res.error.message });
  }

  const previewName = values.name.trim() || "Your tool";
  const previewCategory = values.category ?? "other";

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_300px]">
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-6 rounded-panel border-2 border-line bg-card p-5 sm:p-7">
        <div data-field="name">
          <Field label="Tool name" error={errors.name} hint="What people would search for, e.g. “Cordless drill”.">
            {(p) => <Input {...p} value={values.name} maxLength={LIMITS.toolName.max + 10} autoComplete="off" onChange={(e) => set("name", e.target.value)} />}
          </Field>
        </div>
        <div data-field="category">
          <ChoiceGroup
            legend="Category"
            name="category"
            options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
            value={values.category}
            onChange={(v) => set("category", v)}
            renderStyle={(c) => ({ background: `var(--cat-${c})` })}
            error={errors.category}
          />
        </div>
        <div data-field="condition">
          <ChoiceGroup
            legend="Condition"
            name="condition"
            variant="segments"
            options={CONDITIONS.map((c) => ({ value: c, label: CONDITION_LABEL[c] }))}
            value={values.condition}
            onChange={(v) => set("condition", v)}
            error={errors.condition}
          />
        </div>
        <div data-field="description">
          <Field
            label="Notes for borrowers"
            optional
            hint="Anything they should know: what's included, how to look after it."
            error={errors.description}
            counter={`${values.description.length}/${LIMITS.description.max}`}
          >
            {(p) => <TextArea {...p} rows={4} value={values.description} onChange={(e) => set("description", e.target.value)} />}
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t-2 border-dashed border-line-soft pt-5">
          <Button type="submit" size="lg" pending={pending} pendingLabel={toolId ? "Saving…" : "Publishing…"}>
            {toolId ? "Save changes" : "Publish listing"}
          </Button>
          <ButtonLink href={toolId ? `/tools/${toolId}` : "/listings"} variant="ghost">Cancel</ButtonLink>
        </div>
      </form>

      <aside aria-label="Preview" className="lg:sticky lg:top-8">
        <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-3">Live preview</p>
        <div className="rounded-panel border-2 border-line bg-card p-4">
          <ToolArt name={previewName} category={previewCategory} framed className="aspect-square w-full p-8" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {values.category ? <CategoryChip category={values.category} /> : null}
            {values.condition ? <span className="inline-flex h-6 items-center rounded-full border border-line px-2 text-[12px]">{CONDITION_LABEL[values.condition]}</span> : null}
          </div>
          <p className="mt-2 font-display text-lg font-bold">{previewName}</p>
          <p className="mt-1 line-clamp-3 text-[13.5px] text-ink-2">{values.description || "Your notes will appear here."}</p>
        </div>
        <p className="mt-3 text-[13px] text-ink-3">The picture is chosen from the name and category. No photo upload needed.</p>
      </aside>
    </div>
  );
}
