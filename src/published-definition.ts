import { contentDigest, type WorkflowDefinition } from "@fungi.computer/braid";
import * as Schema from "effect/Schema";
import { workflowLibraryRepository } from "./workflow-repository.js";
import type {
  PublishedDefinitionPort,
  WorkflowPublicationContext,
} from "@fungi.computer/braid/runtime";

/** The installation identity and Git access read from the Workflow publication context. */
export type WorkflowPublishedDefinitionContext = Pick<
  WorkflowPublicationContext,
  "installationId" | "git"
>;

/**
 * How a host reads one published Workflow definition back out of Git. The
 * Trellis App owns the Git layout (drafts, versions, the copy index); this
 * port only wraps that read into the braid-shaped `PublishedDefinition`.
 */
export type WorkflowPublishedReader = Readonly<{
  /** Read an exact published version or commit, or null when absent. */
  published(
    workflowId: string,
    at: { version: number } | { commit: string },
  ): Promise<Readonly<{
    definition: WorkflowDefinition;
    commit: string;
    version: number | null;
  }> | null>;
}>;

/** Trigger arm verification uses current admitted Git; direct starts carry the App's original row. */
export function createWorkflowPublishedDefinitionPort(
  createReader: (
    git: WorkflowPublishedDefinitionContext["git"],
  ) => WorkflowPublishedReader | Promise<WorkflowPublishedReader>,
): PublishedDefinitionPort<WorkflowPublishedDefinitionContext> {
  return {
    async resolve({ git }, selector) {
      const reader = await createReader(git);
      const published = await reader.published(selector.workflowId, selector);
      return published === null
        ? null
        : {
            workflowId: selector.workflowId,
            definition: published.definition,
            commit: published.commit,
            version: published.version,
            digest: await contentDigest(
              Schema.decodeUnknownSync(Schema.Json)(published.definition),
            ),
          };
    },
  };
}

/**
 * Whether an accepted push may have changed what is published, so every armed
 * trigger's commit must be looked up again.
 */
export function movesPublishedWorkflows(
  push: Readonly<{
    repository: string;
    updates: readonly Readonly<{ ref: string }>[];
  }>,
): boolean {
  return (
    push.repository === workflowLibraryRepository &&
    push.updates.some((update) => update.ref === "refs/heads/main")
  );
}

/** Why a trigger cannot be armed while its caller has no Computer selected. */
export const armNeedsComputer = {
  schedule: "Select a Computer before arming a schedule",
  event: "Select a Computer before arming an event trigger",
} as const;
