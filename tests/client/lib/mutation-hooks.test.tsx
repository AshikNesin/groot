/**
 * @vitest-environment jsdom
 */
import { onlineManager } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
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

  it("useUploadFiles names the files the server could not store in a 200", async () => {
    vi.stubGlobal("fetch", async () =>
      json(200, {
        success: true,
        data: { uploadedFiles: [], failedFiles: [{ filePath: "docs/a.txt", error: "Disk full" }] },
      }),
    );

    await clickWith(useUploadClick);

    expect(await screen.findByText("1 file failed")).toBeInTheDocument();
    expect(screen.getByText("docs/a.txt: Disk full")).toBeInTheDocument();
  });
});
