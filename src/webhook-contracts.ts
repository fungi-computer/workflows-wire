import * as Schema from "effect/Schema";
import { sha256DigestSchema } from "@fungi.computer/puffball/effect";
import * as z from "zod";
import { workflowWebhookReceiptSchema } from "@fungi.computer/braid/runtime";
import { triggerTargetSchema } from "./trigger-contracts.js";
const id = z.string().min(1).max(256);
/** Signed sender contracts supported by the shared Workflow ingress. */
export const webhookVerifierSchema = z.enum([
  "fungi-v1",
  "github",
  "standard-webhooks",
]);
/** App publication facts; the host supplies installation, actor and Computer. */
export const webhookControlInputSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("create"),
    target: triggerTargetSchema
      .unwrap()
      .extend({ digest: z.string().refine(Schema.is(sha256DigestSchema)) }),
    verifier: webhookVerifierSchema,
  }),
  z.strictObject({
    operation: z.enum(["rotate", "retirePrevious", "revoke"]),
    bindingId: id,
  }),
  z.strictObject({ operation: z.literal("list"), after: id.optional() }),
]);
/** Secret-free webhook registration and its exact published target. */
export const webhookBindingSchema = z.strictObject({
  bindingId: id,
  installationId: id,
  workflowId: id,
  triggerId: id,
  commit: id,
  bindings: triggerTargetSchema.unwrap().shape.bindings,
  /** Only for the member who switched it on: the chat its runs report to. */
  delivery: triggerTargetSchema.unwrap().shape.delivery,
  verifier: webhookVerifierSchema,
  creator: id,
  generation: z.number().int().positive(),
  previousExpiresAt: z.number().nullable(),
  url: z.url(),
  lastDelivery: workflowWebhookReceiptSchema.nullable(),
});
/** Only create and rotate can disclose a newly generated signing key. */
export const webhookControlReplySchema = z.union([
  /** An existing webhook now starts this version; address and key are the same. */
  z.strictObject({ kind: z.literal("kept"), bindingId: id, url: z.url() }),
  z.strictObject({
    kind: z.literal("created"),
    bindingId: id,
    installationId: id,
    secret: z.string(),
    url: z.url(),
  }),
  z.strictObject({ kind: z.literal("rotated"), secret: z.string().nullable() }),
  z.strictObject({ kind: z.enum(["revoked", "retired"]) }),
  z.strictObject({ kind: z.literal("refused"), reason: z.string().optional() }),
  z.strictObject({
    bindings: z.array(webhookBindingSchema).max(100),
    next: id.nullable(),
  }),
  z.strictObject({ error: z.string(), reason: z.string().optional() }),
]);
/** The host's answer to one webhook control. */
export type WebhookControlReply = z.output<typeof webhookControlReplySchema>;
