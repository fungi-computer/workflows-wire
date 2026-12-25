import {
  runReply,
  answerReviewReply,
  catalogReplySchema,
  statusReply,
  cancelReplySchema,
  runsReplySchema,
  eventArmReplySchema,
  eventTriggersReplySchema,
  scheduleArmReplySchema,
  schedulePauseReplySchema,
  scheduleResumeReplySchema,
  schedulesReplySchema,
  triggerDisarmReplySchema,
} from "./outcomes.js";
import { webhookControlReplySchema } from "./webhook-contracts.js";

/** The one reply vocabulary decoded by both the Oyster frame and Hub App shard. */
export const workflowBindingResults = {
  catalog: catalogReplySchema,
  runGraph: runReply,
  graphStatus: statusReply,
  cancel: cancelReplySchema,
  answerReview: answerReviewReply,
  armSchedule: scheduleArmReplySchema,
  disarmSchedule: triggerDisarmReplySchema,
  pauseSchedule: schedulePauseReplySchema,
  resumeSchedule: scheduleResumeReplySchema,
  schedules: schedulesReplySchema,
  armEventTrigger: eventArmReplySchema,
  disarmEventTrigger: triggerDisarmReplySchema,
  eventTriggers: eventTriggersReplySchema,
  webhookControl: webhookControlReplySchema,
  runs: runsReplySchema,
};
