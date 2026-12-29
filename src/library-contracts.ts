import * as z from "zod";
import { runDeliverySchema } from "./trigger-contracts.js";
import { defineIdFamily } from "@fungi.computer/cairn/id";
import * as S from "effect/Schema";
import { sha256DigestSchema } from "@fungi.computer/puffball/effect";
import {
  gitAccessSchema,
  bindingsSelectionSchema,
} from "@fungi.computer/braid/git-access";
import { gitSha1Schema } from "@fungi.computer/puffball/git-representation";
import {
  runReply,
  workflowIdSchema,
  workflowIssueSchema as issueSchema,
} from "./outcomes.js";
/** Source Workflow and commit recorded when importing or forking a document. */
export const provenanceSchema = z.lazy(() =>
  z.union([
    z.strictObject({
      kind: z.literal("import"),
      workflowId: workflowIdSchema,
      version: z.number().int().positive(),
      commit: gitSha1Schema,
      sha256: z.string().refine(S.is(sha256DigestSchema)),
      origin: z.string().max(256).optional(),
    }),
    z.strictObject({
      kind: z.literal("fork"),
      workflowId: workflowIdSchema,
      commit: gitSha1Schema,
    }),
  ]),
);
const identity = z.string().min(1).max(256);
/** Shared run request fields: identity, bindings, JSON input and optional delivery. */
export const runBase = z.strictObject({
  requestId: identity,
  workflowId: workflowIdSchema,
  bindings: bindingsSelectionSchema,
  input: z.record(z.string(), z.json()),
  delivery: runDeliverySchema.optional(),
});
/** Run request pinned to either a published version or an exact Git commit. */
export const publishedRun = z.lazy(() =>
  z.union([
    runBase.extend({ version: z.number().int().positive() }),
    runBase.extend({ commit: gitSha1Schema }),
  ]),
);
/** The colours a comment frame can take. */
export const frameTones = [
  "teal",
  "mauve",
  "peach",
  "sky",
  "green",
  "grey",
] as const;
/**
 * Comment frames drawn behind a graph's nodes: at most 32, each labelled in
 * 60 characters. They sit beside the layout, never inside the definition, so
 * they never reach compilation or the publish digest. `graph` is `root` or a
 * body graph's id.
 */
export const framesSchema = z
  .array(
    z.strictObject({
      id: z.string().min(1).max(80),
      graph: z.string().min(1).max(80),
      label: z.string().max(60),
      tone: z.enum(frameTones),
      x: z.number(),
      y: z.number(),
      width: z.number().positive(),
      height: z.number().positive(),
    }),
  )
  .max(32);
/** One draft's comment frames. */
export type Frames = z.output<typeof framesSchema>;
/**
 * Wire document containing definition, node layout, optional frames,
 * provenance and commit. Layout keys are node ids for the root graph and
 * `<graphId>/<nodeId>` for a body graph; braid node ids cannot contain `/`.
 */
export const document = z.strictObject({
  provenance: provenanceSchema.optional(),
  definition: z.record(z.string(), z.json()),
  layout: z.record(
    z.string(),
    z.strictObject({ x: z.number(), y: z.number() }),
  ),
  frames: framesSchema.optional(),
  commit: gitSha1Schema,
});
const invalid = z.strictObject({
  kind: z.literal("invalid"),
  issues: z.array(issueSchema),
});
/** Nonnegative revision used to fence draft replacements. */
export const revisionSchema = z.number().int().nonnegative();
/** Editable document with a draft revision instead of a published commit. */
export const draftDocument = document
  .omit({ commit: true })
  .extend({ revision: revisionSchema });
/** Published document identified by Workflow, version, commit and content digest. */
export const publishedDocument = document.extend({
  workflowId: workflowIdSchema,
  version: z.number().int().positive(),
  digest: z.string().refine(S.is(sha256DigestSchema)),
});
/**
 * Draft save result. An incomplete draft is saved too, with the `issues` that
 * stop it from being published or run; `invalid` was not a storable draft.
 */
