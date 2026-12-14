import { type ComponentProps, useMemo, useState } from "react";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../../ui/combobox";
import { ProviderLogo } from "../provider-logo";

/** One OpenRouter model, as the API's model list returns it. */
export type ModelOption = {
  id: string;
  name: string;
  provider: string;
};

type ModelComboboxProps<TModel extends ModelOption> = Omit<
  ComponentProps<typeof ComboboxInput>,
  "value" | "onChange"
> & {
  models: TModel[];
  isLoading?: boolean;
  value?: string;
  onChange: (modelId: string) => void;
  /** Text the caller translates: input placeholder and status lines. */
  labels: {
    search: string;
    open: string;
    loading: string;
    empty: string;
  };
};

const matches = (model: ModelOption, query: string) => {
  const q = query.trim().toLowerCase();
  return (
    !q ||
    model.name.toLowerCase().includes(q) ||
    model.provider.toLowerCase().includes(q) ||
    model.id.toLowerCase().includes(q)
  );
};

/** Searchable model picker, one group per provider. Typing matches the model or provider name. */
export function ModelCombobox<TModel extends ModelOption>({
  models,
  isLoading,
  value,
  onChange,
  labels,
  name,
  ...inputProps
}: ModelComboboxProps<TModel>) {
  const groups = useMemo(() => {
    const byProvider = new Map<string, TModel[]>();
    for (const m of models) {
      const bucket = byProvider.get(m.provider);
      if (bucket) bucket.push(m);
      else byProvider.set(m.provider, [m]);
    }
    return [...byProvider].map(([provider, items]) => ({
      value: provider,
      items,
    }));
  }, [models]);

  const selected = models.find((m) => m.id === value) ?? null;
  // What the person typed; null shows the picked model's name.
  const [query, setQuery] = useState<string | null>(null);

  return (
    <Combobox<TModel>
      items={groups}
      value={selected}
      // A model is required, so clearing the text never clears the field:
      // drop the null and show the picked model again on close or blur.
      onValueChange={(m) => m && onChange(m.id)}
      inputValue={query ?? selected?.name ?? ""}
      onInputValueChange={setQuery}
      onOpenChange={(open) => !open && setQuery(null)}
      itemToStringLabel={(m) => m.name}
      isItemEqualToValue={(a, b) => a.id === b.id}
      filter={matches}
      autoHighlight
      name={name}
    >
      <ComboboxInput
        placeholder={labels.search}
        triggerLabel={labels.open}
        {...inputProps}
        onBlur={(e) => {
          setQuery(null);
          inputProps.onBlur?.(e);
        }}
        startAddon={selected && <ProviderLogo provider={selected.provider} />}
      />
      <ComboboxContent>
        {isLoading ? (
          <div className="txt-compact-small text-ui-fg-muted px-3 py-2">
            {labels.loading}
          </div>
        ) : (
          <ComboboxEmpty>{labels.empty}</ComboboxEmpty>
        )}
        <ComboboxList>
          {(group: { value: string; items: TModel[] }) => (
            <ComboboxGroup key={group.value} items={group.items}>
              <ComboboxGroupLabel>
                <ProviderLogo provider={group.value} />
                {group.value}
              </ComboboxGroupLabel>
              <ComboboxCollection>
                {(m: TModel) => (
                  <ComboboxItem key={m.id} value={m}>
                    {m.name}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
