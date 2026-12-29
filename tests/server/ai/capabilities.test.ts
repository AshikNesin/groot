import { describe, expect, it } from "vite-plus/test";
import { clampReasoningEffort, getModelCapabilities, maxReasoningEffort } from "@groot/ai";
// The tests do not depend on pi-ai themselves.
import { FIREWORKS_MODELS } from "../../../packages/ai/node_modules/@earendil-works/pi-ai/dist/providers/fireworks.models";
import { OPENROUTER_MODELS } from "../../../packages/ai/node_modules/@earendil-works/pi-ai/dist/providers/openrouter.models";
import { MODELS } from "../../../packages/ai/node_modules/@earendil-works/pi-ai/dist/models.generated";

type CatalogModel = {
  id: string;
  provider: string;
  thinkingLevelMap?: Partial<Record<string, string | null>>;
  compat?: { supportsReasoningEffort?: boolean };
};

describe("getModelCapabilities", () => {
  it("treats gemini (incl. on vertex) and claude models as document+image capable", () => {
    for (const id of [
      "google-vertex-ai/google/gemini-3-flash-preview",
      "anthropic/claude-sonnet-4-6",
    ]) {
      expect(getModelCapabilities(id)).toEqual({ nativeDocuments: true, nativeImages: true });
    }
  });

  it("reports images only for gpt models, which no route here can send a PDF", () => {
    for (const id of ["openai/gpt-5", "gpt-4o", "openai/o4-mini"]) {
      expect(getModelCapabilities(id)).toEqual({ nativeDocuments: false, nativeImages: true });
    }
  });

  it("treats known text-only models as incapable even behind a gateway prefix", () => {
    expect(getModelCapabilities("cline-pass/deepseek-v4-pro")).toEqual({
      nativeDocuments: false,
      nativeImages: false,
    });
  });

  it("does not treat Vertex-hosted open models or gpt-oss as document capable", () => {
    const none = { nativeDocuments: false, nativeImages: false };
    expect(getModelCapabilities("google-vertex-ai/deepseek/deepseek-v3.2")).toEqual(none);
    expect(getModelCapabilities("google-vertex-ai/qwen/qwen3-coder")).toEqual(none);
    expect(getModelCapabilities("openai/gpt-oss-120b")).toEqual(none);
  });

  it("treats vision variants of text-only families as image-only", () => {
    const imagesOnly = { nativeDocuments: false, nativeImages: true };
    expect(getModelCapabilities("qwen/qwen3-vl-plus")).toEqual(imagesOnly);
    expect(getModelCapabilities("zai/glm-4.5v")).toEqual(imagesOnly);
    expect(getModelCapabilities("zai/glm-5.2").nativeImages).toBe(false);
  });

  it("tells the image-reading members of a text-only family by version, however it is written", () => {
    for (const id of [
      "fireworks-deepseek-v4p1-flash-latest",
      "deepseek/deepseek-v4.1-flash",
      "deepseek-v4-1-flash-1017",
    ]) {
      expect(getModelCapabilities(id), id).toEqual({ nativeDocuments: false, nativeImages: true });
    }
    for (const id of ["deepseek-v4-flash-latest", "deepseek/deepseek-v4-pro-0813"]) {
      expect(getModelCapabilities(id).nativeImages, id).toBe(false);
    }
  });

  it("agrees with pi-ai's catalogs on which models of those families read images", () => {
    // Fails when a pi-ai upgrade adds a model the rules get wrong: add its version there.
    const families = /glm|deepseek|qwen|minimax|mimo|kimi|openai\//i;
    const wrong = [...Object.values(OPENROUTER_MODELS), ...Object.values(FIREWORKS_MODELS)]
      .map(({ id, input }) => ({ id, images: (input as readonly string[]).includes("image") }))
      .filter(({ id }) => families.test(id))
      .filter(({ id, images }) => getModelCapabilities(id).nativeImages !== images);
    expect(wrong).toEqual([]);
  });

  it("treats cline-pass/kimi models as image-only", () => {
    expect(getModelCapabilities("custom-clinepass/cline-pass/kimi-k3")).toEqual({
      nativeDocuments: false,
      nativeImages: true,
    });
  });

  it("knows the text-only members of the Kimi and OpenAI families", () => {
    for (const id of ["moonshotai/kimi-k2-0905", "kimi-k2-thinking", "openai/o3-mini", "gpt-4"]) {
      expect(getModelCapabilities(id).nativeImages, id).toBe(false);
    }
    for (const id of ["moonshotai/kimi-k2.5", "openai/gpt-4o", "gpt-4.1", "gpt-4-turbo"]) {
      expect(getModelCapabilities(id).nativeImages, id).toBe(true);
    }
  });

  it("defaults unknown models to image-only", () => {
    expect(getModelCapabilities("some-brand-new-model")).toEqual({
      nativeDocuments: false,
      nativeImages: true,
    });
  });

  it("lets callers prepend custom rules", () => {
    const caps = getModelCapabilities("acme/doc-pro", [
      { test: /acme/, capabilities: { nativeDocuments: true, nativeImages: true } },
    ]);
    expect(caps.nativeDocuments).toBe(true);
  });
});

