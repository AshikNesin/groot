import * as React from "react";
import { Command, defaultFilter } from "cmdk";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { CheckIcon, ChevronDown, SearchIcon } from "lucide-react";
import { cn } from "./lib/utils";
import { FluidHighlight } from "./motion";

export interface SearchSelectOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  keywords?: string[];
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SearchSelectAction {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onSelect(query: string): void;
}

export interface SearchSelectProps {
  /** Id of the trigger, so a form label (`Field`'s `htmlFor`) can point at it. */
  id?: string;
  value: string;
  onValueChange(value: string): void;
  options: SearchSelectOption[];
  children?: React.ReactNode;
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  actions?: SearchSelectAction[];
  createOption?: (query: string) => SearchSelectAction | null;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
  contentClassName?: string;
  triggerClassName?: string;
  disabled?: boolean;
  searchable?: boolean;
  inlineDescriptions?: boolean;
  "data-testid"?: string;
}

function rankRows(value: string, search: string, keywords?: string[]): number {
  if (value.startsWith("__create__")) return 1;
  if (value.startsWith("__action__")) return 0.0001;
  return defaultFilter(value, search, keywords);
}

export const searchSelectTriggerClass =
  "text-muted-foreground hover:text-foreground hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground focus-visible:ring-ring inline-flex h-7 min-w-0 shrink items-center gap-1 rounded-lg px-2 text-xs font-medium outline-none select-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5";

