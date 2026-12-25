import * as S from "effect/Schema";
import {
  appIdSchema,
  sourceRevisionSchema,
} from "@fungi.computer/puffball/effect";

/** A registered repository App as the host reports it to the calling installation:
 * read-only identity from the source owner and the live caller. Hosts and Apps
 * share this wire; an App never imports the host package for it.
 * Reading it neither registers a repository nor selects or runs a Computer. */
export const repositoryWorkflowSourceSchema = S.Struct({
  appId: appIdSchema,
  installationId: S.String.check(S.isMinLength(1), S.isMaxLength(256)),
  callerAppId: appIdSchema,
  callerSourceRevision: sourceRevisionSchema,
});

/** A host's plain sentence for a repository lookup or registration it refused. */
export const repositoryAppRefusalSchema = S.Struct({
  error: S.String.check(S.isMinLength(1)),
});

/** The Hub's answer to `APPS.repository`: null for a repository that is no App,
 * the App with the Hub page that builds and installs it, or why it cannot say. */
export const hubRepositoryAppReplySchema = S.NullOr(
  S.Union([
    S.Struct({
      ...repositoryWorkflowSourceSchema.fields,
      installUrl: S.String.check(S.isMinLength(1)),
    }),
    repositoryAppRefusalSchema,
  ]),
);

/** The Hub's answer to `APPS.register`: the App a repository now is, or a
 * status and sentence the caller shows as is. */
export const hubAppRegisterReplySchema = S.Struct({
  status: S.Int,
  body: S.Union([
    S.Struct({ appId: appIdSchema, sourceRevision: sourceRevisionSchema }),
    repositoryAppRefusalSchema,
  ]),
});