describe("maxReasoningEffort", () => {
  it('returns "max" for ClinePass kimi-k3 (its catalog lists low/high/max)', () => {
    expect(maxReasoningEffort("custom-clinepass/cline-pass/kimi-k3")).toBe("max");
  });

  it('returns "xhigh" for models whose catalog tops out at xhigh', () => {
    expect(maxReasoningEffort("cline-pass/glm-5.2")).toBe("xhigh");
    expect(maxReasoningEffort("cline-pass/deepseek-v4-pro")).toBe("xhigh");
    expect(maxReasoningEffort("cline-pass/qwen3.8-max")).toBe("xhigh");
  });

  it("returns undefined for models without effort control", () => {
    // kimi-k2.6 catalog: reasoningOptions: [] (always-thinking, no effort param)
    expect(maxReasoningEffort("custom-clinepass/cline-pass/kimi-k2.6")).toBeUndefined();
    expect(maxReasoningEffort("cline-pass/qwen3.7-max")).toBeUndefined();
    expect(maxReasoningEffort("cline-pass/minimax-m3")).toBeUndefined();
  });

  it('defaults to "high" for unknown models', () => {
    expect(maxReasoningEffort("google-vertex-ai/google/gemini-3-flash-preview")).toBe("high");
    expect(maxReasoningEffort("some-brand-new-model")).toBe("high");
  });

  it("prefers kimi-k3 over the kimi-k2 rule (first-match wins)", () => {
    expect(maxReasoningEffort("cline-pass/kimi-k3-fast")).toBe("max");
  });
});

describe("clampReasoningEffort", () => {
  it("keeps a level at or below the model's highest", () => {
    expect(clampReasoningEffort("cline-pass/glm-5.2", "low")).toBe("low");
    expect(clampReasoningEffort("cline-pass/glm-5.2", "xhigh")).toBe("xhigh");
  });

  it("caps a level above it", () => {
    expect(clampReasoningEffort("cline-pass/glm-5.2", "max")).toBe("xhigh");
    expect(clampReasoningEffort("some-brand-new-model", "xhigh")).toBe("high");
  });

  it("sends only a level the model lists, not one between two of them", () => {
    for (const id of ["kimi-k3", "fireworks-deepseek-v4p1-flash-latest", "z-ai/glm-5.3"]) {
      expect(clampReasoningEffort(id, "minimal"), id).toBe("low");
      expect(clampReasoningEffort(id, "medium"), id).toBe("low");
      expect(clampReasoningEffort(id, "xhigh"), id).toBe("high");
      expect(clampReasoningEffort(id, "max"), id).toBe("max");
    }
  });

  it("knows the effort levels of versions newer than their family's rule", () => {
    expect(maxReasoningEffort("accounts/fireworks/models/qwen3p8-max")).toBe("xhigh");
    expect(maxReasoningEffort("qwen/qwen4-max")).toBe("xhigh");
    expect(maxReasoningEffort("minimax/minimax-m3.1-flash")).toBe("max");
  });

  it("goes above high only where every host of the model takes that level", () => {
    const refused = Object.values(MODELS)
      .flatMap((models) => Object.values(models) as CatalogModel[])
      // Together switches thinking on or off for some, and is sent no effort for them.
      .filter(({ compat }) => compat?.supportsReasoningEffort !== false)
      .filter(({ id, thinkingLevelMap }) => {
        const max = maxReasoningEffort(id);
        return thinkingLevelMap && (max === "xhigh" || max === "max") && !thinkingLevelMap[max];
      })
      .map(({ provider, id }) => `${provider}: ${id}`);
    expect(refused).toEqual([]);
  });

  it("drops the level for a model without effort control", () => {
    expect(clampReasoningEffort("cline-pass/minimax-m3", "high")).toBeUndefined();
  });
});