export const saveReply = z.union([
  z.strictObject({
    kind: z.literal("saved"),
    revision: revisionSchema,
    issues: z.array(issueSchema).optional(),
  }),
  z.strictObject({
    kind: z.literal("conflict"),
    current: draftDocument.nullable(),
  }),
  invalid,
]);
const reviewedNode = { graph: z.string(), node: z.string() };
/** Who saved a draft revision. A Team key is named only by its kind. */
export const draftActor = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("member"), memberId: z.string() }),
  z.strictObject({ kind: z.literal("agent"), agentId: z.string() }),
  z.strictObject({ kind: z.literal("team-key") }),
]);
/**
 * The draft's current revision, the saves since the live version (newest
 * first, at most 100, `at` in epoch milliseconds) and the live version number.
 * Null when the Workflow has no draft row.
 */
export const draftHeadRead = z
  .strictObject({
    revision: z.number().int().positive(),
    changedSince: z
      .array(
        z.strictObject({
          actor: draftActor,
          revision: z.number().int().positive(),
          at: z.number().int().nonnegative(),
        }),
      )
      .max(100),
    liveVersion: z.number().int().positive().nullable(),
    /**
     * The revision Undo restores without losing a person's edits: the draft
     * before the Agent's saves. Absent when a person saved after them.
     */
    beforeAgent: z.number().int().positive().optional(),
  })
  .nullable();
/** Share review listing Git access, write/external nodes and trigger configuration. */
export const shareReview = z.strictObject({
  gitAccess: z.array(
    z.union([
      gitAccessSchema.options[0].extend(reviewedNode),
      gitAccessSchema.options[1].extend(reviewedNode),
    ]),
  ),
  writeNodes: z.array(
    z.strictObject({
      graph: z.string(),
      node: z.string(),
      appId: z.string(),
      method: z.string(),
      effect: z.enum(["write", "external"]),
    }),
  ),
  // Definition decoding owns trigger grammar; this reply transports configuration only.
  triggers: z.array(z.json()),
});
/** A test of the saved draft: the revision the caller saw, and optionally one step. */
export const testDraftInput = runBase.extend({
  /** The saved draft revision to test; a mismatch means save first. */
  expectedRevision: revisionSchema,
  /** Test only this step and the steps it depends on. */
  step: z.string().min(1).max(256).optional(),
  /** Allow steps that write or post to really run. */
  allowWrites: z.boolean().optional(),
});
/** A test's admission, or why it did not start. */
export const testDraftReply = z.union([
  runReply,
  z.strictObject({
    kind: z.literal("draft_conflict"),
    /** The draft's current revision, or null when it no longer exists. */
    currentRevision: revisionSchema.nullable(),
  }),
  z.strictObject({
    kind: z.literal("writes_need_confirmation"),
    /** The steps in the test that really write or post; pass allowWrites to run them. */
    steps: shareReview.shape.writeNodes,
  }),
]);

