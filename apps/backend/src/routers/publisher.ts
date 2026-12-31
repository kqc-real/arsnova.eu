import {
  PublisherPublicationsSchema,
  PublisherStartInputSchema,
  PublisherDemoStartSchema,
  PublisherStartOutputSchema,
  PublisherPreviewInputSchema,
  PublisherPreviewSchema,
  RoomCreateInputSchema,
  PublisherPublishQuizSchema,
  PublisherPublicationSchema,
  PublisherRepublishVersionSchema,
  PublisherLinkEnabledSchema,
  PublisherLaunchPolicySchema,
  PublisherArchiveQuizSchema,
  PublisherDeleteQuizSchema,
  PublisherLaunchInputSchema,
  PublisherLaunchInfoSchema,
  PublisherPresentationSchema,
  PublisherExportQuizSchema,
  PublisherWorkspaceExportSchema,
  PublisherRestoreQuizSchema,
  PublisherRestoreResultSchema,
  QuizExportV2Schema,
  PublisherChangeResultSchema,
  PublisherCreateQuizSchema,
  PublisherGetQuizSchema,
  PublisherListQuizzesSchema,
  PublisherQuizDetailSchema,
  PublisherQuizPageSchema,
  PublisherSaveQuizSchema,
  PublisherHandoverSchema,
  PublisherLoginSchema,
  PublisherChangePasswordSchema,
  PublisherLogoutSchema,
  PublisherMembershipChangeSchema,
  PublisherMembersSchema,
  PublisherSessionSchema,
  PublisherWhoAmISchema,
  PublisherWorkspaceInputSchema,
} from '@arsnova/shared-types';
import { exportPublisherWorkspace, restorePublisherQuiz } from '../lib/publisherRestore';
import { chargeRoomCreation, createRoom } from './session';
import { previewLaunch, startProtectedSession, startPublisherDemo } from '../lib/publisherStart';
import {
  quizUploadAttemptProcedure,
  publicProcedure,
  publisherProcedure,
  publisherSessionProcedure,
  router,
} from '../trpc';
import { publisherPresentation } from '../lib/publisherProfile';
import { loginPublisher, logoutPublisher, rotatePublisherPassword } from '../lib/publisherAuth';
import {
  changePublisherMembership,
  publisherIdentity,
  publisherMembers,
} from '../lib/publisherAccess';

import {
  createPublisherQuiz,
  getPublisherQuiz,
  exportPublisherQuiz,
  listPublisherQuizzes,
  savePublisherQuiz,
} from '../lib/publisherQuiz';

import {
  listPublications,
  publishQuiz,
  setLinkEnabled,
  updateLaunchPolicy,
  archiveQuiz,
  deleteQuiz,
  getLaunchInfo,
} from '../lib/publisherPublication';

