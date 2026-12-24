import { useState } from "react";
import { Plus, Check, Trash2, Loader2, ListChecks } from "lucide-react";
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
import { createTodoSchema } from "../../../server/api/todo/todo.schema";
import { TODOS_KEY, todosApi, useTodos } from "./hooks/useTodos";
import { useAction } from "@groot/shell/lib/feedback";
import { QueryView } from "@groot/shell/lib/query-view";
import { PageLayout } from "@groot/shell/components/layout/PageLayout";
import { cn } from "@groot/ui/lib/utils";
import { listRowClass } from "@groot/ui/list-row";

const titleSchema = createTodoSchema.pick({ title: true });

export function Todos() {
  const todos = useTodos();
  // Bumping this key remounts (and thus resets) the create form after a submit.
  const [formKey, setFormKey] = useState(0);

  // Each action toasts its outcome (failures worded by describeError),
  // ignores a second click while it runs, and refetches the list.
  const createTodo = useAction(todosApi.create, {
    success: { title: "Success", description: "Todo created" },
    errorTitle: "Error",
    fallback: "Unable to create todo",
    invalidate: [TODOS_KEY],
    onSuccess: () => setFormKey((k) => k + 1),
  });
  const updateTodo = useAction(todosApi.update, {
    success: { title: "Updated", description: "Todo status updated" },
    errorTitle: "Error",
    fallback: "Unable to update todo",
    invalidate: [TODOS_KEY],
  });
  const deleteTodo = useAction(todosApi.remove, {
    success: { title: "Deleted", description: "Todo removed" },
    errorTitle: "Error",
    fallback: "Unable to delete todo",
    invalidate: [TODOS_KEY],
  });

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
              <ul className="divide-y divide-border">
                {list.map((todo) => (
                  <li key={todo.id} className={cn(listRowClass, "group")}>
                    <Checkbox
                      checked={todo.completed}
                      onCheckedChange={(checked) =>
                        void updateTodo.run({
                          params: { id: todo.id },
                          body: { completed: checked === true },
                        })
                      }
                      disabled={updateTodo.isPending}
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
                      disabled={deleteTodo.isPending}
                      onClick={() => void deleteTodo.run({ params: { id: todo.id } })}
                      aria-label={`Delete ${todo.title}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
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