/** Import/fork result with the saved draft and review, or a typed refusal. */
export const shareCopyReply = z.lazy(() =>
  z.union([
    z.strictObject({
      kind: z.literal("saved"),
      revision: revisionSchema,
      title: z.string(),
      review: shareReview,
    }),
    saveReply.options[1],
    invalid,
    z.strictObject({
      kind: z.literal("missing_apps"),
      appIds: z.array(z.string()),
    }),
    z.strictObject({
      kind: z.enum([
        "too_large",
        "digest_mismatch",
        "invalid_bundle",
        "not_found",
      ]),
    }),
  ]),
);
/** Exported bundle bytes and digest, or a missing/oversized bundle result. */
export const shareExportReply = z.lazy(() =>
  z.union([
    z.strictObject({
      bytes: z.string(),
      sha256: z.string().refine(S.is(sha256DigestSchema)),
    }),
    z.strictObject({ kind: z.literal("not_found") }),
    z.strictObject({
      kind: z.literal("too_large"),
      size: z.number().int().positive(),
      limit: z.number().int().positive(),
    }),
  ]),
);
/** Mint and validate identities for asynchronous Workflow publication attempts. */
export const publicationIds = defineIdFamily({
  family: "workflow-publication",
  version: 1,
  kinds: { publication: { prefix: "publication" } },
});
/** Publication identity accepted by the maintained publication id family. */
export const publicationIdSchema = z.lazy(() =>
  z
    .string()
    .min(1)
    .max(256)
    .refine((value) => publicationIds.publication.is(value)),
);
/** Publication failure categories returned by the host. */
export const publicationFailure = z.enum([
  "git_conflict",
  "publication_failed",
  "too_large",
  "access_changed",
]);
/** Completed publication's exact commit and assigned version. */
export const publicationComplete = z.lazy(() =>
  z.strictObject({
    kind: z.literal("published"),
    commit: gitSha1Schema,
    version: z.number().int().positive(),
  }),
);
/** Pending publication identified for subsequent status reads. */
export const publicationPending = z.lazy(() =>
  z.strictObject({
    kind: z.literal("publishing"),
    publicationId: publicationIdSchema,
  }),
);
/** Failed publication and its typed failure reason. */
export const publicationFailed = z.lazy(() =>
  z.strictObject({
    kind: z.literal("failed"),
    reason: publicationFailure,
  }),
);
/** Current publication outcome, including an unknown publication identity. */
export const publicationStatus = z.lazy(() =>
  z.union([
    publicationPending,
    publicationComplete,
    publicationFailed,
    z.strictObject({ kind: z.literal("not_found") }),
  ]),
);
/** Another publication attempt currently owns the publication operation. */
export const publicationElsewhere = z.lazy(() =>
  z.strictObject({
    kind: z.literal("publishing_elsewhere"),
  }),
);
/** Publication command result, including pending work, conflict or validation issues. */
export const publishReply = z.lazy(() =>
  z.union([
    publicationElsewhere,
    publicationComplete,
    publicationPending,
    publicationFailed,
    z.strictObject({
      kind: z.literal("conflict"),
      head: gitSha1Schema.nullable(),
    }),
    invalid,
  ]),
);
/** Published version with commit identity, commit time and commit message. */
export const version = z.strictObject({
  version: z.number().int().positive(),
  commit: gitSha1Schema,
  committedAt: z.number(),
  message: z.string(),
});
/** Identify one Workflow within the library. */
export const workflow = z.strictObject({ workflowId: workflowIdSchema });
/** Bounded library rows with draft revision and optional published reference. */
export const listings = z.lazy(() =>
  z
    .array(
      z.strictObject({
        workflowId: workflowIdSchema,
        title: z.string(),
        draftRevision: revisionSchema.nullable(),
        published: z
          .strictObject({
            commit: gitSha1Schema,
            version: z.number().int().positive().nullable(),
          })
          .nullable(),
      }),
    )
    .max(100),
);
/** Bounded Git history rows without a published-version number. */
export const history = z.array(version.omit({ version: true })).max(50);

/** A missing index is not an empty Git repository; only write paths reconstruct it. */
export const libraryPageInput = z.lazy(() =>
  z.strictObject({
    limit: z.number().int().min(1).max(100).default(100),
    after: workflowIdSchema.optional(),
  }),
);
/** One library page with an optional exclusive cursor for the next page. */
export const libraryPage = z.lazy(() =>
  z.strictObject({
    items: listings,
    next: workflowIdSchema.optional(),
  }),
);
/** Indexed library page, or an explicit indication that its index is missing. */
export const libraryListing = z.lazy(() =>
  z.union([libraryPage, z.strictObject({ kind: z.literal("unindexed") })]),
);

/** A missing screen copy needs an explicit foreground rebuild, never a hidden Git read. */
export const rebuilding = z.lazy(() =>
  z.strictObject({ kind: z.literal("rebuilding") }),
);
/** Draft/published document read, absence, or an explicit copy-rebuild state. */
export const documentRead = z.lazy(() =>
  z.union([draftDocument, document, z.null(), rebuilding]),
);
/** Published version rows, or an explicit copy-rebuild state. */
export const versionsRead = z.lazy(() =>
  z.union([z.array(version), rebuilding]),
);
/** Bounded copy-rebuild continuation, optionally targeting one pinned document. */
export const rebuildCopiesInput = z.lazy(() =>
  z.strictObject({
    cursor: z.string().max(1024).nullable(),
    target: workflow
      .extend({
        at: z.strictObject({ commit: gitSha1Schema }),
      })
      .optional(),
  }),
);
/** Copy-rebuild progress and the cursor needed to continue unfinished work. */
export const rebuildCopiesReply = z.lazy(() =>
  z.strictObject({
    done: z.boolean(),
    cursor: z.string().max(1024).nullable(),
  }),
);