export const publisherRouter = router({
  listPublications: publisherProcedure
    .input(PublisherGetQuizSchema)
    .output(PublisherPublicationsSchema)
    .query(({ input, ctx }) => listPublications(ctx.publisher, input)),
  publishQuiz: publisherProcedure
    .input(PublisherPublishQuizSchema)
    .output(PublisherPublicationSchema)
    .mutation(({ input, ctx }) => publishQuiz(ctx.publisher, input)),
  republishVersion: publisherProcedure
    .input(PublisherRepublishVersionSchema)
    .output(PublisherPublicationSchema)
    .mutation(({ input, ctx }) => publishQuiz(ctx.publisher, input)),
  setLinkEnabled: publisherProcedure
    .input(PublisherLinkEnabledSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => setLinkEnabled(ctx.publisher, input)),
  updateLaunchPolicy: publisherProcedure
    .input(PublisherLaunchPolicySchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => updateLaunchPolicy(ctx.publisher, input)),
  archiveQuiz: publisherProcedure
    .input(PublisherArchiveQuizSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => archiveQuiz(ctx.publisher, input)),
  deleteQuiz: publisherProcedure
    .input(PublisherDeleteQuizSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => deleteQuiz(ctx.publisher, input)),
  previewLaunch: publicProcedure
    .input(PublisherPreviewInputSchema)
    .output(PublisherPreviewSchema)
    .mutation(({ input }) => previewLaunch(input)),
  startDemo: quizUploadAttemptProcedure
    .input(PublisherDemoStartSchema)
    .output(PublisherStartOutputSchema)
    .mutation(({ ctx, input }) =>
      startPublisherDemo(ctx, input, chargeRoomCreation, (tx, quizId, preset) =>
        createRoom(
          tx,
          RoomCreateInputSchema.parse({ quizId, preset, timeZone: input.timeZone }),
          'PUBLISHER',
        ),
      ),
    ),
  startProtectedSession: quizUploadAttemptProcedure
    .input(PublisherStartInputSchema)
    .output(PublisherStartOutputSchema)
    .mutation(({ ctx, input }) =>
      startProtectedSession(ctx, input, chargeRoomCreation, (tx, quizId, preset) => {
        return createRoom(
          tx,
          RoomCreateInputSchema.parse({ quizId, preset, timeZone: input.timeZone }),
          'PUBLISHER',
        );
      }),
    ),
  getLaunchInfo: publicProcedure
    .input(PublisherLaunchInputSchema)
    .output(PublisherLaunchInfoSchema)
    .query(({ input }) => getLaunchInfo(input.slug)),
  presentation: publicProcedure
    .output(PublisherPresentationSchema)
    .query(() => publisherPresentation()),
  login: publicProcedure
    .input(PublisherLoginSchema)
    .output(PublisherSessionSchema)
    .mutation(({ input }) => loginPublisher(input.username, input.password)),
  changePassword: publisherProcedure
    .input(PublisherChangePasswordSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ ctx, input }) => rotatePublisherPassword({ session: ctx.publisher, input })),
  logout: publisherSessionProcedure
    .output(PublisherLogoutSchema)
    .mutation(({ ctx }) => logoutPublisher(ctx.publisher)),
  whoami: publisherProcedure
    .output(PublisherWhoAmISchema)
    .query(({ ctx }) => publisherIdentity(ctx.publisher)),
  listQuizzes: publisherProcedure
    .input(PublisherListQuizzesSchema)
    .output(PublisherQuizPageSchema)
    .query(({ input, ctx }) => listPublisherQuizzes(ctx.publisher, input)),
  getQuiz: publisherProcedure
    .input(PublisherGetQuizSchema)
    .output(PublisherQuizDetailSchema)
    .query(({ input, ctx }) => getPublisherQuiz(ctx.publisher, input)),
  exportWorkspace: publisherProcedure
    .input(PublisherWorkspaceInputSchema)
    .output(PublisherWorkspaceExportSchema)
    .query(({ input, ctx }) => exportPublisherWorkspace(ctx.publisher, input.workspaceId)),
  restoreWorkspaceQuiz: publisherProcedure
    .input(PublisherRestoreQuizSchema)
    .output(PublisherRestoreResultSchema)
    .mutation(({ input, ctx }) => restorePublisherQuiz(ctx.publisher, input)),
  exportQuiz: publisherProcedure
    .input(PublisherExportQuizSchema)
    .output(QuizExportV2Schema)
    .query(({ input, ctx }) => exportPublisherQuiz(ctx.publisher, input)),
  createQuiz: publisherProcedure
    .input(PublisherCreateQuizSchema)
    .output(PublisherQuizDetailSchema)
    .mutation(({ input, ctx }) => createPublisherQuiz(ctx.publisher, input)),
  saveQuiz: publisherProcedure
    .input(PublisherSaveQuizSchema)
    .output(PublisherQuizDetailSchema)
    .mutation(({ input, ctx }) => savePublisherQuiz(ctx.publisher, input)),
  members: publisherProcedure
    .input(PublisherWorkspaceInputSchema)
    .output(PublisherMembersSchema)
    .query(({ input, ctx }) => publisherMembers(ctx.publisher, input.workspaceId)),
  changeMembership: publisherProcedure
    .input(PublisherMembershipChangeSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => changePublisherMembership(ctx.publisher, input)),
  transferAdministration: publisherProcedure
    .input(PublisherHandoverSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => changePublisherMembership(ctx.publisher, input)),
});
