import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Plus, Check, Trash2, Loader2, ListChecks } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@groot/ui/button";
import { Card } from "@groot/ui/card";
import { Checkbox } from "@groot/ui/checkbox";
import { EmptyState } from "@groot/ui/empty-state";
import { Form, FormField } from "@groot/ui/form";
import { Input } from "@groot/ui/input";
import { Badge } from "@groot/ui/badge";
import { StatusBadge } from "@groot/ui/status-badge";
import { Skeleton, SkeletonList } from "@groot/ui/loading-skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@groot/ui/dialog";
import { createTodoSchema, type Todo } from "../../../server/api/todo/todo.schema";
import { TODOS_KEY, todosApi, useTodos } from "./hooks/useTodos";
import { useAction } from "@groot/shell/lib/feedback";
import { QueryView } from "@groot/shell/lib/query-view";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { cn } from "@groot/ui/lib/utils";
import { listRowClass } from "@groot/ui/list-row";

const titleSchema = createTodoSchema.pick({ title: true });

/** Height of one list row in px; the virtualized list assumes rows stay this tall. */
const ROW_HEIGHT = 53;
/** Rows rendered beyond each edge of the viewport, so fast scrolling never shows a gap. */
const OVERSCAN_ROWS = 8;
/** Below this many rows, rendering the whole list is cheaper than windowing it. */
const VIRTUALIZE_ABOVE = 100;

function initialEnd(total: number): number {
  const viewport = typeof window === "undefined" ? 900 : window.innerHeight || 900;
  return Math.min(total, Math.ceil(viewport / ROW_HEIGHT) + OVERSCAN_ROWS * 2);
}

interface TodoRowProps {
  todo: Todo;
  index: number;
  total: number;
  updating: boolean;
  deleting: boolean;
  onToggle: (id: number, completed: boolean) => void;
  onDelete: (id: number) => void;
  virtualized: boolean;
}

/**
 * One todo row. Memoized, with stable callbacks from the list, so a mutation to
 * one todo re-renders that row (and the rows whose disabled prop changed), not
 * every row on the page.
 */
