/**
 * @vitest-environment jsdom
 */
import { onlineManager, type UseMutationResult } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vite-plus/test";
import { GrootUIProvider } from "@groot/ui/provider";
import { useToastMutation } from "@groot/shell/hooks/useToastMutation";
import { apiClient } from "@groot/shell/lib/api";
import { OFFLINE_MESSAGE } from "@groot/shell/lib/feedback";
import { createShellQueryClient, ShellQueryProvider } from "@groot/shell/lib/query-client";
import {
  useCreateFolder,
  useDeleteFiles,
  useDeleteFolder,
  useRenameFile,
  useUploadFiles,
  type UploadResult,
} from "@groot/shell/pages/storage/hooks/useStorage";

const file = () => new File(["hi"], "a.txt", { type: "text/plain" });

/** A mutation hook, as a component calls it: returns the click handler. */
type UseClick = () => () => void;

const useUploadClick: UseClick = () => {
  const { mutate } = useUploadFiles();
  return () => mutate({ files: [file()], folder: "docs/" });
};
const useDeleteFilesClick: UseClick = () => {
  const { mutate } = useDeleteFiles();
  return () => mutate(["docs/a.txt"]);
};
const useCreateFolderClick: UseClick = () => {
  const { mutate } = useCreateFolder();
  return () => mutate("docs/");
};
const useDeleteFolderClick: UseClick = () => {
  const { mutate } = useDeleteFolder();
  return () => mutate("docs/");
};
const useRenameClick: UseClick = () => {
  const { mutate } = useRenameFile();
  return () => mutate({ oldPath: "docs/a.txt", newPath: "docs/b.txt" });
};
/** A caller that forgot to say how a failure reads. */
const useUnwordedClick: UseClick = () => {
  const { mutate } = useToastMutation(() => apiClient.post("/anything"));
  return () => mutate(undefined);
};

function Trigger({ useClick }: { useClick: UseClick }) {
  return (
    <button type="button" onClick={useClick()}>
      Go
    </button>
  );
}

async function clickWith(useClick: UseClick) {
  render(
    <ShellQueryProvider client={createShellQueryClient()}>
      <GrootUIProvider>
        <Trigger useClick={useClick} />
      </GrootUIProvider>
    </ShellQueryProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Go" }));
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** The upload answer's rows for `names`, with a file system error as an older server words it. */
const failed = (...names: string[]) =>
  names.map((name) => ({
    filePath: `docs/${name}`,
    error: "EEXIST: file already exists, mkdir '/srv/app/uploads/docs'",
  }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a failed mutation says so on screen", () => {
  it.each<[string, UseClick, string]>([
    ["useUploadFiles", useUploadClick, "Upload failed"],
    ["useDeleteFiles", useDeleteFilesClick, "Delete failed"],
    ["useCreateFolder", useCreateFolderClick, "Failed to create folder"],
    ["useDeleteFolder", useDeleteFolderClick, "Delete failed"],
    ["useRenameFile", useRenameClick, "Rename failed"],
    ["useToastMutation without `error`", useUnwordedClick, "Something went wrong"],
  ])("%s", async (_name, useClick, title) => {
    vi.stubGlobal("fetch", async () =>
      json(403, { success: false, error: { code: "FORBIDDEN", message: "Storage is read-only" } }),
    );

    await clickWith(useClick);

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText("Storage is read-only")).toBeInTheDocument();
  });

  it("fails at once with the network off, instead of waiting to run on reconnect", async () => {
    onlineManager.setOnline(false);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });

    await clickWith(useDeleteFilesClick);

    expect(await screen.findByText("Delete failed")).toBeInTheDocument();
    expect(screen.getByText(OFFLINE_MESSAGE)).toBeInTheDocument();
  });

  it.each<[string, UploadResult, string, string]>([
    [
      "none of one",
      { uploadedFiles: [], failedFiles: failed("a.txt") },
      "Upload failed",
      "Unable to upload file",
    ],
    [
      "none of two",
      { uploadedFiles: [], failedFiles: failed("a.txt", "b.txt") },
      "Upload failed",
      "None of the 2 files uploaded",
    ],
    [
      "one of two",
      { uploadedFiles: ["docs/b.txt"], failedFiles: failed("a.txt") },
      "1 file failed",
      "a.txt",
    ],
    [
      "one of six",
      {
        uploadedFiles: ["docs/f.txt"],
        failedFiles: failed("a.txt", "b.txt", "c.txt", "d.txt", "e.txt"),
      },
      "5 files failed",
      "a.txt, b.txt, c.txt and 2 more",
    ],
  ])("useUploadFiles says when a 200 stored %s", async (_name, data, title, description) => {
    vi.stubGlobal("fetch", async () => json(200, { success: true, data }));

    await clickWith(useUploadClick);

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(screen.queryByText(/EEXIST/)).not.toBeInTheDocument();
  });
});

describe("the storage hooks keep returning a React Query mutation", () => {
  it("with the data and variables they had before they toasted", () => {
    expectTypeOf(useUploadFiles).returns.toEqualTypeOf<
      UseMutationResult<UploadResult, Error, { files: File[]; folder: string }>
    >();
    expectTypeOf(useDeleteFiles).returns.toEqualTypeOf<UseMutationResult<void, Error, string[]>>();
    expectTypeOf(useCreateFolder).returns.toEqualTypeOf<
      UseMutationResult<{ folderPath: string }, Error, string>
    >();
    expectTypeOf(useDeleteFolder).returns.toEqualTypeOf<
      UseMutationResult<{ deletedCount: number }, Error, string>
    >();
    expectTypeOf(useRenameFile).returns.toEqualTypeOf<
      UseMutationResult<{ newPath: string }, Error, { oldPath: string; newPath: string }>
    >();
    // The comparison is strict: another variables type does not compile.
    expectTypeOf(useDeleteFiles).returns.toEqualTypeOf<
      // @ts-expect-error useDeleteFiles takes an array of paths
      UseMutationResult<void, Error, string>
    >();
  });
});