/** Options keyed by their `group` (ungrouped first-seen as ""), in first-seen order. */
function useGroups(options: SearchSelectOption[]) {
  return React.useMemo(() => {
    const map = new Map<string, SearchSelectOption[]>();
    for (const option of options) {
      const key = option.group ?? "";
      const list = map.get(key) ?? [];
      list.push(option);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [options]);
}

/** The "create" row for `query`, unless it is empty or names an existing option. */
function createRowFor(
  query: string,
  options: SearchSelectOption[],
  createOption: SearchSelectProps["createOption"],
): SearchSelectAction | null {
  if (!createOption || !query) return null;
  if (options.some((o) => o.value === query || o.label === query)) return null;
  return createOption(query);
}

function Separator() {
  return <Command.Separator data-slot="command-separator" className="-mx-1 my-1 h-px bg-border" />;
}

function Group(props: React.ComponentProps<typeof Command.Group>) {
  return (
    <Command.Group
      data-slot="command-group"
      className="overflow-hidden text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground p-0"
      {...props}
    />
  );
}

/** A row of the list. `data-checked` shows its check mark. */
function Row({ className, children, ...props }: React.ComponentProps<typeof Command.Item>) {
  return (
    <Command.Item
      data-slot="command-item"
      className={cn(
        "group/command-item relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-selected:*:[svg]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <CheckIcon className="ml-auto opacity-0 group-data-[checked=true]/command-item:opacity-100" />
    </Command.Item>
  );
}

function OptionRow({
  option,
  checked,
  inlineDescriptions,
  onSelect,
}: {
  option: SearchSelectOption;
  checked: boolean;
  inlineDescriptions: boolean;
  onSelect(): void;
}) {
  return (
    <Row
      value={`${option.label} ${option.value}`}
      keywords={option.keywords}
      disabled={option.disabled}
      data-checked={checked}
      onSelect={onSelect}
      className={cn(
        "h-auto min-h-8 py-1.5",
        option.description && !inlineDescriptions && "items-start",
      )}
    >
      {option.icon}
      <span
        className={cn(
          "flex min-w-0 flex-1",
          inlineDescriptions ? "items-baseline justify-between gap-3" : "flex-col",
        )}
      >
        <span className="truncate">{option.label}</span>
        {option.description && (
          <span className="text-muted-foreground truncate text-xs">{option.description}</span>
        )}
      </span>
    </Row>
  );
}

function ActionRow({
  action,
  value,
  onSelect,
}: {
  action: SearchSelectAction;
  value: string;
  onSelect(): void;
}) {
  return (
    <Row value={value} forceMount onSelect={onSelect} className="h-8">
      {action.icon}
      <span className="truncate">{action.label}</span>
    </Row>
  );
}

/** The create row and the actions, after the options. Nothing when there are neither. */
function ActionRows({
  create,
  actions,
  query,
  separated,
  onDone,
}: {
  create: SearchSelectAction | null;
  actions: SearchSelectAction[];
  query: string;
  separated: boolean;
  onDone(): void;
}) {
  if (!create && actions.length === 0) return null;
  const run = (action: SearchSelectAction) => () => {
    action.onSelect(query);
    onDone();
  };
  return (
    <>
      {separated && <Separator />}
      <Group forceMount>
        {create && (
          <ActionRow
            key={create.key}
            action={create}
            value={`__create__ ${query}`}
            onSelect={run(create)}
          />
        )}
        {actions.map((action) => (
          <ActionRow
            key={action.key}
            action={action}
            value={`__action__ ${action.label}`}
            onSelect={run(action)}
          />
        ))}
      </Group>
    </>
  );
}

export function SearchSelect({
  id,
  value,
  onValueChange,
  options,
  children,
  label,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "Nothing found.",
  actions,
  createOption,
  align = "start",
  side = "bottom",
  contentClassName,
  triggerClassName,
  disabled,
  searchable = true,
  inlineDescriptions = false,
  "data-testid": testId,
}: SearchSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const selected = options.find((o) => o.value === value);

  const groups = useGroups(options);
  const trimmed = query.trim();
  const create = createRowFor(trimmed, options, createOption);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next: boolean) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverPrimitive.Trigger
        id={id}
        type="button"
        disabled={disabled}
        aria-label={label}
        title={label}
        className={cn(searchSelectTriggerClass, triggerClassName)}
        data-testid={testId}
      >
        {children ?? (
          <>
            {selected?.icon}
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronDown className="opacity-60" />
          </>
        )}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          align={align}
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="z-50 outline-none"
        >
          <PopoverPrimitive.Popup
            initialFocus={searchable ? inputRef : undefined}
            className={cn(
              "w-72 max-w-[calc(100vw-1rem)] origin-(--transform-origin) overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 outline-none data-closed:duration-100 data-closed:ease-in data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-[0.97] data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.97]",
              contentClassName,
            )}
          >
            <Command
              data-slot="command"
              loop
              filter={rankRows}
              className="flex size-full flex-col overflow-hidden bg-popover text-popover-foreground rounded-none! p-0"
              defaultValue={selected ? `${selected.label} ${selected.value}` : undefined}
            >
              {searchable && (
                <div
                  data-slot="command-input-wrapper"
                  className="group/command-input flex h-12 shrink-0 items-center gap-2.5 px-4"
                >
                  <SearchIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground group-focus-within/command-input:text-foreground"
                  />
                  <Command.Input
                    data-slot="command-input"
                    ref={inputRef}
                    value={query}
                    onValueChange={setQuery}
                    placeholder={searchPlaceholder}
                    className="h-10 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:text-base"
                  />
                </div>
              )}
              <Command.List
                data-slot="command-list"
                className={cn(
                  "no-scrollbar max-h-80 scroll-py-1 overflow-x-hidden overflow-y-auto border-border/60 p-1 outline-none *:[[cmdk-list-sizer]]:relative *:[[cmdk-list-sizer]]:isolate",
                  searchable && "border-t",
                )}
                aria-label={label}
              >
                <FluidHighlight selector='[cmdk-item][data-selected="true"]' className="bg-muted" />
                {!create && (
                  <Command.Empty
                    data-slot="command-empty"
                    className="text-center text-muted-foreground py-5 text-sm"
                  >
                    {emptyText}
                  </Command.Empty>
                )}
                {groups.map(([heading, list], index) => (
                  <React.Fragment key={heading || "__ungrouped__"}>
                    {index > 0 && <Separator />}
                    <Group heading={heading || undefined}>
                      {list.map((option) => (
                        <OptionRow
                          key={option.value}
                          option={option}
                          checked={option.value === value}
                          inlineDescriptions={inlineDescriptions}
                          onSelect={() => {
                            onValueChange(option.value);
                            close();
                          }}
                        />
                      ))}
                    </Group>
                  </React.Fragment>
                ))}
                <ActionRows
                  create={create}
                  actions={actions ?? []}
                  query={trimmed}
                  separated={options.length > 0}
                  onDone={close}
                />
              </Command.List>
            </Command>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