const TodoRow = memo(function TodoRow({
  todo,
  index,
  total,
  updating,
  deleting,
  onToggle,
  onDelete,
  virtualized,
}: TodoRowProps) {
  return (
    <li
      className={cn(
        listRowClass,
        "group",
        virtualized && "h-[53px]",
        index > 0 && "border-t border-border",
      )}
      aria-posinset={index + 1}
      aria-setsize={total}
    >
      <Checkbox
        checked={todo.completed}
        onCheckedChange={(checked) => onToggle(todo.id, checked === true)}
        disabled={updating}
        aria-label={`Mark ${todo.title} as ${todo.completed ? "pending" : "done"}`}
      />
      <span
        className={cn(
          "flex-1 truncate text-sm",
          todo.completed ? "text-muted-foreground line-through" : "text-foreground",
        )}
      >
        {todo.title}
      </span>
      <StatusBadge
        status={todo.completed ? "completed" : "pending"}
        label={todo.completed ? "Done" : "Pending"}
        className="hidden sm:inline-flex"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={deleting}
        onClick={() => onDelete(todo.id)}
        aria-label={`Delete ${todo.title}`}
        className="text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
});

/**
 * The todo list. Large lists render only the rows around the viewport (the
 * document still scrolls through every row: padding stands in for the rows
 * above and below the window), so mounting two thousand todos is the same
 * amount of DOM as mounting thirty.
 */
function TodoList({
  todos,
  updating,
  deleting,
  onToggle,
  onDelete,
}: {
  todos: Todo[];
  updating: boolean;
  deleting: boolean;
  onToggle: (id: number, completed: boolean) => void;
  onDelete: (id: number) => void;
}) {
  const virtualized = todos.length > VIRTUALIZE_ABOVE;
  const [range, setRange] = useState(() => ({
    start: 0,
    end: virtualized ? initialEnd(todos.length) : todos.length,
  }));
  const listRef = useRef<HTMLUListElement | null>(null);
  const listTopRef = useRef(0);

  useEffect(() => {
    if (!virtualized) return;
    const list = listRef.current;
    const update = () => {
      const top = listTopRef.current;
      const height = window.innerHeight || 900;
      const viewTop = window.scrollY - OVERSCAN_ROWS * ROW_HEIGHT;
      const viewBottom = window.scrollY + height + OVERSCAN_ROWS * ROW_HEIGHT;
      const start = Math.max(0, Math.min(todos.length, Math.floor((viewTop - top) / ROW_HEIGHT)));
      const end = Math.max(
        start,
        Math.min(todos.length, Math.ceil((viewBottom - top) / ROW_HEIGHT)),
      );
      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const measure = () => {
      if (list) listTopRef.current = list.getBoundingClientRect().top + window.scrollY;
      update();
    };
    measure();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
    };
  }, [virtualized, todos.length]);

  const start = virtualized ? Math.min(range.start, todos.length) : 0;
  const end = virtualized ? Math.max(start, Math.min(range.end, todos.length)) : todos.length;
  const rows = virtualized ? todos.slice(start, end) : todos;

  return (
    <ul
      ref={listRef}
      style={
        virtualized
          ? {
              paddingTop: start * ROW_HEIGHT,
              paddingBottom: (todos.length - end) * ROW_HEIGHT,
            }
          : undefined
      }
    >
      {rows.map((todo, offset) => (
        <TodoRow
          key={todo.id}
          todo={todo}
          index={start + offset}
          total={todos.length}
          updating={updating}
          deleting={deleting}
          onToggle={onToggle}
          onDelete={onDelete}
          virtualized={virtualized}
        />
      ))}
    </ul>
  );
}

export function Todos() {
  const todos = useTodos();
  const queryClient = useQueryClient();
  // Bumping this key remounts (and thus resets) the create form after a submit.
  const [formKey, setFormKey] = useState(0);

  const patchTodos = (patch: (list: Todo[]) => Todo[]) => {
    const list = queryClient.getQueryData<Todo[]>(TODOS_KEY);
    if (!list) {
      // Nothing loaded to patch: refetch instead.
      void queryClient.invalidateQueries({ queryKey: TODOS_KEY });
      return;
    }
    queryClient.setQueryData<Todo[]>(TODOS_KEY, patch(list));
    // Mark the list stale for the next focus/mount, without refetching the whole list now.
    void queryClient.invalidateQueries({ queryKey: TODOS_KEY, refetchType: "none" });
  };

  // Each action toasts its outcome (failures worded by describeError),
  // ignores a second click while it runs, and patches the cached list with its
  // answer, so a toggle does not refetch every todo from the server.
  const createTodo = useAction(todosApi.create, {
    success: { title: "Success", description: "Todo created" },
    errorTitle: "Error",
    fallback: "Unable to create todo",
    onSuccess: (created) => {
      patchTodos((list) => [created, ...list]);
      setFormKey((k) => k + 1);
    },
  });
  const updateTodo = useAction(todosApi.update, {
    success: { title: "Updated", description: "Todo status updated" },
    errorTitle: "Error",
    fallback: "Unable to update todo",
    onSuccess: (updated) =>
      patchTodos((list) => list.map((todo) => (todo.id === updated.id ? updated : todo))),
  });
  const deleteTodo = useAction(todosApi.remove, {
    success: { title: "Deleted", description: "Todo removed" },
    errorTitle: "Error",
    fallback: "Unable to delete todo",
    onSuccess: (_deleted, vars) =>
      patchTodos((list) => list.filter((todo) => todo.id !== vars.params.id)),
  });

  // The row memo needs callbacks whose identity stays the same between renders.
  const updateRun = useRef(updateTodo.run);
  updateRun.current = updateTodo.run;
  const deleteRun = useRef(deleteTodo.run);
  deleteRun.current = deleteTodo.run;
  const onToggle = useCallback((id: number, completed: boolean) => {
    void updateRun.current({ params: { id }, body: { completed } });
  }, []);
  const onDelete = useCallback((id: number) => {
    void deleteRun.current({ params: { id } });
  }, []);

  const actions = (
    <Dialog>
      <DialogTrigger render={<Button size="lg" />}>
        <Plus className="size-4" />
        Create Todo
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Todo</DialogTitle>
          <DialogDescription>Create a new task to track.</DialogDescription>
        </DialogHeader>
        <Form
          key={formKey}
          schema={titleSchema}
          defaultValues={{ title: "" }}
          onSubmit={async (values) => {
            await createTodo.run({ body: values });
          }}
          className="space-y-4"
        >
          <FormField name="title" label="Title">
            <Input placeholder="e.g. Ship the landing page" autoFocus />
          </FormField>
          <Button className="w-full" type="submit" size="lg" disabled={createTodo.isPending}>
            {createTodo.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            {createTodo.isPending ? "Creating..." : "Create"}
          </Button>
        </Form>
      </DialogContent>
    </Dialog>
  );

  return (
    <PageLayout title="Todos" description="Track your tasks" actions={actions} maxWidth="7xl">
      <QueryView
        query={todos}
        loading={
          <>
            <div className="flex gap-3">
              <Skeleton className="h-5.5 w-20 rounded-4xl" />
              <Skeleton className="h-5.5 w-18 rounded-4xl" />
            </div>
            <Card className="overflow-hidden p-0">
              <SkeletonList rows={5} />
            </Card>
          </>
        }
        subject="todos"
        empty={
          <Card className="overflow-hidden p-0">
            <EmptyState
              icon={ListChecks}
              title="No todos yet"
              description="Create your first todo to get started."
            />
          </Card>
        }
      >
        {(list) => (
          <>
            <Summary done={list.filter((todo) => todo.completed).length} total={list.length} />
            <Card className="overflow-hidden p-0">
              <TodoList
                todos={list}
                updating={updateTodo.isPending}
                deleting={deleteTodo.isPending}
                onToggle={onToggle}
                onDelete={onDelete}
              />
            </Card>
          </>
        )}
      </QueryView>
    </PageLayout>
  );
}

function Summary({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
      <Badge variant="secondary" className="gap-1.5">
        <ListChecks className="size-3.5" />
        {total} total
      </Badge>
      <Badge variant="secondary" className="gap-1.5">
        <Check className="size-3.5" />
        {done} done
      </Badge>
      <span className="text-xs">{Math.round((done / total) * 100)}% complete</span>
    </div>
  );
}
